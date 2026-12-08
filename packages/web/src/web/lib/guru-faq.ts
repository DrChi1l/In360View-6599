export const FAQ = {
  en: [
    ["What services do you offer?", "We offer standalone inventories, check-in and check-out inventories and mid-term inspections in the United Kingdom and Spain. We are based in the UK."],
    ["How much does an inventory cost?", "Rates depend on property size and location. Please see our current price list."],
    ["How do I book?", "Use Make an enquiry to tell us your preferred date and time. We’ll check availability and confirm by email."],
    ["Can I track a booking?", "Use My bookings or the private link in your booking email. Guru cannot access your booking details."],
    ["What is a check-out?", "A check-out records the property's condition at the end of a tenancy, with reference to the check-in report where available."],
  ],
  es: [
    ["¿Qué servicios ofrecen?", "Realizamos inventarios sin entrega de llaves, inventarios de entrada y salida e inspecciones periódicas en el Reino Unido y España. Nuestra sede está en el Reino Unido."],
    ["¿Cuánto cuesta un inventario?", "Los precios dependen del tamaño y la ubicación del inmueble. Consulte nuestra lista de precios."],
    ["¿Cómo puedo reservar?", "Pulse Reservar una inspección para solicitar una fecha. El equipo confirmará la visita por correo electrónico."],
    ["¿Cómo consulto mi reserva?", "Use Mis reservas o el enlace privado de su correo de reserva. Guru no accede a los datos de su reserva."],
    ["¿Qué es un inventario de salida?", "Registra el estado del inmueble al final del alquiler, comparándolo con el inventario de entrada cuando esté disponible."],
  ],
};

type Language = keyof typeof FAQ;
const patterns: Record<Language, RegExp[]> = {
  en: [
    /\b(services?|offer|mid[ -]?term|inspections?)\b/,
    /\b(price|prices|pricing|cost|costs|rates?|fees?|charge|how much|quote)\b/,
    /\b(book|reserve|schedule|appointment|arrange|request a date)\b/,
    /\b(track|tracking|status|existing booking|my booking|booking reference|confirmation)\b/,
    /\b(check[ -]?out|end of (a |the |my )?tenancy|moving out)\b/,
  ],
  es: [
    /\b(servicios?|ofrecen|intermedia|inspecciones?)\b/,
    /\b(precio[s]?|cuanto|cuesta|tarifas?|coste|presupuesto)\b/,
    /\b(reservar|concertar|programar|cita|solicitar)\b/,
    /\b(estado|seguimiento|mi reserva|consultar|confirmacion)\b/,
    /\b(salida|fin del alquiler|final del alquiler)\b/,
  ],
};
export function findGuruFAQ(question: string, lang: Language): number[] {
  const q = question.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (!q || q.length > 500) return [];
  // Only return curated matches; never generate or guess an answer.
  const exact = FAQ[lang].findIndex(([title]) => title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() === q);
  if (exact >= 0) return [exact];
  const matches = patterns[lang].flatMap((pattern, i) => pattern.test(q) ? [i] : []);
  // Specific intents take precedence over generic inspection/service wording.
  return matches.length > 1 && matches.includes(0) ? matches.filter(i => i !== 0) : matches;
}
