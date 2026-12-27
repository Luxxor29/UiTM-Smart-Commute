// Account Profile column on settings.html
const byId = (id) => document.getElementById(id);
const me = SC.requireLogin();
if (me) startProfile();

function profileMessage(text, isError = false) {
  byId('profileMessage').textContent = text;
  byId('profileMessage').style.color = isError ? '#a30d0d' : '#047857';
}

const PROBLEMS = {
  needNew: 'Enter a new password.', wrongOld: 'Old password is wrong.', badEmail: 'Enter a valid email address.',
  emailTaken: 'That email already has an account.', shortPassword: 'Password must be at least 8 characters.',
  longPassword: 'Password is too long.', demoOnly: 'The demo account cannot change its email or password.',
  noServer: 'Not saved. Check that the server is running.'
};
const showProblem = (error) => profileMessage(PROBLEMS[error] ?? 'Not saved. Please log in again.', true);

// Pop-up that says what was saved, e.g. showSaved('name', 'email').
// If it is already open, the new items are added to it.
let savedItems = [];
function showSaved(...items) {
  const popup = byId('savedPopup');
  savedItems = popup.open ? [...new Set([...savedItems, ...items])] : items;
  byId('savedText').textContent =
    `Your ${new Intl.ListFormat('en').format(savedItems)} ${savedItems.length > 1 ? 'have' : 'has'} been updated.`;
  if (!popup.open) popup.showModal();
}

// Used by the location cards, faculty cards and buffer slider in settings.html
async function saveSetting(changes) {
  const error = await SC.update(changes);
  if (error) showProblem(error);
  else if (changes.faculty && !SC.user().faculty) location.reload(); // that faculty was just deleted
}

// After saving a home: fills the box with the place Google found, or says that it found none
function showHome(typed) {
  const { address, homeLat } = SC.user();
  if (byId('address').value.trim() === typed) byId('address').value = address; // unless they are typing again
  if (address && homeLat === null) {
    profileMessage("Saved, but Google couldn't find this place. Try adding the area, e.g. Seksyen 7.", true);
  } else profileMessage(homeLat ? 'Saved as the closest match on Google Maps.' : 'Saved.');
}

// Makes one card for each Active faculty in Firestore, so the admin's changes show up here
async function loadFaculties() {
  const track = byId('carouselTrack');
  const faculties = await SC.askServer('/faculties', undefined, 'GET');
  if (faculties.error) {
    track.firstElementChild.textContent = 'Could not load the faculties. Check that the server is running, then refresh.';
    return;
  }
  track.replaceChildren(...faculties.map(({ code, name, icon: savedIcon }) => {
    const [icon, colour] = facultyIcon(code, savedIcon);
    const card = document.createElement('div');
    card.className = 'faculty-card snap-start flex-none w-[calc(33.333%-8px)] max-sm:[&_.card-inner]:px-1.5 sm:w-[calc(20%-9.6px)] cursor-pointer';
    card.title = name;
    card.innerHTML = `
      <div class="card-inner border border-gray-200 bg-white hover:border-purple-300 rounded-xl p-3.5 flex flex-col items-center justify-center text-center shadow-xs relative group">
        <div class="w-10 h-10 rounded-lg ${colour} text-white flex items-center justify-center mb-2 shadow-sm font-bold text-xs">
          <i></i>
        </div>
        <span class="card-code font-bold text-gray-800 text-sm tracking-wide max-w-full truncate"></span>
        <span class="card-name text-[10px] text-gray-400 font-medium mt-0.5 line-clamp-2"></span>
      </div>`;
    card.querySelector('i').className = `fa-solid ${icon} text-base`;
    card.querySelector('.card-code').textContent = code;
    card.querySelector('.card-name').textContent = name.replace(/^Faculty of /i, '');
    card.addEventListener('click', () => { profileMessage(''); selectFaculty(card, code); });
    if (code === me.faculty) selectFaculty(card, code);
    return card;
  }));
  // Updates the arrows and page dots now, and again whenever the cards change size
  if (faculties.length) new ResizeObserver(updateCarousel).observe(track.firstElementChild);
  if (me.faculty && !faculties.some(f => f.code === me.faculty)) {
    profileMessage(`Your faculty (${me.faculty}) is no longer available. Please choose another one.`, true);
  }
}

