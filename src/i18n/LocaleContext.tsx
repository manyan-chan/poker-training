import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Locale = 'zh-Hant' | 'en';

export const DEFAULT_LOCALE: Locale = 'zh-Hant';
export const LOCALE_STORAGE_KEY = 'nlhe_trainer_locale_v1';

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in private browsing or SSR/Node
  }
  return null;
}

export function loadLocale(): Locale {
  const storage = getSafeStorage();
  if (!storage) return DEFAULT_LOCALE;
  try {
    const raw = storage.getItem(LOCALE_STORAGE_KEY);
    if (raw === 'en' || raw === 'zh-Hant') return raw;
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_LOCALE;
}

export function saveLocale(locale: Locale): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore quota errors
  }
}

export interface LocaleContextValue {
  locale: Locale;
  isZh: boolean;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: DEFAULT_LOCALE,
  isZh: true,
  setLocale: () => {},
  toggleLocale: () => {},
});

export const LocaleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(() => loadLocale());

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    saveLocale(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === 'zh-Hant' ? 'en' : 'zh-Hant';
      saveLocale(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.title =
        locale === 'zh-Hant'
          ? '德撲優勢 Hold\'em Edge — 無限注德州撲克 AI 策略訓練器'
          : 'Hold\'em Edge — NLHE AI Strategy Trainer';
    }
  }, [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      isZh: locale === 'zh-Hant',
      setLocale,
      toggleLocale,
    }),
    [locale, setLocale, toggleLocale]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
};

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
