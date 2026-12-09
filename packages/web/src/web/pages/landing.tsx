import { TENANCY_PREMIUM_PRICE, TENANCY_SIGNING_PRICE, TENANCY_STANDARD_PRICE } from "../lib/tenancy-signing-price";
import {InventoryFAQ} from "../components/inventory-faq";
import { MarketingHomeSections } from "../components/marketing-sections";
import { useLang } from "../lib/i18n";
import { usePublicSeo } from "../lib/public-seo";
import { ChristmasHeroDecor, ChristmasStreet, DecemberGift, isChristmasSeason } from "../components/christmas";
import { GuruChat } from "../components/guru-chat";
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
    heroA: "Professional property inventories",
    heroB: "you can rely on",
    heroBody:
      "In360View is based in the United Kingdom, Spain and Romania, providing professional property inventories and inspections in West London, Buckinghamshire, Berkshire, the Valencia area and Cluj County. Enquire online or contact us to arrange a local visit.",
    heroCta: "Make an enquiry",
    servicesTitle: "What we do",
    servicesIntro: "A complete inventory and inspection service for the rental sector.",
    services: [
      {
        title: "Check-In & Check-Out Inventories",
        body: "Detailed, room-by-room inventories that protect landlords and tenants at the start and end of every tenancy.",
      },
      {
        title: "Mid-Term Inspections",
        body: "Routine property visits to record condition, flag maintenance, and keep tenancies on track.",
      },
      {
        title: "Photographic Records",
        body: "Time-stamped photo evidence of every room and item, stored against the property for the whole tenancy.",
      },
      {
        title: "Condition & safety observations",
        body: "Record visible condition and relevant safety observations. An inventory is not a substitute for statutory safety certification.",
      },
    ] as Item[],
    whyTitle: "Why choose our inventory company",
    whyIntro: "Built for speed, accuracy and total protection.",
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
        title: "AI-ready reports",
        body: "Structured data behind every report makes comparisons, re-inspections and future automation effortless.",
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
      "Professional property inventory and inspection services based in the UK, Spain and Romania.",
    contact: "Get in touch",
    country: "United Kingdom · Spain · Romania (Cluj County)",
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
  usePublicSeo(language==="ro"?"Inventariere și verificarea stării imobilelor":lang==="es"?"Inventarios e inspecciones en el Reino Unido, España y Rumanía":"Property inventories and inspections in the UK, Spain and Romania",c.heroBody,"/");
  const [location, setLocation] = useLocation();
  const [authOpen, setAuthOpen] = useState(location === "/sign-in");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");

  function openAuth(mode: "signin" | "signup" = "signin") {
    setAuthMode(mode);
    setAuthOpen(true);
  }
  useEffect(()=>{if(["#services","#faq"].includes(window.location.hash))requestAnimationFrame(()=>document.getElementById(window.location.hash.slice(1))?.scrollIntoView({block:"start"}));},[]);

  useEffect(() => {
    if (location === "/sign-in") {
      setAuthMode("signin");
      setAuthOpen(true);
    }
  }, [location]);

  function closeAuth() {
    setAuthOpen(false);
    if (location === "/sign-in") {
      setLocation("/", { replace: true });
    }
  }

  return (
    <div className="min-h-screen bg-white">
      <BookingDialog open={booking.open} onClose={booking.hide} decemberOffer={booking.decemberOffer} />
      {!booking.open && <GuruChat onBook={booking.show} />}
      <AuthDialog open={authOpen} onClose={closeAuth} initialMode={authMode} />
      <PublicHeader onBook={booking.show} onSignIn={()=>openAuth()}/>

      <section id="top" className={`relative isolate overflow-hidden bg-brand-900 ${isChristmasSeason()?"christmas-night":""}`}>
        <img
          src="/images/hero-street.jpg"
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
          <DecemberGift spanish={lang==="es"} onBook={booking.showDecemberOffer}/>
        </div>
      </section>

      {language === "en" && location === "/" && (
        <section className="mx-auto max-w-6xl px-5 pt-7 sm:pt-10" aria-labelledby="tenancy-home-heading">
          <div className="grid items-center gap-6 rounded-2xl border border-brand-100 bg-brand-50 p-5 sm:p-8 md:grid-cols-[1.5fr_1fr] md:gap-10">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-white px-3 py-1 text-xs font-semibold text-brand-900">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-gold-400" />
                Tenancy agreements for England
              </p>
              <h2 id="tenancy-home-heading" className="mt-3 text-2xl font-bold tracking-tight text-brand-900 sm:text-3xl">
                Tenancy Onboarding
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink-700 sm:text-base">
                See a sample tenancy agreement and prepare your own draft with a landlord account.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Link href="/tenancy-onboarding/workspace" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800">
                  Create an account <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
                <Link href="/tenancy-onboarding" className="inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-semibold text-brand-900 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800">
                  Try the demo
                </Link>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-600">Planned prices: Standard {TENANCY_STANDARD_PRICE}/month, Premium {TENANCY_PREMIUM_PRICE}/month, and {TENANCY_SIGNING_PRICE} for an optional In360View agreement with online signing. No plan needed for the agreement. Agreement pilot is free; checkout isn’t open.</p>
            </div>
            <div className="rounded-xl border border-brand-100 bg-white p-4 sm:p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-brand-900">
                <ClipboardList aria-hidden="true" className="size-5" /> Sample move-in checklist
              </p>
              <ul className="mt-3 divide-y divide-ink-100 text-sm text-ink-700">
                <li className="flex items-center gap-2 py-2"><FileText aria-hidden="true" className="size-4 text-brand-700" /> Safety certificates</li>
                <li className="flex items-center gap-2 py-2"><CheckCircle2 aria-hidden="true" className="size-4 text-brand-700" /> Document delivery</li>
                <li className="flex items-center gap-2 pt-2"><PenLine aria-hidden="true" className="size-4 text-brand-700" /> Tenancy agreement</li>
              </ul>
            </div>
          </div>
        </section>
      )}

      <MarketingHomeSections />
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
      <footer className="bg-brand-900 px-5 py-14 text-white">
        <div className="mx-auto grid max-w-6xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo size={24} tone="light" withTagline />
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
        </div>
        <div className="mx-auto mt-8 flex max-w-6xl flex-wrap gap-5 text-sm text-white/80"><Link href="/about">{language==="ro"?"Despre noi":lang==="es"?"Nosotros":"About us"}</Link><Link href="/contact">{language==="ro"?"Contact":lang==="es"?"Contacto":"Contact"}</Link><Link href="/inventory-clerks">{language==="ro"?"Inspectori imobiliari":lang==="es"?"Inspectores":"Inventory clerks"}</Link><Link href="/areas">{language==="ro"?"Zone deservite":lang==="es"?"Cobertura":"Coverage"}</Link><a href="/#faq">{language==="ro"?"Întrebări frecvente":lang==="es"?"Preguntas frecuentes":"FAQs"}</a></div>
        <p className="mx-auto mt-12 max-w-6xl border-t border-white/10 pt-6 text-[13px] text-white/45">
          © {new Date().getFullYear()} In360View. {c.rights}
        </p>
      </footer>
    </div>
  );
}
