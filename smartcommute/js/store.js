// Accounts and account settings.
// Sign up and log in go through the FastAPI server to Firestore.
// The logged-in user's profile is also copied to this browser, so every page can show it quickly.
const SC = (() => {
  // Minutes added for getting out of each type of home
  const LOCATION_BUFFER = { highrise: 10, flat: 8, landed: 0 };

  const LOCATION_NAME = { highrise: 'High Rise', landed: 'Landed', flat: 'Flat' };

  // A new account has none of these, so the map shows no commute until all three are set
  const isSetUp = (u) => Boolean(u.address && u.locationType && u.faculty);

  // The one total to add to travel time. The map can use SC.totalBuffer(SC.user()).
  // Admins have no buffer.
  const totalBuffer = (u) => u.role === 'admin' ? 0 : (LOCATION_BUFFER[u.locationType] ?? 0) + u.buffer;

  // Built-in demo account, password 0000. It works in the browser only.
  const DEMO_ACCOUNTS = [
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
    photo: '', address: '', locationType: '', faculty: '', buffer: 0,
    role: 'user', ...account
  });

  const accounts = () => read('sc_accounts', []);

  // Runs once per browser: adds the demo accounts, or updates older copies of them.
  if (read('sc_demo', 0) < 3) {
    const saved = accounts();
    DEMO_ACCOUNTS.forEach(demo => {
      const existing = saved.find(a => a.username === demo.username);
      if (!existing) saved.push(withDefaults(demo));
      else if (demo.address && !existing.address) {
        Object.assign(existing, { address: demo.address, locationType: demo.locationType, faculty: demo.faculty });
      }
    });
    write('sc_accounts', saved);
    write('sc_demo', 3);
  }
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();

  // Sends data to the FastAPI server (server/main.py). Gives back its answer, or { error: 'code' }.
  // The token proves who is logged in, like a session cookie in PHP.
  async function askServer(path, data, method = 'POST') {
    try {
      const reply = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${read('sc_token', '')}` },
        body: data && JSON.stringify(data),
        keepalive: method === 'PUT' && !data.photo // finishes saving even if the user leaves the page
      });
      const answer = await reply.json();
      if (reply.ok) return answer;
      return { error: [400, 401, 403].includes(reply.status) ? answer.detail : 'noServer' };
    } catch { return { error: 'noServer' }; }
  }

  // Remembers who is logged in, so the other pages can show them. The password is never kept here.
  function remember(account) {
    const { passwordHash, token, ...safe } = withDefaults({ name: account.username, ...account });
    write('sc_accounts', [...accounts().filter(a => !same(a.username, safe.username)), safe]);
    write('sc_session', safe.username);
    write('sc_token', token);
    return safe;
  }

  // Saves the new user in Firestore. Returns an error code, or '' when it worked.
  async function signUp({ name, email, username, password, confirm }) {
    if (password !== confirm) return 'mismatch';
    const answer = await askServer('/signup', { name, email, username, password });
    if (answer.error) return answer.error;
    remember({ ...answer, email: email.trim().toLowerCase() });
    return '';
  }

  // Checks the login in Firestore. Returns the account, or { error: 'code' }.
  async function logIn(id, password) {
    const answer = await askServer('/login', { id, password });
    if (answer.error) return demoLogIn(id, password) ?? answer;
    return remember({ ...answer, faculty: (answer.faculty ?? '').toUpperCase() });
  }

  // student/0000 is not in Firestore, so it has no token and cannot use the server.
  function demoLogIn(id, password) {
    if (!DEMO_ACCOUNTS.some(d => same(d.username, id.trim()))) return null;
    const account = accounts().find(a => same(a.username, id.trim()));
    if (!account?.passwordHash || !bcryptjs().compareSync(password, account.passwordHash)) return null;
    write('sc_session', account.username);
    localStorage.removeItem('sc_token');
    return account;
  }

  function logOut() { localStorage.removeItem('sc_session'); localStorage.removeItem('sc_token'); location.href = 'index.html'; }

  const user = () => {
    const account = accounts().find(a => a.username === read('sc_session', ''));
    return account ? withDefaults(account) : null;
  };

  const isDemo = () => !read('sc_token', '') && DEMO_ACCOUNTS.some(d => d.username === read('sc_session', ''));

  function saveHere(changes) {
    const me = user().username;
    write('sc_accounts', accounts().map(a => a.username === me ? { ...a, ...changes } : a));
  }

  // Saves everything passed in to Firestore. Returns an error code, or '' when it worked.
  async function save({ oldPassword, newPassword, ...changes }) {
    if (isDemo()) {
      if (newPassword || (changes.email && changes.email !== user().email)) return 'demoOnly';
      saveHere(changes);
      return '';
    }
    const sent = { ...changes };
    if (newPassword) Object.assign(sent, { oldPassword, newPassword });
    if ('faculty' in sent) sent.faculty = sent.faculty.toLowerCase(); // fskm in Firestore, FSKM on the pages
    const answer = await askServer('/me', sent, 'PUT');
    if (!answer.error) {
      if (changes.email) changes.email = answer.email;
      if ('address' in changes) { // the place Google found, homeLat is null if it found none
        Object.assign(changes, { address: answer.address, homeLat: answer.homeLat, homeLng: answer.homeLng });
      }
      if (changes.faculty && !answer.faculty) changes.faculty = ''; // an admin deleted that faculty
      saveHere(changes);
    }
    return answer.error ?? '';
  }

  // For the cards and the slider: skips values that are already saved, and shows the new one on
  // the map right away. If the server refuses it, the old value comes back.
  let lastSave = Promise.resolve();
  function update(changes) {
    const before = user();
    const changed = Object.fromEntries(Object.entries(changes).filter(([key, value]) => value !== before[key]));
    if (Object.keys(changed).length === 0) return Promise.resolve('');
    saveHere(changed);
    lastSave = lastSave.then(async () => { // one at a time, so the last click wins
      const error = await save(changed);
      if (error) saveHere(Object.fromEntries(Object.keys(changed).map(key => [key, before[key]])));
      return error;
    });
    return lastSave;
  }

  // Runs on every page: if an admin deleted this user's faculty, forget it here too and show the page again
  async function checkFaculty() {
    const code = user()?.faculty;
    if (!code) return;
    const answer = await askServer(`/faculties/${encodeURIComponent(code.toLowerCase())}`, undefined, 'GET');
    if (answer.error !== 'Faculty not found' || user()?.faculty !== code) return;
    saveHere({ faculty: '' });
    location.reload();
  }
  checkFaculty();

  // Hides the parts marked data-buffer when an admin is logged in
  function hideBufferForAdmin(u) {
    if (u.role === 'admin') document.querySelectorAll('[data-buffer]').forEach(el => { el.style.display = 'none'; });
  }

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

  return { askServer, signUp, logIn, logOut, user, save, update, requireLogin, hideBufferForAdmin, drawAvatar,
           LOCATION_BUFFER, LOCATION_NAME, isSetUp, totalBuffer };
})();