function startProfile() {
  byId('name').value = me.name;
  byId('email').value = me.email;
  byId('address').value = me.address;
  SC.drawAvatar(byId('avatar'), me);

  // Show the location type, faculty and buffer saved last time
  selectLocation(me.locationType);
  loadFaculties();
  if (me.role !== 'admin') selectPreset(Math.min(me.buffer, 15)); // older test accounts could have 30
  SC.hideBufferForAdmin(me);

  if (!SC.isSetUp(me)) profileMessage('Set your home location, location type and faculty to see your commute on the map.');

  byId('editName').addEventListener('click', () => byId('name').select());

  // Name and home location save by themselves when you press Enter or click away
  for (const [field, label] of [['name', 'name'], ['address', 'home location']]) {
    byId(field).addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); byId(field).blur(); } // saves only this box
    });
    byId(field).addEventListener('change', async () => {
      const value = byId(field).value.trim();
      if (field === 'name' && !value) return profileMessage('Name cannot be empty.', true);
      if (value === SC.user()[field]) return; // nothing changed
      if (field === 'address') profileMessage('Finding your home on Google Maps...');
      const error = await SC.update({ [field]: value });
      if (error) return showProblem(error);
      SC.drawAvatar(byId('avatar'), SC.user());
      if (field === 'address') showHome(value);
      else profileMessage('Saved.');
      showSaved(label);
    });
  }

  // Shrink the picture to 200px so it fits in storage
  byId('avatar').addEventListener('click', () => byId('photo').click());
  byId('photo').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    event.target.value = ''; // so the same picture can be picked again
    if (!file) return;
    try {
      const picture = await createImageBitmap(file);
      const side = Math.min(picture.width, picture.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 200;
      canvas.getContext('2d').drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, 200, 200);
      const error = await SC.update({ photo: canvas.toDataURL('image/jpeg', 0.85) });
      if (error) return showProblem(error);
      SC.drawAvatar(byId('avatar'), SC.user());
      profileMessage('Picture updated.');
    } catch { profileMessage('Could not use that picture.', true); }
  });

  // Leaving both password boxes empty keeps the current password
  byId('profileForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = byId('name').value.trim(), newPassword = byId('password').value, oldPassword = byId('oldPassword').value;
    const email = byId('email').value.trim(), address = byId('address').value.trim();
    if (!name) return profileMessage('Name cannot be empty.', true);
    if (oldPassword && !newPassword) return profileMessage(PROBLEMS.needNew, true);
    const button = byId('profileForm').querySelector('button:not([type])');
    button.disabled = true;
    profileMessage('Saving...');
    // Sends the cards and slider too, so Firestore always matches what is on the page
    const before = SC.user();
    const { locationType, faculty, buffer } = before;
    const bufferChange = me.role === 'admin' ? {} : { buffer: Math.min(buffer, 15) }; // admins have no buffer
    const homeChange = address === before.address ? {} : { address }; // it usually saves by itself
    const error = await SC.save({ name, email, ...homeChange,
                                  locationType, faculty, ...bufferChange, oldPassword, newPassword });
    button.disabled = false;
    if (error) return showProblem(error);
    byId('password').value = byId('oldPassword').value = '';
    SC.drawAvatar(byId('avatar'), SC.user());
    if ('address' in homeChange) showHome(address);
    else profileMessage('Saved.');
    const saved = [];
    if (name !== before.name) saved.push('name');
    if (email.toLowerCase() !== before.email) saved.push('email');
    if (address !== before.address) saved.push('home location');
    if (newPassword) saved.push('password');
    if (saved.length) showSaved(...saved);
  });
}
