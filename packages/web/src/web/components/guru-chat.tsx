import { useState } from "react";
import { Link } from "wouter";
import { MessageCircle, X } from "lucide-react";
import { useLang } from "../lib/i18n";

const FAQ = {
  en: [
    ["What services do you offer?", "We offer check-in and check-out inventories and mid-term inspections."],
    ["How much does an inventory cost?", "Rates depend on property size and location. Please see our current price list."],
    ["How do I book?", "Use Book an inspection to request a date. The team confirms the visit by email."],
    ["Can I track a booking?", "Use My bookings or the private link in your booking email. Guru cannot access your booking details."],
    ["What is a check-out?", "A check-out records the property's condition at the end of a tenancy, with reference to the check-in report where available."],
  ],
  es: [
    ["¿Qué servicios ofrecen?", "Ofrecemos inventarios de entrada y salida e inspecciones intermedias."],
    ["¿Cuánto cuesta un inventario?", "Los precios dependen del tamaño y la ubicación del inmueble. Consulte nuestra lista de precios."],
    ["¿Cómo puedo reservar?", "Pulse Reservar una inspección para solicitar una fecha. El equipo confirmará la visita por correo electrónico."],
    ["¿Cómo consulto mi reserva?", "Use Mis reservas o el enlace privado de su correo de reserva. Guru no accede a los datos de su reserva."],
    ["¿Qué es un inventario de salida?", "Registra el estado del inmueble al final del alquiler, comparándolo con el inventario de entrada cuando esté disponible."],
  ],
};
const COPY = {
  en: { open: "Ask Guru", close: "Close Guru", title: "Guru · Beta", intro: "Hello! Choose a question to get help with In360View.", hint: "Guided help · No personal data needed", prices: "Price list", book: "Book an inspection", bookings: "My bookings" },
  es: { open: "Preguntar a Guru", close: "Cerrar Guru", title: "Guru · Beta", intro: "¡Hola! Seleccione una pregunta sobre In360View.", hint: "Ayuda guiada · No necesita datos personales", prices: "Precios", book: "Reservar una inspección", bookings: "Mis reservas" },
};
export function GuruChat({ onBook }: { onBook: () => void }) {
  const { lang } = useLang();
  const c = COPY[lang];
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <div className="fixed bottom-4 right-4 z-30 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2">
      {open && <section aria-label={c.title} className="w-80 max-w-full overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-xl">
        <div className="flex items-center justify-between bg-brand-900 p-3 text-white">
          <h2 className="font-semibold">{c.title}</h2>
          <button type="button" aria-label={c.close} onClick={() => setOpen(false)}><X className="size-5" /></button>
        </div>
        <div className="max-h-[55dvh] space-y-2 overflow-y-auto p-3 text-sm text-ink-900">
          <p className="rounded-lg bg-brand-50 p-3">{c.intro}</p>
          {FAQ[lang].map(([question], i) => <button key={i} type="button" onClick={() => setSelected(i)}
            className="block w-full rounded-lg border border-ink-200 p-2 text-left hover:bg-brand-50">{question}</button>)}
          <div aria-live="polite">{selected !== null && <p className="rounded-lg bg-brand-50 p-3">{FAQ[lang][selected]?.[1]}</p>}</div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-brand-800">
            <Link href="/prices" className="underline" onClick={() => setOpen(false)}>{c.prices}</Link>
            <button type="button" className="underline" onClick={() => { setOpen(false); onBook(); }}>{c.book}</button>
            <Link href="/my-bookings" className="underline" onClick={() => setOpen(false)}>{c.bookings}</Link>
          </div>
          <p className="text-[11px] text-ink-500">{c.hint}</p>
        </div>
      </section>}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-2 rounded-full bg-brand-900 px-4 py-3 text-sm font-semibold text-white shadow-lg">
        <MessageCircle className="size-5" /> {open ? c.close : c.open}
      </button>
    </div>
  );
}
