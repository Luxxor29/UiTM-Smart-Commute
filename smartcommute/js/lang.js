// English and Malay text for the landing, sign up and log in pages.
const TEXT = {
  en: {
    welcome: 'Welcome to', tagline: 'Navigation for UiTM Shah Alam Students & Staff',
    start: "Let's start here...", login: 'Log In', signup: 'Sign Up',
    name: 'Name', email: 'Email', username: 'Username', password: 'Password', confirm: 'Confirm Password',
    emailOrUsername: 'Email/Username', haveAccount: 'Already have an account?', noAccount: 'New here?',
    badEmail: 'Enter a valid email address.', emailTaken: 'That email already has an account.',
    badName: 'Enter your name, up to 50 characters.',
    badUsername: 'Username must be 3 to 20 letters, numbers, dots or underscores.',
    usernameTaken: 'That username is taken.', shortPassword: 'Password must be at least 8 characters.',
    longPassword: 'Password is too long.', mismatch: 'The two passwords do not match.',
    badLogin: 'Wrong email, username or password.',
    wait: 'Please wait...', noServer: 'The server is not answering. Check that it is running.'
  },
  ms: {
    welcome: 'Selamat datang ke', tagline: 'Navigasi untuk Pelajar & Staf UiTM Shah Alam',
    start: 'Mula di sini...', login: 'Log Masuk', signup: 'Daftar',
    name: 'Nama', email: 'E-mel', username: 'Nama Pengguna', password: 'Kata Laluan', confirm: 'Sahkan Kata Laluan',
    emailOrUsername: 'E-mel/Nama Pengguna', haveAccount: 'Sudah ada akaun?', noAccount: 'Pengguna baharu?',
    badEmail: 'Masukkan alamat e-mel yang sah.', emailTaken: 'E-mel itu sudah mempunyai akaun.',
    badName: 'Masukkan nama anda, tidak melebihi 50 aksara.',
    badUsername: 'Nama pengguna mesti 3 hingga 20 huruf, nombor, titik atau garis bawah.',
    usernameTaken: 'Nama pengguna itu telah diambil.', shortPassword: 'Kata laluan mesti sekurang-kurangnya 8 aksara.',
    longPassword: 'Kata laluan terlalu panjang.', mismatch: 'Kedua-dua kata laluan tidak sepadan.',
    badLogin: 'E-mel, nama pengguna atau kata laluan salah.',
    wait: 'Sila tunggu...', noServer: 'Pelayan tidak menjawab. Pastikan pelayan sedang berjalan.'
  }
};
const currentLang = () => localStorage.getItem('sc_lang') === 'ms' ? 'ms' : 'en';
const t = (key) => TEXT[currentLang()][key];

function applyLang() {
  document.documentElement.lang = currentLang();
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  document.querySelectorAll('[data-lang]').forEach(btn =>
    btn.setAttribute('aria-pressed', btn.dataset.lang === currentLang()));
}
document.querySelectorAll('[data-lang]').forEach(btn => btn.addEventListener('click', () => {
  localStorage.setItem('sc_lang', btn.dataset.lang);
  applyLang();
}));
applyLang();
