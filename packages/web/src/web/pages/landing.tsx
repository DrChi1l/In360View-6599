import { SoftwareShowcase } from "../components/software-showcase";
import {InventoryFAQ} from "../components/inventory-faq";
import { MarketingHomeSections } from "../components/marketing-sections";
import { useLang } from "../lib/i18n";
import { usePublicSeo } from "../lib/public-seo";
import { ChristmasHeroDecor, ChristmasStreet, DecemberGift, isChristmasSeason } from "../components/christmas";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowRight,
  BadgeCheck,
  CameraIcon,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Home,
  Mail,
  MapPin,
  PenLine,
  Phone,
  ScrollText,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { Logo } from "../components/logo";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/field";
import { BookingDialog, useBookingDialog } from "../components/booking-dialog";
import { AuthDialog } from "../components/auth-dialog";
import { PublicHomeLink } from "../components/public-home-link";
import { PublicHeader } from "../components/public-header";
import { useCopy } from "../lib/i18n";

const SERVICE_ICONS = [ClipboardList, ScrollText, Home, ShieldCheck];
const REASON_ICONS = [Zap, CameraIcon, PenLine, BadgeCheck, Clock, FileText];

type Item = { title: string; body: string };

const COPY = {
  en: {
    docTitle: "In360View — Property inventories, inspections & reports",
    nav: { services: "What we do", why: "Why us", prices: "Price list", pricesPdf: "Price list PDF", book: "Book", mine: "My bookings", signIn: "Sign in" },
    badge: "Inventories · Inspections · Reports",
    heroA: "Property inventories.",
    heroB: "Every detail on record.",
    heroBody:
      "Professional check-ins, check-outs and mid-term inspections for UK rental properties. Clear, room-by-room reports with the photos to back them up.",
    heroCta: "Make an enquiry",
    servicesTitle: "What we do",
    servicesIntro: "A complete inventory and inspection service for the rental sector.",
    services: [
      {
        title: "Check-In & Check-Out Inventories",
        body: "A room-by-room record of condition, cleanliness and contents at the start and end of a tenancy.",
      },
      {
        title: "Mid-Term Inspections",
        body: "Routine property visits to record condition, flag maintenance, and keep tenancies on track.",
      },
      {
        title: "Photographic Records",
        body: "Dated photographs alongside observations, so readers can see what was recorded on the visit.",
      },
      {
        title: "Condition & safety observations",
        body: "Record visible condition and relevant safety observations. An inventory is not a substitute for statutory safety certification.",
      },
    ] as Item[],
    whyTitle: "Why choose In360View",
    whyIntro: "Clear observations, photographs and a report you can share with the people who need it.",
    reasons: [
      {
        title: "Fast turnaround",
        body: "Digital reporting helps us deliver reports promptly. Confirm turnaround when booking.",
      },
      {
        title: "Photo-backed evidence",
        body: "Structured observations and photographs support a clear record of property condition.",
      },
      {
        title: "Digital signatures",
        body: "Digital review and signatures support a clear record of the report and its approval.",
      },
      {
        title: "Professional approach",
        body: "Ask us about our professional approach and current insurance documentation.",
      },
      {
        title: "Easy online enquiries",
        body: "Tell us about the property and give us a preferred date and time. We’ll check availability and email you to confirm.",
      },
      {
        title: "Easier follow-up",
        body: "Room-by-room records give you a reference point for later inspections and check-outs.",
      },
    ] as Item[],
    workflowTitle: "Clear evidence when condition is in question.",
    workflowBody:
      "Clerks, agencies and landlords use In360View to organise inspections, evidence and digital review.",
    workflow: [
      "Check-In, Check-Out and Mid-Term inspections in one place",
      "Room-by-room condition and cleanliness, captured in taps",
      "Photographs organised against rooms and items",
      "Professional PDF reports with digital review and signatures",
    ],
    footerBody:
      "Clear inspection reports and photographic evidence for UK rental properties.",
    contact: "Get in touch",
    country: "United Kingdom",
    bookings: "Bookings",
    footerBook: "Make an enquiry",
    footerMine: "Check a booking",
    terms: "Booking terms",
    rights: "All rights reserved.",
  },
  es: {
    docTitle: "In360View — Inventarios, inspecciones e informes de inmuebles",
    nav: { services: "Servicios", why: "Por qué elegirnos", prices: "Precios", pricesPdf: "Precios en PDF", book: "Reservar", mine: "Mis reservas", signIn: "Iniciar sesión" },
    badge: "Inventarios · Inspecciones · Informes",
    heroA: "Inventarios e inspecciones de viviendas",
    heroB: "con total confianza",
    heroBody:
      "In360View está presente en el Reino Unido, España y Rumanía. Ofrecemos servicios profesionales de inventario e inspección de inmuebles en el oeste de Londres, Buckinghamshire, Berkshire, la zona de Valencia y el condado de Cluj. Envíe una consulta en línea o contacte con nosotros para concertar una visita.",
    heroCta: "Consultar disponibilidad",
    servicesTitle: "Nuestros servicios",
    servicesIntro: "Un servicio completo de inventarios e inspecciones para el sector del alquiler.",
    services: [
      {
        title: "Inventarios de entrada y salida",
        body: "Inventarios detallados, estancia por estancia, que protegen a propietarios e inquilinos al principio y al final de cada arrendamiento.",
      },
      {
        title: "Inspecciones periódicas durante el alquiler",
        body: "Visitamos la vivienda durante el alquiler para comprobar su estado y detectar posibles necesidades de mantenimiento.",
      },
      {
        title: "Registros fotográficos",
        body: "Documentación fotográfica de las estancias y sus elementos, con fecha y hora, asociada al inmueble.",
      },
      {
        title: "Observaciones de estado y seguridad",
        body: "Registramos el estado visible del inmueble y las observaciones de seguridad pertinentes. El inventario no sustituye los certificados exigidos por la normativa aplicable.",
      },
    ] as Item[],
    whyTitle: "Por qué confiar en In360View",
    whyIntro: "Agilidad, precisión y documentación clara para cada alquiler.",
    reasons: [
      {
        title: "Entrega rápida",
        body: "Los informes digitales facilitan una entrega rápida. Confirme el plazo al reservar.",
      },
      {
        title: "Pruebas con fotografías",
        body: "Observaciones estructuradas y fotografías documentan el estado del inmueble.",
      },
      {
        title: "Firmas digitales",
        body: "La revisión y firma digital ayudan a mantener un registro claro del informe y su aprobación.",
      },
      {
        title: "Enfoque profesional",
        body: "Consulte con nuestro equipo la documentación de seguros y las condiciones del servicio.",
      },
      {
        title: "Reserva fácil por internet",
        body: "Indique los datos del inmueble y la fecha y hora que prefiere. Revisaremos la disponibilidad y le confirmaremos la visita por correo electrónico.",
      },
      {
        title: "Informes preparados para IA",
        body: "Los datos estructurados de cada informe facilitan las comparaciones, las reinspecciones y la automatización futura.",
      },
    ] as Item[],
    workflowTitle: "Un registro claro del estado de cada vivienda.",
    workflowBody:
      "Inspectores, agencias inmobiliarias y propietarios pueden gestionar las visitas, las fotografías y la revisión de informes desde In360View.",
    workflow: [
      "Inventarios de entrada, de salida e inspecciones periódicas en una misma plataforma",
      "Registro del estado y la limpieza de cada estancia de forma sencilla",
      "Fotografías organizadas por estancia y elemento",
      "Informes PDF profesionales con revisión y firma digital",
    ],
    footerBody:
      "Servicios profesionales de inventario e inspección de inmuebles en el Reino Unido, España y Rumanía.",
    contact: "Contacto",
    country: "Reino Unido · España · Rumanía (Cluj)",
    bookings: "Reservas",
    footerBook: "Consultar disponibilidad",
    footerMine: "Consultar una reserva",
    terms: "Condiciones de reserva",
    rights: "Todos los derechos reservados.",
  },
  ro: {
  "docTitle": "In360View — Inventariere, inspecții și rapoarte privind starea imobilelor",
  "nav": {
    "services": "Servicii",
    "why": "De ce noi",
    "prices": "Tarife",
    "pricesPdf": "Tarife PDF",
    "book": "Programează",
    "mine": "Programările mele",
    "signIn": "Autentificare"
  },
  "badge": "Inventariere · Inspecții · Rapoarte",
  "heroA": "Inventarierea și verificarea locuințelor",
  "heroB": "cu profesionalism și atenție la detalii",
  "heroBody": "In360View își desfășoară activitatea în Regatul Unit, Spania și România. Oferim servicii profesionale de inventariere și verificare a stării locuințelor în vestul Londrei, Buckinghamshire, Berkshire, zona Valencia și județul Cluj. Trimite o solicitare online sau contactează-ne pentru detalii.",
  "heroCta": "Trimite o solicitare",
  "servicesTitle": "Serviciile noastre",
  "servicesIntro": "Servicii complete de inventariere și inspecție pentru proprietăți închiriate.",
  "services": [
    {
      "title": "Inventariere la predare-primire și la restituirea locuinței",
      "body": "Întocmim rapoarte detaliate privind starea locuinței, inventarul bunurilor și dotările, utile la predarea-primirea imobilului și la finalul închirierii."
    },
    {
      "title": "Inspecții periodice",
      "body": "Vizite periodice pentru verificarea stării locuinței și identificarea eventualelor probleme de întreținere."
    },
    {
      "title": "Documentare fotografică",
      "body": "Fotografii datate, organizate pe încăperi și bunuri, păstrate împreună cu raportul proprietății."
    },
    {
      "title": "Observații privind starea și siguranța",
      "body": "Consemnăm starea vizibilă a imobilului și eventualele probleme de siguranță. Raportul nu înlocuiește verificările și certificatele obligatorii."
    }
  ],
  "whyTitle": "De ce să alegi In360View",
  "whyIntro": "Rapoarte clare, întocmite cu atenție și livrate prompt.",
  "reasons": [
    {
      "title": "Livrare rapidă",
      "body": "Rapoartele digitale facilitează livrarea promptă. Termenul de livrare se confirmă la programare."
    },
    {
      "title": "Dovezi fotografice",
      "body": "Observațiile și fotografiile documentează starea proprietății."
    },
    {
      "title": "Semnături digitale",
      "body": "Revizuirea și semnarea digitală păstrează o evidență clară a aprobării raportului."
    },
    {
      "title": "Abordare profesională",
      "body": "Solicită informații despre serviciile și documentele noastre de asigurare."
    },
    {
      "title": "Solicitări online",
      "body": "Spune-ne data și ora preferate. Verificăm disponibilitatea și îți confirmăm vizita prin e-mail."
    },
    {
      "title": "Rapoarte digitale inteligente",
      "body": "Rapoartele structurate permit compararea stării locuinței în timp și simplifică verificările ulterioare."
    }
  ],
  "workflowTitle": "Dovezi clare privind starea locuinței.",
  "workflowBody": "Inspectorii imobiliari, agențiile și proprietarii pot gestiona programările, fotografiile și verificarea rapoartelor din aceeași platformă.",
  "workflow": [
    "Rapoarte de predare-primire, de restituire și de inspecție periodică, într-o singură platformă",
    "Înregistrarea stării și curățeniei fiecărei camere",
    "Fotografii organizate pe camere și obiecte",
    "Rapoarte PDF profesionale, cu posibilitatea de verificare și semnare digitală"
  ],
  "footerBody": "Servicii profesionale de inventariere și verificare a stării imobilelor în Regatul Unit, Spania și România.",
  "contact": "Contact",
  "country": "Regatul Unit · Spania · România (județul Cluj)",
  "bookings": "Rezervări",
  "footerBook": "Trimite o solicitare",
  "footerMine": "Verifică o programare",
  "terms": "Condiții de programare",
  "rights": "Toate drepturile rezervate."
}
};

