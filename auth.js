import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
} from './config.js';

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = id => document.getElementById(id);

let mode = 'login';

const modal = $('authModal');
const openBtn = $('authOpenBtn');
const closeBtn = $('authCloseBtn');
const loginTab = $('authLoginTab');
const registerTab = $('authRegisterTab');
const form = $('authForm');
const emailInput = $('authEmail');
const passwordInput = $('authPassword');
const submitBtn = $('authSubmitBtn');
const googleBtn = $('googleAuthBtn');
const logoutBtn = $('authLogoutBtn');
const userLabel = $('authUserLabel');

function showMessage(message, error = false) {
  const el = $('authMessage');

  if (!el) return;

  el.textContent = message;
  el.style.color = error ? '#ff7777' : '#54d69a';
}

function openModal() {
  modal?.classList.remove('hidden');
  modal?.setAttribute('aria-hidden', 'false');
}

function closeModal() {
  modal?.classList.add('hidden');
  modal?.setAttribute('aria-hidden', 'true');
}

function setMode(value) {
  mode = value;

  loginTab?.classList.toggle('active', mode === 'login');
  registerTab?.classList.toggle('active', mode === 'register');

  if (submitBtn) {
    submitBtn.textContent =
      mode === 'login' ? 'Giriş Yap' : 'Hesap Oluştur';
  }

  showMessage('');

  if (passwordInput) {
    passwordInput.value = '';
  }
}

// GİRİŞ PENCERESİNİ AÇ
openBtn?.addEventListener('click', () => {
  setMode('login');
  openModal();
});

// GİRİŞ PENCERESİNİ KAPAT
closeBtn?.addEventListener('click', closeModal);

// PENCERENİN DIŞINA TIKLAYINCA KAPAT
modal?.addEventListener('click', event => {
  if (event.target === modal) {
    closeModal();
  }
});

// ESC TUŞUYLA KAPAT
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && modal) {
    closeModal();
  }
});

// GİRİŞ SEKMESİ
loginTab?.addEventListener('click', () => {
  setMode('login');
});

// KAYIT SEKMESİ
registerTab?.addEventListener('click', () => {
  setMode('register');
});

// E-POSTA VE ŞİFRE İLE GİRİŞ / KAYIT
form?.addEventListener('submit', async event => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showMessage('E-posta ve şifre alanlarını doldur.', true);
    return;
  }

  if (password.length < 6) {
    showMessage('Şifre en az 6 karakter olmalıdır.', true);
    return;
  }

  submitBtn.disabled = true;
  showMessage('İşlem yapılıyor...');

  try {
    let result;

    if (mode === 'register') {
      result = await supabase.auth.signUp({
        email,
        password
      });
    } else {
      result = await supabase.auth.signInWithPassword({
        email,
        password
      });
    }

    if (result.error) {
      throw result.error;
    }

    if (mode === 'register' && !result.data.session) {
      showMessage(
        'Kayıt oluşturuldu. E-posta adresine gelen doğrulama bağlantısını kontrol et.'
      );
      return;
    }

    form.reset();
    closeModal();

    showMessage(
      mode === 'login'
        ? 'Giriş başarılı!'
        : 'Hesabın başarıyla oluşturuldu!'
    );

  } catch (error) {
    showMessage(error.message || 'Bir hata oluştu.', true);
  } finally {
    submitBtn.disabled = false;
  }
});

// GOOGLE İLE GİRİŞ
googleBtn?.addEventListener('click', async () => {
  googleBtn.disabled = true;
  showMessage('Google girişine yönlendiriliyorsun...');

  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin + window.location.pathname
      }
    });

    if (error) {
      throw error;
    }

  } catch (error) {
    showMessage(error.message || 'Google girişi başarısız.', true);
    googleBtn.disabled = false;
  }
});

// OTURUMU KAPAT
logoutBtn?.addEventListener('click', async () => {
  logoutBtn.disabled = true;

  try {
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw error;
    }

  } catch (error) {
    showMessage(error.message || 'Çıkış yapılamadı.', true);
  } finally {
    logoutBtn.disabled = false;
  }
});

// KULLANICI BİLGİLERİNİ GÜNCELLE
function updateUser(user) {
  if (openBtn) {
    openBtn.classList.toggle('hidden', !!user);
  }

  if (userLabel) {
    userLabel.classList.toggle('hidden', !user);

    if (user) {
      userLabel.textContent =
        user.user_metadata?.full_name || user.email;
    }
  }

  if (logoutBtn) {
    logoutBtn.classList.toggle('hidden', !user);
  }

  if (user) {
    closeModal();
  }
}

// OTURUM DEĞİŞİKLİKLERİNİ TAKİP ET
supabase.auth.onAuthStateChange((_event, session) => {
  updateUser(session?.user || null);
});

// SAYFA AÇILDIĞINDA MEVCUT OTURUMU KONTROL ET
async function checkSession() {
  try {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
      throw error;
    }

    updateUser(data.session?.user || null);

  } catch (error) {
    showMessage(
      error.message || 'Oturum bilgileri alınamadı.',
      true
    );
  }
}

checkSession();
