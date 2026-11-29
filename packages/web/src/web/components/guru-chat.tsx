import { useState } from "react";
import { Link } from "wouter";
import { MessageCircle, X } from "lucide-react";
import { useLang } from "../lib/i18n";

import { FAQ, findGuruFAQ } from "../lib/guru-faq";

const COPY = {
  en: { open: "Ask Guru", close: "Close Guru", title: "Guru · Beta", intro: "Hello! Ask about In360View or choose a common question.", hint: "Guided help · Questions stay in this browser. Do not enter personal details.", placeholder: "Ask about our services…", ask: "Ask", unknown: "I could not match that to our approved answers. Please use the links below or contact our team.", label: "Your question", prices: "Price list", book: "Book an inspection", bookings: "My bookings" },
  es: { open: "Preguntar a Guru", close: "Cerrar Guru", title: "Guru · Beta", intro: "¡Hola! Pregunte sobre In360View o seleccione una pregunta frecuente.", hint: "Ayuda guiada · Las preguntas permanecen en este navegador. No introduzca datos personales.", placeholder: "Pregunte sobre nuestros servicios…", ask: "Preguntar", unknown: "No encontré una respuesta aprobada. Utilice los enlaces o contacte con nuestro equipo.", label: "Su pregunta", prices: "Precios", book: "Reservar una inspección", bookings: "Mis reservas" },
};
export function GuruChat({ onBook }: { onBook: () => void }) {
  const { lang } = useLang();
  const c = COPY[lang];
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number[] | null>(null);
  const [question, setQuestion] = useState("");
  const close = () => { setOpen(false); setQuestion(""); setSelected(null); };
  return (
    <div className="fixed bottom-4 right-4 z-30 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2">
      {open && <section aria-label={c.title} className="w-80 max-w-full overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-xl">
        <div className="flex items-center justify-between bg-brand-900 p-3 text-white">
          <h2 className="font-semibold">{c.title}</h2>
          <button type="button" aria-label={c.close} onClick={close}><X className="size-5" /></button>
        </div>
        <div className="max-h-[55dvh] space-y-2 overflow-y-auto p-3 text-sm text-ink-900">
          <p className="rounded-lg bg-brand-50 p-3">{c.intro}</p>
          {FAQ[lang].map(([question], i) => <button key={i} type="button" onClick={() => setSelected([i])}
            className="block w-full rounded-lg border border-ink-200 p-2 text-left hover:bg-brand-50">{question}</button>)}
          <form className="flex gap-2" onSubmit={event => { event.preventDefault(); if (!question.trim()) return; setSelected(findGuruFAQ(question, lang)); setQuestion(""); }}>
            <input aria-label={c.label} placeholder={c.placeholder} value={question} maxLength={500} onChange={event => setQuestion(event.target.value)} className="min-w-0 flex-1 rounded-lg border border-ink-200 p-2 text-sm" />
            <button type="submit" disabled={!question.trim()} className="rounded-lg bg-brand-900 px-3 text-xs font-semibold text-white disabled:opacity-50">{c.ask}</button>
          </form>
          <div aria-live="polite" className="space-y-2">{selected !== null && (selected.length ? selected.map(i => <p key={i} className="rounded-lg bg-brand-50 p-3">{FAQ[lang][i]?.[1]}</p>) : <p className="rounded-lg bg-brand-50 p-3">{c.unknown}</p>)}</div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-brand-800">
            <Link href="/prices" className="underline" onClick={close}>{c.prices}</Link>
            <button type="button" className="underline" onClick={() => { close(); onBook(); }}>{c.book}</button>
            <Link href="/my-bookings" className="underline" onClick={close}>{c.bookings}</Link>
          </div>
          <p className="text-[11px] text-ink-500">{c.hint}</p>
        </div>
      </section>}
      <button type="button" aria-expanded={open} onClick={() => open ? close() : setOpen(true)}
        className="inline-flex items-center gap-2 rounded-full bg-brand-900 px-4 py-3 text-sm font-semibold text-white shadow-lg">
        <MessageCircle className="size-5" /> {open ? c.close : c.open}
      </button>
    </div>
  );
}
