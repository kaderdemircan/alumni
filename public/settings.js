const settingsDialog = document.querySelector('.site-settings');
const settingsTrigger = document.querySelector('.site-settings-trigger');
const closeSettings = settingsDialog.querySelector('[aria-label]');
const settingsStatus = settingsDialog.querySelector('[role="status"]');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const colorPreference = window.matchMedia('(prefers-color-scheme: dark)');
const storagePrefix = 'alumni.settings.';
const defaults = { language: 'en', theme: 'system', underlineLinks: 'false', reduceMotion: null };
const preferences = { ...defaults };
const controls = settingsDialog.querySelectorAll('input, select');

const turkish = new Map(Object.entries({
    'Settings': 'Ayarlar', 'Close settings': 'Ayarları kapat',
    'Preferences are saved in this browser.': 'Tercihler bu tarayıcıya kaydedilir.',
    'Language': 'Dil', 'Theme': 'Tema', 'System': 'Sistem',
    'Light': 'Açık', 'Dark': 'Koyu', 'Accessibility': 'Erişilebilirlik',
    'Underline links': 'Bağlantıların altını çiz',
    'Make links easier to spot.': 'Bağlantıların daha kolay fark edilmesini sağlar.',
    'Reduce motion': 'Hareketi azalt',
    'Limit animations and smooth scrolling.': 'Animasyonları ve yumuşak kaydırmayı sınırlar.',
    'Restore defaults': 'Varsayılana dön',
    'Preferences saved.': 'Tercihler kaydedildi.',
    'Defaults restored.': 'Varsayılan ayarlar geri yüklendi.',
    'Applied for this page.': 'Bu sayfa için uygulandı.',
    'Alumni Network': 'Mezun Ağı', 'Home': 'Ana Sayfa', 'About': 'Hakkımızda',
    'Directory': 'Mezun Rehberi', 'Announcements': 'Duyurular', 'Careers': 'Kariyer',
    'Mentorship': 'Mentorluk', 'API Docs': 'API Belgeleri',
    'Main navigation': 'Ana menü', 'Account': 'Hesap',
    'Sign In': 'Giriş Yap', 'Sign Out': 'Çıkış Yap', 'Register': 'Kayıt Ol',
    'My Profile': 'Profilim', 'Admin Panel': 'Yönetim Paneli', 'Dashboard': 'Kontrol Paneli',
    'Users': 'Kullanıcılar', 'Job Postings': 'İş İlanları', 'View Site': 'Siteyi Gör',
    'Student Hub': 'Öğrenci Merkezi', 'Alumni Hub': 'Mezun Merkezi',
    'University Staff Hub': 'Üniversite Personeli Merkezi',
    'Welcome back.': 'Tekrar hoş geldiniz.', 'Email Address': 'E-posta Adresi',
    'Password': 'Şifre', 'Sign In →': 'Giriş Yap →', 'Create one →': 'Hesap oluştur →',
    'Account Access': 'Hesaba Giriş', '— or —': '— veya —',
    "Don't have an account?": 'Hesabınız yok mu?',
    'Sign in to your Alumni Network account to access your profile, career tools, and community resources.':
        'Profilinize, kariyer araçlarına ve topluluk kaynaklarına erişmek için Mezun Ağı hesabınıza giriş yapın.',
    'Connecting graduates with lasting purpose.': 'Mezunları kalıcı bir amaç etrafında buluşturuyoruz.'
}));

const textNodes = [];
for (const element of document.querySelectorAll(
    '[data-setting-text], .site-nav a, .site-nav button, .sidebar-nav a, .sidebar-footer a, .admin-topbar h1, #loginForm label, #loginForm button, .login-shell a[href="/register"]'
)) {
    for (const node of element.childNodes) {
        if (node.nodeType === Node.TEXT_NODE && turkish.has(node.textContent.trim())) {
            textNodes.push([node, node.textContent]);
        }
    }
}
const navigationLabels = Array.from(document.querySelectorAll('.site-nav nav[aria-label]'),
    element => [element, element.getAttribute('aria-label')]);

function translate(text) {
    return preferences.language === 'tr' ? (turkish.get(text) ?? text) : text;
}

function applyPreferences() {
    const root = document.documentElement;
    root.lang = preferences.language;
    root.dataset.theme = preferences.theme === 'system'
        ? (colorPreference.matches ? 'dark' : 'light') : preferences.theme;
    root.dataset.underlineLinks = preferences.underlineLinks;
    root.dataset.reduceMotion = preferences.reduceMotion ?? String(motionPreference.matches);

    for (const control of controls) {
        if (control.type === 'checkbox') {
            control.checked = root.dataset[control.name] === 'true';
        } else {
            control.value = preferences[control.name];
        }
    }
    for (const [node, original] of textNodes) {
        node.textContent = original.replace(original.trim(), translate(original.trim()));
    }
    for (const [element, label] of navigationLabels) {
        element.setAttribute('aria-label', translate(label));
    }
    closeSettings.setAttribute('aria-label', translate('Close settings'));
}

try {
    for (const control of controls) {
        const saved = localStorage.getItem(storagePrefix + control.name);
        const valid = control.type === 'checkbox'
            ? ['true', 'false'].includes(saved)
            : Array.from(control.options).some(option => option.value === saved);
        if (valid) preferences[control.name] = saved;
    }
} catch {
    // Preferences still work for the current page when storage is unavailable.
}

settingsTrigger.addEventListener('click', () => {
    settingsStatus.textContent = '';
    settingsDialog.showModal();
});

settingsDialog.addEventListener('change', ({ target }) => {
    preferences[target.name] = target.type === 'checkbox' ? String(target.checked) : target.value;
    applyPreferences();
    try {
        localStorage.setItem(storagePrefix + target.name, preferences[target.name]);
        settingsStatus.textContent = translate('Preferences saved.');
    } catch {
        settingsStatus.textContent = translate('Applied for this page.');
    }
});

settingsDialog.querySelector('.site-settings__reset').addEventListener('click', () => {
    Object.assign(preferences, defaults);
    applyPreferences();
    try {
        for (const name of Object.keys(defaults)) localStorage.removeItem(storagePrefix + name);
        settingsStatus.textContent = translate('Defaults restored.');
    } catch {
        settingsStatus.textContent = translate('Applied for this page.');
    }
});

motionPreference.addEventListener('change', applyPreferences);
colorPreference.addEventListener('change', applyPreferences);
applyPreferences();
settingsTrigger.hidden = false;
