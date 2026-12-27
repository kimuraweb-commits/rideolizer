import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { i18nService } from '../services/i18nService';
import { UserSession } from '../types/user';
import huFallback from '../locales/hu.json';
import enFallback from '../locales/en.json';

type Locale = 'hu' | 'en';

const BUNDLED: Record<Locale, Record<string, string>> = {
  hu: huFallback as Record<string, string>,
  en: enFallback as Record<string, string>,
};

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
  translations: Record<string, string>;
  loading: boolean;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode; session: UserSession | null; onLocaleChange?: () => void }> = ({ children, session, onLocaleChange }) => {
  const effectiveLocale = (session?.user?.locale === 'en' ? 'en' : i18nService.getStoredLocale() === 'en' ? 'en' : 'hu') as Locale;
  const [locale, setLocaleState] = useState<Locale>(effectiveLocale);
  const [translations, setTranslations] = useState<Record<string, string>>(() => BUNDLED[effectiveLocale] ?? BUNDLED.hu);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (loc: Locale) => {
    setLoading(true);
    try {
      const map = await i18nService.getTranslations(loc);
      const bundled = BUNDLED[loc] ?? BUNDLED.hu;
      if (Object.keys(map).length > 0) {
        setTranslations({ ...bundled, ...map });
      } else {
        setTranslations(bundled);
      }
    } catch {
      setTranslations(BUNDLED[loc] ?? BUNDLED.hu);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const loc = (session?.user?.locale === 'en' ? 'en' : i18nService.getStoredLocale() === 'en' ? 'en' : 'hu') as Locale;
    setLocaleState(loc);
    load(loc);
  }, [session?.user?.locale, load]);

  const setLocale = useCallback(
    async (loc: Locale) => {
      setLocaleState(loc);
      i18nService.setStoredLocale(loc);
      await i18nService.updateUserLocale(loc);
      await load(loc);
      onLocaleChange?.();
    },
    [load, onLocaleChange]
  );

  const t = useCallback(
    (key: string): string => {
      return translations[key] ?? key;
    },
    [translations]
  );

  const value: I18nContextValue = { locale, setLocale, t, translations, loading };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useTranslation = (): I18nContextValue => {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useTranslation must be used within I18nProvider');
  return ctx;
};