export default function Landing() {
  const booking = useBookingDialog();
  const c = useCopy(COPY);
  const { lang, language } = useLang();
  usePublicSeo(language==="ro"?"Inventariere și verificarea stării imobilelor":lang==="es"?"Inventarios e inspecciones en el Reino Unido, España y Rumanía":"UK Property Inventories & Inspections",c.heroBody,"/");
  const [location, setLocation] = useLocation();
  const isPublicLanding = location === "/" || location === "/welcome";
  const showSoftware = language === "en" && isPublicLanding;
  const authPath = location === "/sign-in" || location === "/workspace-sign-up";
  const [authOpen, setAuthOpen] = useState(authPath);
  const [authMode, setAuthMode] = useState<"signin" | "signup">(location === "/workspace-sign-up" ? "signup" : "signin");

  function openAuth(mode: "signin" | "signup" = "signin") {
    setAuthMode(mode);
    setAuthOpen(true);
  }
  useEffect(() => {
    const hash = window.location.hash;
    if (hash === "#top") {
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (!["#services", "#faq", "#coming-next", "#software"].includes(hash)) return;
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [location]);

  useEffect(() => {
    if (location === "/sign-in" || location === "/workspace-sign-up") {
      setAuthMode(location === "/workspace-sign-up" ? "signup" : "signin");
      setAuthOpen(true);
    }
  }, [location]);

  function closeAuth() {
    setAuthOpen(false);
    if (authPath) {
      setLocation("/", { replace: true });
    }
  }

  return (
    <div className="min-h-screen bg-white">
      <BookingDialog open={booking.open} onClose={booking.hide} decemberOffer={booking.decemberOffer} />
      <AuthDialog open={authOpen} onClose={closeAuth} initialMode={authMode} />
      <a href="#home-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-brand-900 focus:outline-2 focus:outline-brand-800">{language === "ro" ? "Mergi la conținut" : lang === "es" ? "Saltar al contenido" : "Skip to main content"}</a>
      <PublicHeader onBook={booking.show} onSignIn={()=>openAuth()}/>

      <main id="home-main" tabIndex={-1} className="scroll-mt-24">
      <section id="top" className={`relative isolate overflow-hidden bg-brand-900 ${isChristmasSeason()?"christmas-night":""}`}>
        <img
          src="/images/hero-street.jpg"
          fetchPriority="high"
          alt=""
          aria-hidden
          className="absolute inset-0 size-full object-cover opacity-90 christmas-night-photo"
        />
        {isChristmasSeason()&&<ChristmasStreet/>}
        <div
          aria-hidden
          className="christmas-night-shade absolute inset-0 bg-[linear-gradient(180deg,rgba(11,3,51,0.55)_0%,rgba(18,6,92,0.5)_55%,rgba(11,3,51,0.78)_100%)]"
        />
        <ChristmasHeroDecor spanish={lang==="es"}/>

        <div className="relative z-[2] mx-auto max-w-3xl px-5 py-20 text-center sm:py-28">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-[13px] font-medium text-white/90">
            <span className="size-1.5 rounded-full bg-gold-400" />
            {c.badge}
          </span>
          <h1
            className="mt-6 text-[40px] font-extrabold leading-[1.08] text-white sm:text-[58px]"
          >
            {c.heroA}
            <span
              className="mt-1 block text-gold-400"
              style={{
                WebkitTextStroke: "1px rgba(250,249,255,0.95)",
                paintOrder: "stroke fill",
                textShadow: "0 1px 2px rgba(250,249,255,0.5)",
              }}
            >
              {c.heroB}
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-[16px] leading-relaxed text-white/80 sm:text-[17px]">
            {c.heroBody}
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Button
              type="button"
              className="h-12 rounded-[10px] bg-white px-6 text-[15px] font-bold text-gold-500 shadow-lg hover:bg-brand-50"
              onClick={booking.show}
            >
              {c.heroCta}
              <ArrowRight className="size-4" />
            </Button>
            <Link href="/sample-reports" className="inline-flex h-12 items-center rounded-[10px] border border-white/50 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20">{language==="ro"?"Vezi exemple de rapoarte":lang==="es"?"Ver ejemplos":"View sample reports"}</Link>
          </div>
          {showSoftware && <a href="#software" className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-sm font-semibold text-white underline decoration-white/60 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">Explore the software<ArrowRight className="size-4" aria-hidden="true" /></a>}
          <DecemberGift spanish={lang==="es"} onBook={booking.showDecemberOffer}/>
        </div>
      </section>

      <section id="services" className="scroll-mt-24 border-b border-ink-100 bg-white px-5 py-20">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-center text-[32px] font-bold text-ink-900 sm:text-[38px]">{c.servicesTitle}</h2>
          <p className="mt-2.5 text-center text-[15px] text-ink-500">{c.servicesIntro}</p>
          <div className="mt-11 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {c.services.map((s, i) => {
              const Icon = SERVICE_ICONS[i];
              return (
              <Card key={s.title} className="h-full p-5">
                <span className="grid size-11 place-items-center rounded-[12px] bg-brand-100 text-brand-800">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 text-[16px] font-semibold leading-snug text-ink-900">{s.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-500">{s.body}</p>
              </Card>
              );
            })}
          </div>
        </div>
      </section>

      {showSoftware && <SoftwareShowcase />}

      {showSoftware && (
        <section id="coming-next" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-7 sm:pt-10" aria-labelledby="coming-next-title">
          <div className="rounded-2xl border border-brand-100 bg-brand-50 p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-800">Coming Next at In360View</p>
            <h2 id="coming-next-title" className="mt-2 text-2xl font-bold tracking-tight text-brand-900 sm:text-3xl">Less admin between the visit and the report.</h2>
            <details className="mt-4 border-t border-brand-100 pt-2">
              <summary className="min-h-11 cursor-pointer rounded py-3 text-sm font-semibold text-brand-900 focus-visible:outline-2 focus-visible:outline-brand-800">See what’s coming next</summary>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-700 sm:text-base">We’re starting with check-ins, check-outs and mid-term inspections. Here’s what we’re working on next.</p>
            <ul className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                ["Better offline inspections", "More of the visit on your phone, even when the signal drops."],
                ["Smarter photo organisation", "Help sorting room photos, with the clerk in control."],
                ["Simpler tenancy admin", "An easier way to organise and share the paperwork around a tenancy."],
              ].map(([title, description])=>(
                <li key={title} className="rounded-xl border border-brand-100 bg-white p-4">
                  <h3 className="font-semibold text-brand-900">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-700">{description}</p>
                </li>
              ))}
            </ul>
            </details>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link href="/founding-50" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-900">
                Join the Founding 50 waitlist <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link href="/tenancy-onboarding" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-100">
                Try the tenancy demo <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <p className="w-full text-xs leading-relaxed text-ink-700">Planned upgrades. Availability and timings will be confirmed. No payment to join.</p>
            </div>
          </div>
        </section>
      )}

      <MarketingHomeSections />
      <section id="why" className="border-b border-ink-100 bg-canvas px-5 py-20">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-center text-[32px] font-bold text-ink-900 sm:text-[38px]">
            {c.whyTitle}
          </h2>
          <p className="mt-2.5 text-center text-[15px] text-ink-500">{c.whyIntro}</p>
          <div className="mt-11 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {c.reasons.map((r, i) => {
              const Icon = REASON_ICONS[i];
              return (
              <Card key={r.title} className="flex h-full gap-3.5 p-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-gold-100 text-gold-600">
                  <Icon className="size-5" />
                </span>
                <div>
                  <h3 className="text-[16px] font-semibold text-ink-900">{r.title}</h3>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-ink-500">{r.body}</p>
                </div>
              </Card>
              );
            })}
          </div>
        </div>
      </section>

      <section id="workflow" className="scroll-mt-20 bg-canvas px-5 py-20">
        <div className="mx-auto max-w-3xl">
          <div>
            <h2 className="text-[32px] font-bold leading-[1.15] text-ink-900 sm:text-[36px]">
              {c.workflowTitle}
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-500">{c.workflowBody}</p>
            <ul className="mt-7 grid gap-3.5">
              {c.workflow.map((line) => (
                <li key={line} className="flex gap-3 text-[14px] text-ink-700">
                  <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-brand-500" />
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <InventoryFAQ/>
      </main>
      <footer className="bg-brand-900 px-5 py-14 text-white">
        <div className="mx-auto grid max-w-6xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
          <div>
            <PublicHomeLink className="inline-flex rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"><Logo size={24} tone="light" withTagline /></PublicHomeLink>
            <p className="mt-4 max-w-sm text-[14px] leading-relaxed text-white/65">
              {c.footerBody}
            </p>
          </div>
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/50">{c.contact}</h3>
            <ul className="mt-4 grid gap-2.5 text-[14px] text-white/80">
              <li className="flex items-center gap-2.5">
                <Mail className="size-4 text-white/50" />
                <a className="hover:text-white" href="mailto:in360view@outlook.com">
                  in360view@outlook.com
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="size-4 text-white/50" />
                <a className="hover:text-white" href="tel:+447990060618">
                  07990 060618
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <MapPin className="size-4 text-white/50" />
                {c.country}
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/50">{c.bookings}</h3>
            <ul className="mt-4 grid gap-2.5 text-[14px] text-white/80">
              <li>
                <button type="button" className="hover:text-white" onClick={booking.show}>
                  {c.footerBook}
                </button>
              </li>
              <li>
                <Link href="/my-bookings" className="hover:text-white">
                  {c.footerMine}
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-white">
                  {c.terms}
                </Link>
              </li>
              <li><Link href="/privacy" className="hover:text-white">{language==="ro"?"Informare privind confidențialitatea":lang==="es"?"Aviso de privacidad":"Privacy notice"}</Link></li>
              <li>
                <button type="button" className="hover:text-white" onClick={() => openAuth()}>
                  {c.nav.signIn}
                </button>
              </li>
            </ul>
          </div>
          <nav aria-label="Software and privacy">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/70">Software</h3>
            <ul className="mt-4 grid gap-2.5 text-[14px] text-white/85">
              <li><Link href="/getting-started" className="hover:underline">Getting started</Link></li>
              <li><Link href="/sign-up" className="hover:underline">Sign up or join Founding 50</Link></li>
              <li><Link href="/help" className="hover:underline">Help &amp; support</Link></li>
              <li><Link href="/faq" className="hover:underline">Software FAQ</Link></li>
              <li><Link href="/branded-reports" className="hover:underline">Branded reports</Link></li>
              <li><Link href="/software-terms" className="hover:underline">Software &amp; beta information</Link></li>
              <li><Link href="/cookies" className="hover:underline">Cookies &amp; browser storage</Link></li>
            </ul>
          </nav>
        </div>
        <div className="mx-auto mt-8 flex max-w-6xl flex-wrap gap-5 text-sm text-white/80"><Link href="/about">{language==="ro"?"Despre noi":lang==="es"?"Nosotros":"About us"}</Link><Link href="/contact">{language==="ro"?"Contact":lang==="es"?"Contacto":"Contact"}</Link><Link href="/inventory-clerks">{language==="ro"?"Inspectori imobiliari":lang==="es"?"Inspectores":"Inventory clerks"}</Link><Link href="/areas">{language==="ro"?"Zone deservite":lang==="es"?"Cobertura":"Coverage"}</Link><a href="#faq">{language==="ro"?"Întrebări frecvente":lang==="es"?"Preguntas frecuentes":"FAQs"}</a></div>
        <p className="mx-auto mt-12 max-w-6xl border-t border-white/10 pt-6 text-[13px] text-white/45">
          © {new Date().getFullYear()} In360View. {c.rights}
        </p>
      </footer>
    </div>
  );
}
