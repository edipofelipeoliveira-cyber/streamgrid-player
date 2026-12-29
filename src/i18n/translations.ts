export type AppLocale =
  | 'pt-BR'
  | 'en'
  | 'es'
  | 'fr'
  | 'de'
  | 'it'
  | 'ar'
  | 'tr'
  | 'hi'
  | 'ru';

export interface AppLocaleMeta {
  code: AppLocale;
  short: string;
  label: string;
  dir: 'ltr' | 'rtl';
}

export const APP_LOCALES: AppLocaleMeta[] = [
  { code: 'pt-BR', short: 'PT', label: 'Português (Brasil)', dir: 'ltr' },
  { code: 'en', short: 'EN', label: 'English', dir: 'ltr' },
  { code: 'es', short: 'ES', label: 'Español', dir: 'ltr' },
  { code: 'fr', short: 'FR', label: 'Français', dir: 'ltr' },
  { code: 'de', short: 'DE', label: 'Deutsch', dir: 'ltr' },
  { code: 'it', short: 'IT', label: 'Italiano', dir: 'ltr' },
  { code: 'ar', short: 'AR', label: 'العربية', dir: 'rtl' },
  { code: 'tr', short: 'TR', label: 'Türkçe', dir: 'ltr' },
  { code: 'hi', short: 'HI', label: 'हिन्दी', dir: 'ltr' },
  { code: 'ru', short: 'RU', label: 'Русский', dir: 'ltr' },
];

const LOCALE_STORAGE_KEY = 'vistuno_app_locale_v1';

export function detectInitialAppLocale(): AppLocale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY) as AppLocale | null;
    if (saved && APP_LOCALES.some((l) => l.code === saved)) return saved;
  } catch {
    // ignore
  }
  if (typeof navigator === 'undefined') return 'pt-BR';
  const raw = (navigator.language || 'pt-BR').toLowerCase();
  if (raw.startsWith('pt')) return 'pt-BR';
  if (raw.startsWith('es')) return 'es';
  if (raw.startsWith('fr')) return 'fr';
  if (raw.startsWith('de')) return 'de';
  if (raw.startsWith('it')) return 'it';
  if (raw.startsWith('ar')) return 'ar';
  if (raw.startsWith('tr')) return 'tr';
  if (raw.startsWith('hi')) return 'hi';
  if (raw.startsWith('ru')) return 'ru';
  return 'en';
}

export function applyAndSaveAppLocale(locale: AppLocale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore
  }
  const meta = APP_LOCALES.find((l) => l.code === locale) || APP_LOCALES[0];
  if (typeof document !== 'undefined') {
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
  }
}

export interface AppStrings {
  nav: {
    search: string;
    home: string;
    live: string;
    movies: string;
    series: string;
    mylist: string;
    kids: string;
    multiview: string;
    settings: string;
  };
  onboarding: {
    termsTitle: string;
    termsSubtitle: string;
    termsBody: string;
    termsBullet1: string;
    termsBullet2: string;
    termsBullet3: string;
    acceptBtn: string;
    choiceTitle: string;
    choiceSubtitle: string;
    guestBtn: string;
    guestHint: string;
    signInTab: string;
    signUpTab: string;
    emailLabel: string;
    usernameLabel: string;
    passwordLabel: string;
    submitSignIn: string;
    submitSignUp: string;
  };
  account: {
    tabLabel: string;
    guestBadge: string;
    trialBadge: string;
    limitedBadge: string;
    activeBadge: string;
    signInCta: string;
    signOutCta: string;
    security2faTitle: string;
    deleteAccountLink: string;
  };
}

