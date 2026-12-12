import { PUBLIC_UK_ONLY } from "./public-market";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * Language preference for public and staff interfaces. Romanian copy is
 * introduced incrementally; untranslated bilingual screens fall back to English.
 *
 * Resolution order on first load: `?lang=es|en|ro` in the URL, a saved choice,
 * then the browser language. A choice made with the switcher is remembered.
 */
export type Lang = "en" | "es";
export type Language = Lang | "ro";
export const LANGS: Language[] = ["en", "ro", "es"];
const STORAGE_KEY = "in360view.lang";

export function isLang(value: unknown): value is Language {
  return value === "en" || value === "es" || value === "ro";
}

function readStored(): Language | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null;
  }
}

function store(lang: Language) {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Private mode — the choice simply isn't remembered.
  }
}

/** Runs once, before any redirect can drop the query string. */
function initialLang(): Language {
  if (PUBLIC_UK_ONLY) return "en";
  if (typeof window === "undefined") return "en";
  const url = new URL(window.location.href);
  const fromUrl = url.searchParams.get("lang");
  if (isLang(fromUrl)) {
    store(fromUrl);
    url.searchParams.delete("lang");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    return fromUrl;
  }
  if (window.location.pathname === "/es" || window.location.pathname.startsWith("/es/")) {
    store("es");
    return "es";
  }
  const stored = readStored();
  if (stored) return stored;
  const nav = (navigator.languages?.[0] ?? navigator.language ?? "").toLowerCase();
  return nav.startsWith("ro") ? "ro" : nav.startsWith("es") ? "es" : "en";
}

// Legacy bilingual consumers retain a safe English fallback until translated.
type LangContextValue = { lang: Lang; language: Language; setLang: (lang: Language) => void };
const LangContext = createContext<LangContextValue>({ lang: "en", language: "en", setLang: () => {} });

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLangState] = useState<Language>(initialLang);
  const lang: Lang = language === "es" ? "es" : "en";
  const setLang = useCallback((next: Language) => {
    if (PUBLIC_UK_ONLY) return;
    store(next);
    setLangState(next);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === "ro" ? "ro" : language === "es" ? "es" : "en-GB";
  }, [language]);

  const value = useMemo(() => ({ lang, language, setLang }), [lang, language, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

/** Pick the copy for the current language from an `{ en, es }` table. */
export function useCopy<T>(table: { en: T; es: T; ro?: T }): T {
  const { language } = useLang();
  return table[language] ?? table.en;
}

/** BCP-47 locale for dates and numbers. */
export function localeFor(lang: Language) {
  return lang === "ro" ? "ro-RO" : lang === "es" ? "es-ES" : "en-GB";
}

/** Sets the tab title for public pages in the current language. */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    const prev = document.title;
    document.title = title;
    return () => {
      document.title = prev;
    };
  }, [title]);
}
