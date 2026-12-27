# Run this to copy the dashboard's sample records into Firestore:  python seed.py
# It only fills in what is missing. Anything already in Firestore is kept,
# but samples you deleted in the dashboard come back.
from main import RecordData, RECORD_TYPES, db, record_fields

SAMPLES = [
    ("faculty", "FSKM", "Faculty of Computer & Mathematical Sciences", "InforTech Complex", "Active"),
    ("faculty", "FSG", "Faculty of Applied Sciences", "Science Complex", "Active"),
    ("faculty", "FUU", "Faculty of Law", "Legal Studies Block", "Active"),
    ("faculty", "FAB", "Faculty of Architecture, Planning & Surveying", "Built Environment Hub", "Active"),
    ("faculty", "FSSR", "Faculty of Art & Design", "Creative Arts Square", "Active"),
    ("faculty", "FKA", "Faculty of Civil Engineering", "To be confirmed", "Active"),
    ("faculty", "FKE", "Faculty of Electrical Engineering", "To be confirmed", "Active"),
    ("faculty", "FKK", "Faculty of Chemical Engineering", "To be confirmed", "Active"),
    ("faculty", "FP", "Faculty of Pharmacy", "To be confirmed", "Active"),
    ("faculty", "FSR", "Faculty of Sports Science & Recreation", "To be confirmed", "Active"),
    ("faculty", "FKPM", "Faculty of Communication & Media Studies", "To be confirmed", "Active"),
    ("gate", "GATE-01", "Main Gate (Seksyen 2)", "Persiaran Dato' Menteri Roundabout", "Active"),
    ("gate", "GATE-02", "Back Gate (Seksyen 7)", "Near UNISEL / Commercial Hub", "Active"),
    ("gate", "GATE-03", "Hotel UiTM Gate (Pintu 3)", "Seksyen 6 Access Road", "Restricted"),
    ("stop", "STOP-SEC7", "Seksyen 7 Commercial Stop", "Commercial Hub", "Active"),
    ("stop", "STOP-INTEC", "INTEC College Stop", "Section 17 Access", "Active"),
    ("stop", "STOP-FSKM", "FSKM Shuttle Stop", "FSKM / FSR / FKPM Hub", "Active"),
]

# Sample traffic at each gate, one number per hour from 7 AM to 7 PM. 0 is closed, 10 is a severe queue
CONGESTION = {
    "GATE-01": [3, 9, 8, 5, 4, 3, 4, 6, 8, 9, 5, 3, 2],
    "GATE-02": [4, 8, 9, 7, 5, 4, 5, 7, 8, 7, 4, 3, 2],
    "GATE-03": [0, 8, 0, 0, 0, 0, 0, 0, 0, 7, 6, 0, 0],
}

for record_type, code, name, location, status in SAMPLES:
    collection, prefix = RECORD_TYPES[record_type]
    buses, hours = (4, 14) if record_type == "stop" else (0, 0)
    sample = record_fields(RecordData(type=record_type, code=code, name=name, location=location,
                                      status=status, busesPerHr=buses, operatingHrs=hours,
                                      congestion=CONGESTION.get(code)))
    ref = db.collection(collection).document(code.lower())
    saved = ref.get().to_dict() or {}
    ref.set({prefix + "Code": code, **sample, **saved})
    print("Ready:", collection, code.lower())
