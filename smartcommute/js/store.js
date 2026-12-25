// Accounts and account settings.
// PROTOTYPE: everything is kept in this browser's localStorage. When Firebase is added,
// only this file should need to change, because every page goes through the SC functions below.
const SC = (() => {
  // Minutes added for getting out of each type of home
  const LOCATION_BUFFER = { highrise: 10, flat: 8, landed: 0 };

  const LOCATION_NAME = { highrise: 'High Rise', landed: 'Landed', flat: 'Flat' };

  // A new account has none of these, so the map shows no commute until all three are set
  const isSetUp = (u) => Boolean(u.address && u.locationType && u.faculty);

  // The one total to add to travel time. The map can use SC.totalBuffer(SC.user()).
  const totalBuffer = (u) => (LOCATION_BUFFER[u.locationType] ?? 0) + u.buffer;

  // Built-in demo accounts. Both use the password 0000. Remove them once Firebase is connected.
  const DEMO_ACCOUNTS = [
    { username: 'admin', email: 'admin@smartcommute.local', name: 'SmartCommute Admin', role: 'admin',
      passwordHash: '$2a$10$DAzuKRqTMpzZkX2gyctfnekZwCrJ5r4Y3sSj1zJVZLpL5POJL1ZVW' },
    { username: 'student', email: 'student@smartcommute.local', name: 'Demo Student', role: 'user',
      address: 'Puncak 7 Residences', locationType: 'highrise', faculty: 'FSKM',
      passwordHash: '$2a$10$60i7iYwch418jqT.tvWYheKe06tzqf8mYn1WBbhSla3yLZwiPwpGO' }
  ];
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const bcryptjs = () => window.dcodeIO.bcrypt;

  const withDefaults = (account) => ({
    photo: '', address: '', locationType: '', faculty: '', buffer: 10,
    role: 'user', ...account
  });

  const accounts = () => read('sc_accounts', []);

  // Runs once per browser: adds the demo accounts, or updates older copies of them.
  if (read('sc_demo', 0) < 3) {
    const saved = accounts();
    DEMO_ACCOUNTS.forEach(demo => {
      const existing = saved.find(a => a.username === demo.username);
      if (!existing) saved.push(withDefaults(demo));
      else if (demo.role === 'admin' && read('sc_demo', 0) < 2) existing.passwordHash = demo.passwordHash;
      else if (demo.address && !existing.address) {
        Object.assign(existing, { address: demo.address, locationType: demo.locationType, faculty: demo.faculty });
      }
    });
    write('sc_accounts', saved);
    write('sc_demo', 3);
  }
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();

  // Returns an error code, or '' when the value is fine.
  function checkEmail(email, self) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'badEmail';
    if (accounts().some(a => same(a.email, email) && a.username !== self)) return 'emailTaken';
    return '';
  }
  const checkPassword = (p) =>
    p.length < 8 ? 'shortPassword' : new TextEncoder().encode(p).length > 72 ? 'longPassword' : '';

  function signUp({ email, username, password, confirm }) {
    email = email.trim(); username = username.trim();
    const error = checkEmail(email)
      || (!/^[A-Za-z0-9_.]{3,20}$/.test(username) ? 'badUsername' : '')
      || (accounts().some(a => same(a.username, username)) ? 'usernameTaken' : '')
      || checkPassword(password)
      || (password !== confirm ? 'mismatch' : '');
    if (error) return error;
    write('sc_accounts', [...accounts(), withDefaults({
      email, username, name: username, passwordHash: bcryptjs().hashSync(password, 10)
    })]);
    write('sc_session', username);
    return '';
  }

  function logIn(id, password) {
    const account = accounts().find(a => same(a.username, id.trim()) || same(a.email, id.trim()));
    if (!account || !bcryptjs().compareSync(password, account.passwordHash)) return null;
    write('sc_session', account.username);
    return account;
  }

  function logOut() { localStorage.removeItem('sc_session'); location.href = 'index.html'; }

  const user = () => {
    const account = accounts().find(a => a.username === read('sc_session', ''));
    return account ? withDefaults(account) : null;
  };

  // Changes the logged-in account. Pass newPassword to change the password.
  function update({ newPassword, ...changes }) {
    if (newPassword) changes.passwordHash = bcryptjs().hashSync(newPassword, 10);
    const me = user().username;
    write('sc_accounts', accounts().map(a => a.username === me ? { ...a, ...changes } : a));
  }

  const isMyPassword = (password) => bcryptjs().compareSync(password, user().passwordHash);

  function requireLogin() {
    const u = user();
    if (!u) location.replace('login.html');
    return u;
  }

  // Puts the user's photo, or their first initial, into an element.
  function drawAvatar(el, u) {
    el.textContent = u.photo ? '' : u.name.charAt(0).toUpperCase();
    el.style.backgroundImage = u.photo ? `url("${u.photo}")` : '';
  }

  return { isMyPassword, checkEmail, checkPassword, signUp, logIn, logOut, user, update, requireLogin, drawAvatar,
           LOCATION_BUFFER, LOCATION_NAME, isSetUp, totalBuffer };
})();
