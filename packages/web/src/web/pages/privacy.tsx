import { useEffect } from "react";
import { Link } from "wouter";
import { LanguageSwitch } from "../components/language-switch";
import { PublicHomeLink } from "../components/public-home-link";
import { Logo } from "../components/logo";
import { useCopy, useDocumentTitle } from "../lib/i18n";
import { CONTACT_EMAIL } from "../../api/lib/booking-terms";

const COPY = {
  en: {
    title: "In360View privacy notice",
    intro: "This notice covers the In360View website, accounts, app and reporting tools. If you book In360View to carry out an inspection, the separate booking privacy notice explains how we handle that booking.",
    controller: "Patrik Zsoldos trading as In360View is the controller for the operation of this website, platform accounts, direct support and the Founding 50 waitlist. Contact us using the details at the end of this notice.",
    booking: "Booking privacy notice",
    home: "Back to home",
    waitlist: "Founding 50 waitlist",
    waitlistData: "Patrik Zsoldos trading as In360View is the data controller for this waitlist. If you join the waitlist, we use your first name, email, role and any optional device or practice-session preference to verify your signup, assign places in confirmation order, invite you and handle the launch updates you requested. We use these details for our legitimate interests in running the requested waitlist and keeping it fair and secure. We do not add signups to an unrelated marketing list. Hosting, database and email providers support this service. Verification links expire after 48 hours. We clear expired unconfirmed entries on a daily schedule and use a short-lived coded network identifier to help prevent abuse. Confirmed entries are kept while we manage Founding 50 invitations and follow-up. To leave the waitlist or update your details, contact us at the address below.",
    account: "Your website and app account",
    accountData: "When you create or use an account, In360View handles your name, email, sign-in details, role and any company or phone number you provide. We use this information to create and operate your account, manage permissions and respond to you. If your account was set up by your organisation, it may have supplied your account details. Without the required sign-in details we cannot give you account access.",
    accountPurpose: "We use account details where needed to provide the service to you, or, if you use it for an organisation, for our legitimate interests in delivering and securing its service. We also use support and service records for our legitimate interests in troubleshooting, protecting the platform and responding to requests, or where we have a legal duty.",
    appleRevocation: "If you use Sign in with Apple, we may retain a verified Apple refresh credential in encrypted server storage solely to revoke In360View’s Apple access when you request account deletion. We remove the credential when it is revoked or your account is deleted. If no usable Apple credential is available, we provide instructions for revoking access yourself; this does not prevent deletion of your account.",
    reports: "Property and report evidence",
    reportData: "Reports can include property addresses, room notes, photographs, names, comments and signatures. We handle this information to provide the reporting tools, save evidence and let authorised people view or respond to a report. When an independent inspector, landlord or agency uses the platform for its own inspection, it normally decides how to use the report data. Ask that organisation or the person who sent your report link about its inspection, who can see the report and how long it keeps the evidence.",
    postcodeData: "In360View checks Great Britain postcodes against an open dataset kept on our server. That check does not send your postcode outside In360View. The optional UK address search first checks local street data for selected postcodes. Otherwise it sends only the search text you submit to Photon (komoot) to suggest mapped addresses. It does not send your account, booking or report details. You can enter an address without using it.",
    thirdParty: "Share only what is needed for the report, and share private report links only with the intended recipients. If you give us someone else’s details, make sure you are authorised to provide them and that the person receives the relevant privacy information.",
    offline: "Storage on your device",
    offlineData: "The website uses browser storage for functions such as checking for your sign-in session and keeping you signed in. If you add photos to a report on the website, pending uploads can also be held in this browser and retry when connected. On a supported phone, choosing offline storage saves selected drafts and photos in the app’s encrypted storage. Photos saved offline are sent when you reconnect and use Sync photos. Check your pending work before deleting offline storage or uninstalling the app.",
    android: "On Android, Guru photo sorting uses Google ML Kit. This SDK processes the images and its results on the device, and can send Google usage and performance metrics. This does not describe separately offered cloud tools.",
    storageNotice: "Website cookies and browser storage",
    controllerGuide: "Customer data and processor responsibilities",
    mlkit: "Google ML Kit privacy information",
    agreements: "Tenancy agreements and signing",
    agreementData: "When a landlord freezes an agreement for signing, In360View stores the property and agreement terms, the names of the parties, and the activity needed to show which copy was opened or signed and when. Invitations use a private link and separate access code. The landlord provides the details and decides who receives invitations. In360View processes the agreement and signature records on their instructions so the parties can review, sign and retrieve their copy. The landlord and people with valid invitation credentials can see the agreement; tenants can see all signatures once it is complete.",
    agreementRetention: "Invitations expire after six weeks unless replaced or cancelled sooner. Expiry does not delete the agreement. The landlord can access records in their In360View account. Download a copy for your own records. Account deletion removes associated agreement records from the live database. Ask your landlord about how they use your data, legal record-keeping or deletion. You can contact In360View about platform security or privacy using the details below.",
    recipients: "Service providers and retention",
    providerData: "Services that provide sign-in, hosting, file storage and email may handle data to deliver their part of In360View. The recipient of a private report link may see the information shared through that link. We may also disclose information where the law requires it. Contact us to ask about the providers, locations or safeguards that apply to your data.",
    retention: "How long information is kept depends on the purpose: providing and securing the account, following the responsible organisation’s instructions for its reports, or meeting a legal obligation. Contact us for the retention information that applies to your records. For bookings with In360View, see the booking privacy notice above.",
    rights: "Your rights and how to contact us",
    rightsData: "Depending on the circumstances, you can ask for access, correction, deletion, restriction or a portable copy of your data, or object to its use. For platform account questions or privacy complaints, contact In360View. We may need to verify your identity. You can also complain to the Information Commissioner’s Office (ICO).",
    complaint: "To make a data protection complaint about our platform, use the email below. We acknowledge complaints within 30 days and tell you the outcome after looking into them, without undue delay.",
    ico: "Complain to the ICO",
  },
  es: {
    title: "Aviso de privacidad de In360View",
    intro: "Este aviso cubre el sitio web, las cuentas, la aplicación y las herramientas de informes de In360View. Si reserva una inspección con In360View, el aviso de privacidad de reservas explica por separado cómo gestionamos esa reserva.",
    controller: "Patrik Zsoldos, que opera con el nombre comercial In360View, es el responsable del tratamiento para el funcionamiento de este sitio web, las cuentas de la plataforma, la asistencia directa y la lista de espera Founding 50. Puede contactar con nosotros usando los datos al final de este aviso.",
    booking: "Aviso de privacidad de reservas",
    home: "Volver al inicio",
    waitlist: "Lista de espera de Founding 50",
    waitlistData: "Patrik Zsoldos, que opera con el nombre comercial In360View, es el responsable del tratamiento de esta lista de espera. Utilizamos su nombre, correo, función y, si los indica, el dispositivo y su interés en una práctica para verificar su inscripción, asignar plazas, enviar invitaciones y gestionar las novedades solicitadas. Lo hacemos por nuestro interés legítimo en gestionar y proteger la lista solicitada. No añadimos estos datos a otras listas de marketing. Nos apoyan proveedores de alojamiento, base de datos y correo electrónico. Los enlaces caducan a las 48 horas. Eliminamos diariamente los registros caducados sin confirmar y utilizamos un identificador de red codificado de corta duración para prevenir abusos. Guardamos los registros confirmados mientras gestionamos las invitaciones y el seguimiento. Para salir de la lista o actualizar sus datos, póngase en contacto con nosotros.",
    account: "Su cuenta en el sitio web y la aplicación",
    accountData: "Cuando crea o usa una cuenta, In360View trata su nombre, correo electrónico, datos de acceso, función y los datos de empresa o teléfono que facilite. Usamos esta información para gestionar su cuenta y los permisos, y responderle. Si su organización creó la cuenta, puede habernos facilitado sus datos. Sin los datos de acceso necesarios no podemos darle acceso a la cuenta.",
    accountPurpose: "Usamos los datos necesarios para prestarle el servicio o, si utiliza la cuenta en nombre de una organización, por nuestro interés legítimo en prestar y proteger su servicio. Usamos registros de soporte y del servicio para resolver incidencias, proteger la plataforma y responder a solicitudes, o cuando la ley lo exige.",
    appleRevocation: "Si utiliza Iniciar sesión con Apple, podemos conservar una credencial de actualización de Apple verificada y cifrada en el servidor únicamente para revocar el acceso de In360View al solicitar la eliminación de su cuenta. Eliminamos la credencial cuando se revoca o se elimina la cuenta. Si no hay una credencial disponible, le indicaremos cómo revocar el acceso; esto no impide que eliminemos su cuenta.",
    reports: "Datos de inmuebles e informes",
    reportData: "Los informes pueden incluir direcciones, notas, fotografías, nombres, comentarios y firmas. Tratamos estos datos para ofrecer las herramientas de informes, guardar pruebas y permitir su consulta o respuesta por personas autorizadas. Si un inspector, propietario o agencia independiente usa la plataforma para su propia inspección, generalmente decide cómo usa los datos del informe. Consulte a esa organización o a quien le envió el enlace para saber quién puede ver el informe y cuánto tiempo se conservan los datos.",
    postcodeData: "In360View comprueba los códigos postales de Gran Bretaña con datos abiertos alojados en nuestro servidor. Esa comprobación no envía su código postal fuera de In360View. La búsqueda de direcciones del Reino Unido es opcional. Para algunos códigos postales consulta primero los datos locales de calles. Si no hay una coincidencia local, envía a Photon (komoot) solo el texto que usted introduce. No envía datos de su cuenta, reserva o informe. Puede introducir la dirección sin usarla.",
    thirdParty: "Comparta solo lo necesario y envíe los enlaces privados únicamente a las personas destinatarias. Si facilita datos de otra persona, asegúrese de tener autorización y de que esa persona reciba la información de privacidad pertinente.",
    offline: "Almacenamiento en su dispositivo",
    offlineData: "El sitio web usa almacenamiento del navegador para funciones como comprobar si tiene una sesión iniciada y mantenerla abierta. Si añade fotos a un informe en el sitio web, las cargas pendientes también pueden quedar en este navegador y reintentarse cuando haya conexión. En un teléfono compatible, el almacenamiento sin conexión guarda los borradores y fotos seleccionados en un espacio cifrado de la aplicación. Las fotos guardadas sin conexión se envían al recuperar la conexión y elegir la opción de sincronizar fotos. Compruebe el trabajo pendiente antes de borrar el almacenamiento o desinstalar la aplicación.",
    android: "En Android, la clasificación de fotos de Guru utiliza Google ML Kit. Este SDK procesa las imágenes y sus resultados en el dispositivo y puede enviar métricas de uso y rendimiento a Google. Esto no describe otras funciones que se ofrecen por separado en la nube.",
    storageNotice: "Cookies y almacenamiento del sitio web",
    controllerGuide: "Datos del cliente y funciones del encargado",
    mlkit: "Información de privacidad de Google ML Kit",
    agreements: "Contratos de alquiler y firma",
    agreementData: "Cuando un propietario fija un contrato para firmarlo, In360View conserva los datos del inmueble y del contrato, los nombres de las partes y la actividad necesaria para saber qué versión se abrió o se firmó y cuándo. Las invitaciones usan un enlace privado y un código de acceso separado. El propietario facilita los datos y decide quién recibe las invitaciones. In360View trata los datos del contrato y de las firmas siguiendo sus instrucciones para que las partes puedan revisar, firmar y recuperar su copia. El propietario y quienes tengan credenciales de invitación válidas pueden ver el contrato; los inquilinos pueden ver todas las firmas una vez completado.",
    agreementRetention: "Las invitaciones caducan a las seis semanas, salvo que se sustituyan o cancelen antes. La caducidad no borra el contrato. El propietario puede consultar los registros en su cuenta de In360View. Descargue una copia para su archivo. La eliminación de la cuenta borra los contratos asociados de la base de datos activa. Consulte al propietario sobre el uso, la conservación legal o la supresión de sus datos. Puede contactar con In360View para consultas sobre la privacidad o la seguridad de la plataforma.",
    recipients: "Proveedores y conservación",
    providerData: "Los proveedores de acceso, alojamiento, almacenamiento y correo electrónico pueden tratar datos para prestar su parte del servicio. Las personas que reciban un enlace privado pueden ver la información que se comparta mediante el enlace. También podemos comunicar datos cuando lo exija la ley. Póngase en contacto con nosotros para consultar los proveedores, ubicaciones o garantías aplicables.",
    retention: "El periodo de conservación depende del propósito: prestar y proteger el servicio de la cuenta, seguir las instrucciones de la organización responsable de sus informes o cumplir obligaciones legales. Póngase en contacto con nosotros para consultar el periodo aplicable. Para reservas con In360View, consulte el aviso de privacidad de reservas.",
    rights: "Sus derechos y cómo contactarnos",
    rightsData: "Según las circunstancias, puede pedir acceso, rectificación, supresión, limitación o una copia portable de sus datos, u oponerse a su uso. Contacte con In360View para consultas de cuentas o quejas de privacidad. Es posible que necesitemos verificar su identidad. También puede reclamar ante la autoridad británica de protección de datos (ICO).",
    complaint: "Para presentar una reclamación de protección de datos sobre nuestra plataforma, utilice el correo de abajo. Confirmaremos la recepción en un plazo de 30 días y le informaremos del resultado sin demora indebida tras investigarla.",
    ico: "Presentar una reclamación ante el ICO",
  },
};

