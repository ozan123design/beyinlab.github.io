
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = id => document.getElementById(id);

let mode = 'login';

function showMessage(text, error = false) {
  const el = $('authMessage');
  el.textContent = text;
  el.style.color = error ? '#ff7777' : '#54d69a';
}

function setMode(value) {
  mode = value;
  $('authLoginTab').classList.toggle('active', mode === 'login');
  $('authRegisterTab').classList.toggle('active', mode === 'register');
  $('authSubmitBtn').textContent =
    mode === 'login' ? 'Giriş Yap' : 'Hesap Oluştur';
  showMessage('');
}

$('authOpenBtn').addEventListener('click', () => {
  $('authModal').hidden = false;
});

$('authCloseBtn').addEventListener('click', () => {
  $('authModal').hidden = true;
});

$('authLoginTab').addEventListener('click', () => setMode('login'));
$('authRegisterTab').addEventListener('click', () => setMode('register'));

$('authForm').addEventListener('submit', async event => {
  event.preventDefault();

  const email = $('authEmail').value.trim();
  const password = $('authPassword').value;

  $('authSubmitBtn').disabled = true;
  showMessage('İşlem yapılıyor...');

  try {
    let result;

    if (mode === 'register') {
      result = await supabase.auth.signUp({ email, password });
    } else {
      result = await supabase.auth.signInWithPassword({ email, password });
    }

    if (result.error) throw result.error;

    if (mode === 'register' && !result.data.session) {
      showMessage('Kayıt oluşturuldu. Oturum için Supabase ayarlarını kontrol et.');
      return;
    }

    $('authForm').reset();
    $('authModal').hidden = true;
    showMessage('İşlem başarılı!');
  } catch (error) {
    showMessage(error.message, true);
  } finally {
    $('authSubmitBtn').disabled = false;
  }
});

$('googleAuthBtn').addEventListener('click', async () => {
  showMessage('Google girişine yönlendiriliyorsun...');

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin + window.location.pathname
    }
  });

  if (error) showMessage(error.message, true);
});

$('authLogoutBtn').addEventListener('click', async () => {
  const { error } = await supabase.auth.signOut();
  if (error) showMessage(error.message, true);
});

function updateUser(user) {
  $('authOpenBtn').hidden = !!user;
  $('authUserArea').hidden = !user;

  if (user) {
    $('authUserLabel').textContent =
      user.user_metadata?.full_name || user.email;
    $('authModal').hidden = true;
  }
}

supabase.auth.onAuthStateChange((_event, session) => {
  updateUser(session?.user || null);
});

supabase.auth.getSession().then(({ data, error }) => {
  if (error) {
    showMessage(error.message, true);
    return;
  }
  updateUser(data.session?.user || null);
});
