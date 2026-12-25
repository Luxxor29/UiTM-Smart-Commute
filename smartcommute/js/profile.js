// Account Profile column on settings.html
const byId = (id) => document.getElementById(id);
const me = SC.requireLogin();
if (me) startProfile();

function profileMessage(text, isError = false) {
  byId('profileMessage').textContent = text;
  byId('profileMessage').style.color = isError ? '#a30d0d' : '#047857';
}

function startProfile() {
  byId('name').value = me.name;
  byId('email').value = me.email;
  byId('address').value = me.address;
  SC.drawAvatar(byId('avatar'), me);

  // Show the location type, faculty and buffer saved last time
  selectLocation(me.locationType);
  [...document.querySelectorAll('.faculty-card')].find(c => c.getAttribute('onclick').includes(`'${me.faculty}'`))?.click();
  selectPreset(Math.min(me.buffer, 15)); // older test accounts could have 30

  if (!SC.isSetUp(me)) profileMessage('Set your home location, location type and faculty to see your commute on the map.');

  byId('editName').addEventListener('click', () => byId('name').select());

  // Shrink the picture to 200px so it fits in storage
  byId('avatar').addEventListener('click', () => byId('photo').click());
  byId('photo').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const picture = await createImageBitmap(file);
      const side = Math.min(picture.width, picture.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 200;
      canvas.getContext('2d').drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, 200, 200);
      SC.update({ photo: canvas.toDataURL('image/jpeg', 0.85) });
      SC.drawAvatar(byId('avatar'), SC.user());
      profileMessage('Picture updated.');
    } catch { profileMessage('Could not use that picture.', true); }
    event.target.value = '';
  });

  // Leaving both password boxes empty keeps the current password
  const problems = { needNew: 'Enter a new password.', wrongOld: 'Old password is wrong.', badEmail: 'Enter a valid email address.', emailTaken: 'That email already has an account.', shortPassword: 'Password must be at least 8 characters.', longPassword: 'Password is too long.' };
  byId('profileForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = byId('name').value.trim(), email = byId('email').value.trim(), newPassword = byId('password').value, oldPassword = byId('oldPassword').value;
    const problem = SC.checkEmail(email, me.username) 
      || (oldPassword && !newPassword ? 'needNew' : '')
      || (newPassword && !SC.isMyPassword(oldPassword) ? 'wrongOld' : '')
      || (newPassword && SC.checkPassword(newPassword));
    if (!name || problem) return profileMessage(name ? problems[problem] : 'Name cannot be empty.', true);
    SC.update({ name, email, address: byId('address').value.trim(), newPassword });
    byId('password').value = byId('oldPassword').value = '';
    SC.drawAvatar(byId('avatar'), SC.user());
    profileMessage('Saved.');
  });
}