const linkedStreetAttribution = "Street data: Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data © Royal Mail copyright and database right 2026. Contains GeoPlace data © Local Government Information House Limited copyright and database right 2026. Source: Office for National Statistics licensed under the Open Government Licence v3.0.";
const postcodeAttribution = "Contains Ordnance Survey data © Crown copyright and database right 2026. Contains Royal Mail data © Royal Mail copyright and database right 2026. Contains National Statistics data © Crown copyright and database right 2026.";
const linkClass = "font-medium text-brand-800 underline underline-offset-2 focus-visible:outline";

export default function Privacy() {
  const c = useCopy(COPY);
  useDocumentTitle(c.title);
  useEffect(() => {
    if (["#report-data","#founding-50","#tenancy-signing","#device-storage","#rights"].includes(window.location.hash)) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);
  const sections = [
    { id: "founding-50", title: c.waitlist, paragraphs: [c.waitlistData] },
    { id: "account-data", title: c.account, paragraphs: [c.accountData, c.accountPurpose, c.appleRevocation] },
    { id: "report-data", title: c.reports, paragraphs: [c.reportData, c.postcodeData, postcodeAttribution, linkedStreetAttribution, c.thirdParty] },
    { id: "tenancy-signing", title: c.agreements, paragraphs: [c.agreementData,c.agreementRetention] },
    { id: "device-storage", title: c.offline, paragraphs: [c.offlineData, c.android] },
    { id: "service-providers", title: c.recipients, paragraphs: [c.providerData, c.retention] },
    { id: "rights", title: c.rights, paragraphs: [c.rightsData, c.complaint] },
  ];

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-ink-100">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <PublicHomeLink><Logo size={26} withTagline /></PublicHomeLink>
          <LanguageSwitch />
        </div>
      </header>
      <main className="mx-auto grid max-w-3xl gap-7 px-5 py-10 sm:py-14">
        <div className="grid gap-3">
          <Link href="/" className={linkClass}>{c.home}</Link>
          <h1 className="text-[32px] font-bold leading-tight text-ink-900 sm:text-[40px]">{c.title}</h1>
          <p className="leading-relaxed text-ink-700">{c.intro}</p>
          <p className="leading-relaxed text-ink-700">{c.controller}</p>
          <a className={linkClass} href="/terms#privacy">{c.booking}</a>
          <a className={linkClass} href="/delete-account">Delete your In360View account</a>
        </div>
        {sections.map(({ id, title, paragraphs }) => (
          <section id={id} key={id} className="grid scroll-mt-6 gap-2">
            <h2 className="text-xl font-bold text-ink-900">{title}</h2>
            {paragraphs.map((paragraph) => <p key={paragraph} className="leading-relaxed text-ink-700">{paragraph}</p>)}
            {id === "report-data" && <Link href="/data-processing" className={linkClass}>{c.controllerGuide}</Link>}
            {id === "device-storage" && <><Link href="/cookies" className={linkClass}>{c.storageNotice}</Link><a href="https://developers.google.com/ml-kit/terms" className={linkClass} rel="noreferrer">{c.mlkit}</a></>}
          </section>
        ))}
        <ul className="grid gap-2">
          <li><a className={linkClass} href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></li>
          <li><a className={linkClass} href="https://ico.org.uk/make-a-complaint/" rel="noreferrer">{c.ico}</a></li>
        </ul>
      </main>
    </div>
  );
}
