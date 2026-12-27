import re
import bcrypt
import firebase_admin
import requests
import secrets

from pathlib import Path
from fastapi import FastAPI, HTTPException
from firebase_admin import credentials, firestore
from google.cloud.firestore_v1.base_query import FieldFilter
from pydantic import BaseModel, Field
from fastapi.staticfiles import StaticFiles
from datetime import datetime, timedelta, timezone
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from threading import Thread
from typing import Literal

# Connect to Firestore
KEYS = Path(__file__).resolve().parent.parent / "API KEYS AND DB SETUP"
cred = credentials.Certificate(KEYS / "firebase-key.json")
firebase_admin.initialize_app(cred)
db = firestore.client()

# The first Firestore request is slow because it has to connect.
# Do one in the background now, so the first person to log in doesn't wait for it.
Thread(target=lambda: db.collection("Faculty").limit(1).get(), daemon=True).start()

app = FastAPI()

# Tell the browser to always check for a newer version of each page,
# so nobody gets stuck on an old copy after we change the code
@app.middleware("http")
async def no_old_pages(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache"
    if request.url.path == "/login":
        response.headers["Clear-Site-Data"] = '"cache"'  # logging in also throws away old copies
    return response


# What the page must send for each request
class SignupData(BaseModel):
    name: str
    email: str
    username: str
    password: str


class LoginData(BaseModel):
    id: str
    password: str


# The faculty cards on the settings page. Only Active ones can be chosen.
@app.get("/faculties")
def list_faculties():
    return [{"code": doc.id.upper(), "name": doc.to_dict().get("FacultyName", ""),
             "icon": doc.to_dict().get("FacultyIcon", "")}
            for doc in db.collection("Faculty").get()
            if doc.to_dict().get("FacultyStatus") == "Active"]


@app.get("/faculties/{faculty_id}")
def get_faculty(faculty_id: str):
    doc = db.collection("Faculty").document(faculty_id).get()
    if not doc.exists:
        return {"error": "Faculty not found"}
    return doc.to_dict()

# Remember who is logged in, like $_SESSION in PHP
def new_token(username: str):
    token = secrets.token_urlsafe(32)
    db.collection("Sessions").document(token).set({
        "username": username,
        "expires": datetime.now(timezone.utc) + timedelta(hours=12),
    })
    return token


# Find out who is asking, from the token they send
def current_user(auth: HTTPAuthorizationCredentials = Depends(HTTPBearer())):
    session = db.collection("Sessions").document(auth.credentials).get()
    if not session.exists or session.to_dict()["expires"] < datetime.now(timezone.utc):
        raise HTTPException(401, "notLoggedIn")
    return session.to_dict()["username"]


# These two are used by both signup and the settings page
def check_email(email: str, username: str):
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(400, "badEmail")
    for doc in db.collection("Users").where(filter=FieldFilter("email", "==", email)).limit(2).get():
        if doc.id != username:
            raise HTTPException(400, "emailTaken")


def check_password(password: str):
    if len(password) < 8:
        raise HTTPException(400, "shortPassword")
    if len(password.encode()) > 72:
        raise HTTPException(400, "longPassword")


# What the browser may know about a user: everything except the password hash
def profile_of(user: dict):
    return {field: value for field, value in user.items() if field != "passwordHash"}


# Get my own profile
@app.get("/me")
def me(username: str = Depends(current_user)):
    return profile_of(db.collection("Users").document(username).get().to_dict())


# What the settings page can change. The page sends only the fields that changed.
class ProfileData(BaseModel):
    name: str = Field("", min_length=1, max_length=50)
    email: str = ""
    address: str = Field("", max_length=120)
    locationType: Literal["", "highrise", "landed", "flat"] = ""
    faculty: str = Field("", pattern=r"^[a-z0-9_-]{0,20}$")
    buffer: int = Field(0, ge=0, le=15)
    photo: str = Field("", max_length=200_000, pattern=r"^data:image/jpeg;base64,[A-Za-z0-9+/=]+$")
    oldPassword: str = ""
    newPassword: str = ""


# Save my own profile
@app.put("/me")
def save_me(data: ProfileData, username: str = Depends(current_user)):
    user_ref = db.collection("Users").document(username)
    changes = data.model_dump(exclude_unset=True)  # only what the page sent
    old_password = changes.pop("oldPassword", "")
    new_password = changes.pop("newPassword", "")

    if "email" in changes:
        changes["email"] = changes["email"].strip().lower()
        check_email(changes["email"], username)
    if new_password:
        saved_hash = user_ref.get().to_dict()["passwordHash"]
        if len(old_password.encode()) > 72 or not bcrypt.checkpw(old_password.encode(), saved_hash.encode()):
            raise HTTPException(400, "wrongOld")
        check_password(new_password)
        changes["passwordHash"] = bcrypt.hashpw(new_password.encode(), bcrypt.gensalt()).decode()

    # No faculty chosen, or an admin deleted it while the page was open: save it as null
    if "faculty" in changes:
        code = changes["faculty"]
        if not code or not db.collection("Faculty").document(code).get().exists:
            changes["faculty"] = None

    if changes:
        user_ref.update(changes)
    return profile_of(user_ref.get().to_dict())


@app.post("/signup")
def signup(data: SignupData):
    name = data.name.strip()
    email = data.email.strip().lower()
    username = data.username.strip().lower()
    password = data.password.encode()

    # Check the input
    if not 1 <= len(name) <= 50:
        raise HTTPException(400, "badName")
    if not re.fullmatch(r"[a-z0-9_.]{3,20}", username):
        raise HTTPException(400, "badUsername")
    check_password(data.password)
    check_email(email, username)

    # Check that nobody has the same username
    user_ref = db.collection("Users").document(username)
    if user_ref.get().exists:
        raise HTTPException(400, "usernameTaken")

    # Save the user with a hashed password
    user_ref.set({
        "username": username,  # for logging in, never changes
        "name": name,  # shown on the pages, can be changed in settings
        "email": email,
        "passwordHash": bcrypt.hashpw(password, bcrypt.gensalt()).decode(),
        "role": "student",
        "address": "",
        "locationType": "",
        "faculty": "",
        "buffer": 0,
    })
    return {"username": username, "name": name, "role": "student", "token": new_token(username)}


@app.post("/login")
def login(data: LoginData):
    login_id = data.id.strip().lower()
    password = data.password.encode()

    # Find the user by email or by username
    field = "email" if "@" in login_id else "username"
    found = db.collection("Users").where(filter=FieldFilter(field, "==", login_id)).limit(1).get()
    user = found[0].to_dict() if found else {}

    # Same error for a wrong username and a wrong password
    saved_hash = user.get("passwordHash", "")
    if not saved_hash or len(password) > 72 or not bcrypt.checkpw(password, saved_hash.encode()):
        raise HTTPException(401, "badLogin")
    return {**profile_of(user), "token": new_token(user["username"])}


# ---------- ADMIN DASHBOARD ----------

# Only let admins through. Reads the role from Firestore every time.
def current_admin(username: str = Depends(current_user)):
    user = db.collection("Users").document(username).get().to_dict()
    if not user or user.get("role") != "admin":
        raise HTTPException(403, "adminOnly")
    return username


# Dashboard category: (Firestore collection, start of its field names)
# A faculty is saved in Faculty as FacultyCode, FacultyName, FacultyStatus...
RECORD_TYPES = {
    "faculty": ("Faculty", "Faculty"),
    "gate": ("Gate", "Gate"),
    "stop": ("TransitStop", "Stop"),
}


class RecordData(BaseModel):
    type: Literal["faculty", "gate", "stop"]
    code: str
    name: str
    location: str
    status: Literal["Active", "Restricted"]
    busesPerHr: int = 0
    operatingHrs: int = 0
    # Position on the map. Must be in Malaysia, which also catches swapped or mistyped numbers.
    lat: float | None = Field(None, ge=0.5, le=7.5)
    lng: float | None = Field(None, ge=99, le=120)
    icon: str = Field("", pattern=r"^(fa-[a-z0-9-]{1,40})?$")  # Font Awesome name, faculties only


# Turn what the page sent into Firestore fields
def record_fields(data: RecordData):
    prefix = RECORD_TYPES[data.type][1]
    fields = {
        prefix + "Name": data.name.strip(),
        prefix + "Location": data.location.strip(),
        prefix + "Status": data.status,
    }
    if data.lat is not None and data.lng is not None:
        fields["lat"] = data.lat
        fields["lng"] = data.lng
    if data.type == "faculty":
        fields["FacultyIcon"] = data.icon
    if data.type == "stop":
        fields["BusesPerHour"] = data.busesPerHr
        fields["OperatingHours"] = data.operatingHrs
    return fields


# The document ID is the code in lowercase, e.g. FSKM is saved as fskm
def record_ref(record_type: str, code: str):
    if record_type not in RECORD_TYPES:
        raise HTTPException(400, "recordGone")
    return db.collection(RECORD_TYPES[record_type][0]).document(code.lower())


@app.get("/admin/records")
def list_records(admin: str = Depends(current_admin)):
    records = []
    for record_type, (collection, prefix) in RECORD_TYPES.items():
        for doc in db.collection(collection).get():
            saved = doc.to_dict()
            records.append({
                "id": f"{record_type}/{doc.id}",
                "type": record_type,
                "code": doc.id.upper(),
                "name": saved.get(prefix + "Name", ""),
                "location": saved.get(prefix + "Location", ""),
                "status": saved.get(prefix + "Status", "Active"),
                "busesPerHr": saved.get("BusesPerHour", 0),
                "operatingHrs": saved.get("OperatingHours", 0),
                "icon": saved.get("FacultyIcon", ""),
                "lat": saved.get("lat"),
                "lng": saved.get("lng"),
            })
    return records


@app.post("/admin/records")
def add_record(data: RecordData, admin: str = Depends(current_admin)):
    if not re.fullmatch(r"[A-Za-z0-9_-]{2,20}", data.code):
        raise HTTPException(400, "badCode")
    ref = record_ref(data.type, data.code)
    if ref.get().exists:
        raise HTTPException(400, "codeTaken")
    ref.set({RECORD_TYPES[data.type][1] + "Code": data.code.upper(), **record_fields(data)})
    return {"ok": True}


# update() changes only these fields. Any others in the document are kept.
@app.put("/admin/records/{record_type}/{code}")
def edit_record(record_type: str, code: str, data: RecordData, admin: str = Depends(current_admin)):
    ref = record_ref(record_type, code)
    if data.type != record_type or not ref.get().exists:
        raise HTTPException(400, "recordGone")
    fields = record_fields(data)
    if "lat" not in fields:  # both boxes were emptied
        fields["lat"] = fields["lng"] = firestore.DELETE_FIELD
    ref.update(fields)
    return {"ok": True}


@app.delete("/admin/records/{record_type}/{code}")
def delete_record(record_type: str, code: str, admin: str = Depends(current_admin)):
    record_ref(record_type, code).delete()
    # Everyone who had chosen this faculty now has none, so they must pick another one
    if record_type == "faculty":
        for user in db.collection("Users").where(filter=FieldFilter("faculty", "==", code.lower())).get():
            user.reference.update({"faculty": None})
    return {"ok": True}


MAPS_KEY_FILE = Path(__file__).parent.parent / "API KEYS AND DB SETUP" / "Google maps api demo key.txt"

@app.get("/maps-key")
def maps_key():
    return {"key": MAPS_KEY_FILE.read_text(encoding="utf-8-sig").strip()}

ILMU_KEY_FILE = MAPS_KEY_FILE.parent / "ilmuAi api key.txt"

@app.get("/search")
def search(q: str, username: str = Depends(current_user)):
    # Get the active faculties from Firestore
    places = {}
    for doc in db.collection("Faculty").stream():
        data = doc.to_dict()
        if data.get("FacultyStatus") == "Active":
            places[doc.id] = data.get("FacultyName", "")

    place_list = "\n".join(f"{code} = {name}" for code, name in places.items())

    rules = (
        "You match a UiTM student's search to one place. "
        "The search can be Malay, English, slang or have typos.\n"
        "If the search is exactly a code from the list, use that code. "
        "Otherwise, work out what the words mean and compare them with the place NAMES, "
        "not with codes that only look similar.\n"
        "Students shorten words: f = fakulti, komp or comp = komputer, "
        "mekanikal or mech = mekanikal, undang2 or law = undang-undang, "
        "lukis or art = seni lukis, sukan or sport = sukan.\n"
        "Example: 'fkomp' means fakulti komputer, so choose the place with Komputer in its name.\n"
        "Reply with only the code from this list, nothing else. "
        "If you are not sure, reply: unsure\n\n" + place_list
    )

    answer = requests.post(
        "https://api.ilmu.ai/v1/chat/completions",
        headers={"Authorization": "Bearer " + ILMU_KEY_FILE.read_text(encoding="utf-8-sig").strip()},
        json={
            "model": "nemo-super",
            "messages": [
                {"role": "system", "content": rules},
                {"role": "user", "content": q},
            ],
            "temperature": 0,
        },
        timeout=30,
    )
    if answer.status_code != 200:
        return {"error": answer.status_code, "message": answer.text}

    reply = (answer.json()["choices"][0]["message"]["content"] or "").strip().lower()

    if reply not in places:
        return {"found": None}
    data = db.collection("Faculty").document(reply).get().to_dict()
    return {"found": reply, "name": data.get("FacultyName"), "lat": data.get("lat"), "lng": data.get("lng")}

# Show the website pages. Keep this at the bottom of the file.
PAGES = Path(__file__).resolve().parent.parent / "smartcommute"
app.mount("/", StaticFiles(directory=PAGES, html=True), name="pages")