const PT_STRINGS: AppStrings = {
  nav: {
    search: 'Busca',
    home: 'Início',
    live: 'TV ao Vivo',
    movies: 'Filmes',
    series: 'Séries',
    mylist: 'Minha Lista',
    kids: 'Infantil',
    multiview: 'Multi-Tela',
    settings: 'Configurações',
  },
  onboarding: {
    termsTitle: 'Termos de Uso & Política de Privacidade',
    termsSubtitle: 'Antes de continuar, confirme como o VISTUNO funciona.',
    termsBody:
      'O VISTUNO é exclusivamente um reprodutor de mídia independente e sem anúncios. Não fornecemos, hospedamos nem vendemos canais, filmes, séries ou playlists IPTV.',
    termsBullet1: 'Você é o único responsável pelas playlists (M3U ou Xtream Codes) que adicionar.',
    termsBullet2: 'Suas listas, favoritos e histórico ficam salvos localmente no seu dispositivo.',
    termsBullet3: 'Você pode usar sem conta (modo limitado) ou criar uma conta gratuita de 5 dias completos com 2FA.',
    acceptBtn: 'Li e concordo com os Termos e Privacidade',
    choiceTitle: 'Como deseja entrar no VISTUNO?',
    choiceSubtitle: 'Crie uma conta grátis (sem cartão) para liberar todos os recursos por 5 dias, ou teste direto sem conta.',
    guestBtn: 'Continuar sem Conta (Visitante)',
    guestHint: '1 lista • 1 perfil • Zero anúncios • Sem cadastro',
    signInTab: 'Já tenho conta',
    signUpTab: 'Criar conta grátis (5 dias)',
    emailLabel: 'E-mail',
    usernameLabel: 'Nome de usuário (opcional)',
    passwordLabel: 'Senha (mín. 8 caracteres)',
    submitSignIn: 'Entrar na Conta',
    submitSignUp: 'Criar Conta Grátis',
  },
  account: {
    tabLabel: 'Conta & Segurança',
    guestBadge: 'Modo Visitante (Sem Conta)',
    trialBadge: 'Avaliação Completa (5 dias)',
    limitedBadge: 'Modo Gratuito Limitado',
    activeBadge: 'Conta Ativa',
    signInCta: 'Entrar / Criar Conta Grátis',
    signOutCta: 'Sair da Conta',
    security2faTitle: 'Autenticação em Dois Fatores (2FA)',
    deleteAccountLink: 'Solicitar exclusão de conta e dados',
  },
};

const EN_STRINGS: AppStrings = {
  nav: {
    search: 'Search',
    home: 'Home',
    live: 'Live TV',
    movies: 'Movies',
    series: 'Series',
    mylist: 'My List',
    kids: 'Kids',
    multiview: 'Multi-View',
    settings: 'Settings',
  },
  onboarding: {
    termsTitle: 'Terms of Use & Privacy Policy',
    termsSubtitle: 'Please review how VISTUNO works before continuing.',
    termsBody:
      'VISTUNO is strictly an independent, ad-free media player. We do not provide, host, or sell any TV channels, movies, series, or IPTV playlists.',
    termsBullet1: 'You are solely responsible for any M3U or Xtream Codes playlists you add.',
    termsBullet2: 'Your playlists, favorites, and watch history stay locally on your device.',
    termsBullet3: 'Start immediately without an account (limited mode) or create a free 5-day full trial account with 2FA.',
    acceptBtn: 'I agree to the Terms of Use & Privacy Policy',
    choiceTitle: 'How would you like to start?',
    choiceSubtitle: 'Create a free account (no credit card) for 5 full days of every feature, or continue as a guest.',
    guestBtn: 'Continue without Account (Guest)',
    guestHint: '1 playlist • 1 profile • Zero ads • No signup',
    signInTab: 'Sign In',
    signUpTab: 'Create Free Account (5 days)',
    emailLabel: 'Email',
    usernameLabel: 'Username (optional)',
    passwordLabel: 'Password (min. 8 characters)',
    submitSignIn: 'Sign In',
    submitSignUp: 'Create Free Account',
  },
  account: {
    tabLabel: 'Account & Security',
    guestBadge: 'Guest Mode (No Account)',
    trialBadge: '5-Day Full Trial',
    limitedBadge: 'Free Limited Mode',
    activeBadge: 'Active Account',
    signInCta: 'Sign In / Create Free Account',
    signOutCta: 'Sign Out',
    security2faTitle: 'Two-Factor Authentication (2FA)',
    deleteAccountLink: 'Request account & data deletion',
  },
};

