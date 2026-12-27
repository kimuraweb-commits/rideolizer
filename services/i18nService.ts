const LOCALE_KEY = 'velonizer_locale';
const TRANSLATIONS_CACHE_KEY = 'velonizer_translations_';

const getApiBaseUrl = (): string => {
  try {
    const viteEnv = (import.meta as any)?.env;
    const fromEnv = viteEnv?.VITE_API_BASE_URL as string | undefined;
    if (fromEnv && typeof fromEnv === 'string') {
      return fromEnv.replace(/\/api\/?$/, '').replace(/\/$/, '');
    }
  } catch {}
  if (typeof window !== 'undefined') return '';
  return (process.env.VITE_API_BASE_URL || process.env.API_BASE_URL || 'http://localhost:3001').replace(/\/$/, '');
};

export const i18nService = {
  getStoredLocale: (): string => {
    if (typeof window === 'undefined') return 'hu';
    return localStorage.getItem(LOCALE_KEY) || 'hu';
  },

  setStoredLocale: (locale: string): void => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(LOCALE_KEY, locale);
  },

  getTranslations: async (locale: string): Promise<Record<string, string>> => {
    const cached = typeof window !== 'undefined' ? localStorage.getItem(TRANSLATIONS_CACHE_KEY + locale) : null;
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {}
    }
    const base = getApiBaseUrl();
    const res = await fetch(`${base}/api/translations?locale=${encodeURIComponent(locale)}`);
    if (!res.ok) return {};
    const data = await res.json();
    if (typeof window !== 'undefined') {
      localStorage.setItem(TRANSLATIONS_CACHE_KEY + locale, JSON.stringify(data));
    }
    return data;
  },

  updateUserLocale: async (locale: string): Promise<void> => {
    const base = getApiBaseUrl();
    // authToken is stored by authService
    const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
    if (!token) {
      i18nService.setStoredLocale(locale);
      return;
    }
    const res = await fetch(`${base}/api/me`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ locale }),
    });
    if (res.ok) {
      i18nService.setStoredLocale(locale);
    }
  },
};
