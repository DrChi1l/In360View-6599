import { ChevronDown } from "lucide-react";
import { LANGS, useLang, isLang, type Language } from "../lib/i18n";
import { cn } from "@/lib/utils";
const LABEL: Record<Language, { short: string; name: string; flag: string }> = {
  en: { short: "EN", name: "English", flag: "🇬🇧" },
  ro: { short: "RO", name: "Română", flag: "🇷🇴" },
  es: { short: "ES", name: "Español", flag: "🇪🇸" },
};
export function LanguageSwitch({ tone = "dark", className }: { tone?: "dark" | "light"; className?: string }) {
  const { language, setLang } = useLang();
  return <div className={cn("relative inline-flex shrink-0 items-center rounded-full border", tone === "dark" ? "border-ink-200 bg-white text-ink-700" : "border-white/20 bg-white/5 text-white", className)}>
    <span aria-hidden className="pointer-events-none absolute left-3 text-sm">{LABEL[language].flag} {LABEL[language].short}</span>
    <ChevronDown aria-hidden className="pointer-events-none absolute right-2 size-3.5"/>
    <select value={language} onChange={e => { if (isLang(e.target.value)) setLang(e.target.value); }} aria-label={language === "ro" ? "Limbă" : language === "es" ? "Idioma" : "Language"} className="relative z-10 h-9 w-24 cursor-pointer appearance-none rounded-full bg-transparent text-transparent focus-visible:outline-2 focus-visible:outline-brand-800">
      {LANGS.map(l => <option className="bg-white text-ink-900" key={l} value={l} lang={l}>{LABEL[l].flag} {LABEL[l].short} — {LABEL[l].name}</option>)}
    </select>
  </div>;
}