function makeAppLocale(nav: AppStrings['nav'], overrides?: Partial<AppStrings['account']>): AppStrings {
  return {
    ...EN_STRINGS,
    nav,
    account: { ...EN_STRINGS.account, ...(overrides || {}) },
  };
}

export const APP_STRINGS: Record<AppLocale, AppStrings> = {
  'pt-BR': PT_STRINGS,
  en: EN_STRINGS,
  es: makeAppLocale(
    {
      search: 'Buscar',
      home: 'Inicio',
      live: 'TV en Vivo',
      movies: 'Películas',
      series: 'Series',
      mylist: 'Mi Lista',
      kids: 'Infantil',
      multiview: 'Multipantalla',
      settings: 'Ajustes',
    },
    { tabLabel: 'Cuenta y Seguridad', guestBadge: 'Modo Invitado', signInCta: 'Entrar / Crear Cuenta Gratis' }
  ),
  fr: makeAppLocale(
    {
      search: 'Recherche',
      home: 'Accueil',
      live: 'TV Direct',
      movies: 'Films',
      series: 'Séries',
      mylist: 'Ma Liste',
      kids: 'Enfants',
      multiview: 'Multi-Écran',
      settings: 'Paramètres',
    },
    { tabLabel: 'Compte & Sécurité', guestBadge: 'Mode Invité' }
  ),
  de: makeAppLocale(
    {
      search: 'Suche',
      home: 'Start',
      live: 'Live-TV',
      movies: 'Filme',
      series: 'Serien',
      mylist: 'Meine Liste',
      kids: 'Kinder',
      multiview: 'Multi-View',
      settings: 'Einstellungen',
    },
    { tabLabel: 'Konto & Sicherheit', guestBadge: 'Gastmodus' }
  ),
  it: makeAppLocale(
    {
      search: 'Cerca',
      home: 'Home',
      live: 'TV Live',
      movies: 'Film',
      series: 'Serie',
      mylist: 'La mia lista',
      kids: 'Bambini',
      multiview: 'Multi-Schermo',
      settings: 'Impostazioni',
    },
    { tabLabel: 'Account e Sicurezza', guestBadge: 'Modalità Ospite' }
  ),
  ar: makeAppLocale(
    {
      search: 'بحث',
      home: 'الرئيسية',
      live: 'بث مباشر',
      movies: 'أفلام',
      series: 'مسلسلات',
      mylist: 'قائمتي',
      kids: 'أطفال',
      multiview: 'شاشة متعددة',
      settings: 'الإعدادات',
    },
    { tabLabel: 'الحساب والأمان', guestBadge: 'وضع الضيف' }
  ),
  tr: makeAppLocale(
    {
      search: 'Ara',
      home: 'Ana Sayfa',
      live: 'Canlı TV',
      movies: 'Filmler',
      series: 'Diziler',
      mylist: 'Listem',
      kids: 'Çocuk',
      multiview: 'Çoklu Ekran',
      settings: 'Ayarlar',
    },
    { tabLabel: 'Hesap ve Güvenlik', guestBadge: 'Misafir Modu' }
  ),
  hi: makeAppLocale(
    {
      search: 'खोजें',
      home: 'होम',
      live: 'लाइव टीवी',
      movies: 'फ़िल्में',
      series: 'सीरीज़',
      mylist: 'मेरी सूची',
      kids: 'किड्स',
      multiview: 'मल्टी-व्यू',
      settings: 'सेटिंग्स',
    },
    { tabLabel: 'खाता और सुरक्षा', guestBadge: 'अतिथि मोड' }
  ),
  ru: makeAppLocale(
    {
      search: 'Поиск',
      home: 'Главная',
      live: 'ТВ Эфир',
      movies: 'Фильмы',
      series: 'Сериалы',
      mylist: 'Мой список',
      kids: 'Детям',
      multiview: 'Мультиэкран',
      settings: 'Настройки',
    },
    { tabLabel: 'Аккаунт и защита', guestBadge: 'Гостевой режим' }
  ),
};
