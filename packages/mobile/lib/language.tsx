import {createContext,useContext,useEffect,useState,useRef,useCallback,type ReactNode} from "react";
import {AppState,NativeModules,Platform} from "react-native";
import * as SecureStore from "expo-secure-store";
export type Language="en"|"ro"|"es";
export type Preference=Language|"system";
export const options=[{id:"system",flag:"",label:"System language"},{id:"en",flag:"🇬🇧",label:"English"},{id:"ro",flag:"🇷🇴",label:"Română"},{id:"es",flag:"🇪🇸",label:"Español"}] as const;
// Temporarily disabled for the UK launch; retain translation and preference data.
export const MOBILE_LANGUAGE_SWITCHING: boolean = false;
const KEY="in360view.language.v1";
const copy:Record<string,[string,string]>={
  "Your profile photo": ["Fotografia ta de profil","Tu foto de perfil"],
  "Your profile photo is visible only in your account. It won’t appear on reports or invoices.": ["Fotografia de profil este vizibilă doar în contul tău. Nu apare în rapoarte sau facturi.","Tu foto de perfil solo es visible en tu cuenta. No aparece en informes ni facturas."],
  "Add profile photo": ["Adaugă o fotografie de profil","Añadir foto de perfil"],
  "Change photo": ["Schimbă fotografia","Cambiar foto"],
  "Remove photo": ["Elimină fotografia","Eliminar foto"],
  "Saving photo…": ["Se salvează fotografia…","Guardando foto…"],
  "Removing…": ["Se elimină…","Eliminando…"],
  "This image couldn’t be opened. Try a JPEG or PNG.": ["Imaginea nu a putut fi deschisă. Încearcă un fișier JPEG sau PNG.","No se pudo abrir la imagen. Prueba con un archivo JPEG o PNG."],
  "Unable to prepare the profile photo.": ["Fotografia de profil nu a putut fi pregătită.","No se pudo preparar la foto de perfil."],
  "Need a one-off inventory?": ["Ai nevoie de un inventar punctual?", "¿Necesitas un inventario puntual?"],
  "No account needed. We’ll confirm availability by email.": ["Nu ai nevoie de cont. Îți confirmăm disponibilitatea prin e-mail.", "No necesitas una cuenta. Te confirmaremos la disponibilidad por correo."],
  "Enquire as a guest": ["Trimite o solicitare fără cont", "Solicitar sin cuenta"],
  "Opening enquiry…": ["Se deschide formularul…", "Abriendo la solicitud…"],
  "Couldn’t open the enquiry form. Check your connection and try again.": ["Nu am putut deschide formularul. Verifică conexiunea și încearcă din nou.", "No se pudo abrir el formulario. Comprueba la conexión e inténtalo de nuevo."],
  "Choose a property first": ["Alege mai întâi un imobil", "Elige primero un inmueble"],
  "Enter the full postcode. Add the address yourself if it is not already saved.": ["Introdu codul poștal complet. Adaugă adresa manual dacă nu este deja salvată.","Introduce el código postal completo. Añade la dirección manualmente si aún no está guardada."],
  "Checking postcode…": ["Se verifică codul poștal…","Comprobando el código postal…"],
  "Postcode verified.": ["Cod poștal verificat.","Código postal verificado."],
  "Postcode not found in the latest list. Check for a typo or continue.": ["Codul poștal nu apare în lista actuală. Verifică dacă ai tastat corect sau continuă.","El código postal no figura en la lista más reciente. Revisa si hay un error o continúa."],
  "Northern Ireland postcode format is valid. Check the full address yourself.": ["Formatul codului poștal din Irlanda de Nord este valid. Verifică manual adresa completă.","El formato del código postal de Irlanda del Norte es válido. Comprueba la dirección completa."],
  "Retry postcode check": ["Reîncearcă verificarea codului poștal","Volver a comprobar el código postal"],
  "Check UK postcode": ["Verifică codul poștal britanic", "Verificar código postal del Reino Unido"],
  "Checking…": ["Se verifică…", "Verificando…"],
  "Optional: sends only the postcode to Postcodes.io. Enter the house or flat address yourself.": ["Opțional: trimite doar codul poștal către Postcodes.io. Introdu manual adresa locuinței.", "Opcional: solo envía el código postal a Postcodes.io. Introduce la dirección de la vivienda manualmente."],
  "UK postcode recognised. Check the full address before saving.": ["Cod poștal britanic recunoscut. Verifică adresa completă înainte de salvare.", "Código postal británico reconocido. Revisa la dirección completa antes de guardarla."],
  "UK postcode not recognised. Check for a typo or continue if it’s correct.": ["Cod poștal britanic nerecunoscut. Verifică dacă ai tastat corect sau continuă dacă este corect.", "Código postal británico no reconocido. Revisa si hay un error o continúa si es correcto."],
  "Postcode check unavailable. You can still continue.": ["Verificarea codului poștal nu este disponibilă. Poți continua.", "La verificación del código postal no está disponible. Puedes continuar."],
  "Looking for saved properties…": ["Se caută imobilele salvate…", "Buscando inmuebles guardados…"],
  "Choose a saved property": ["Alege un imobil salvat", "Seleccionar un inmueble guardado"],
  "Saved properties couldn’t be checked. You can still enter the address.": ["Nu s-au putut verifica imobilele salvate. Poți introduce totuși adresa.", "No se pudieron verificar los inmuebles guardados. Todavía puedes introducir la dirección."],
  "Search saved properties by UK postcode": ["Caută imobile salvate după codul poștal britanic", "Buscar inmuebles guardados por código postal británico"],
  "Enter a full UK postcode to choose an address, or fill in the address below.": ["Introdu codul poștal britanic complet pentru a alege o adresă sau completează manual mai jos.", "Introduce el código postal británico completo para elegir una dirección o completa los campos manualmente."],
  "Online lookup shares only the postcode with the address provider.": ["Căutarea online trimite doar codul poștal furnizorului de adrese.", "La búsqueda en línea solo comparte el código postal con el proveedor de direcciones."],
  "Address lookup off. Fill in the address below.": ["Căutarea adreselor este dezactivată. Completează adresa mai jos.", "Búsqueda de direcciones desactivada. Completa la dirección abajo."],
  "Enter address manually": ["Introdu adresa manual", "Introducir dirección manualmente"],
  "Use address lookup": ["Folosește căutarea adreselor", "Usar la búsqueda de direcciones"],
  "Finding addresses…": ["Se caută adrese…", "Buscando direcciones…"],
  "Choose a house or flat": ["Alege casa sau apartamentul", "Elige la casa o el piso"],
  "Filter by house or flat": ["Filtrează după casă sau apartament", "Filtrar por casa o piso"],
  "Saved property": ["Imobil salvat", "Inmueble guardado"],
  "Show more matches": ["Arată mai multe rezultate", "Mostrar más resultados"],
  "No addresses match that filter.": ["Nicio adresă nu corespunde filtrului.", "Ninguna dirección coincide con ese filtro."],
  "The UK directory isn’t available right now. You can enter the address manually.": ["Registrul britanic de adrese nu este disponibil momentan. Poți introduce adresa manual.", "El directorio británico no está disponible ahora. Puedes introducir la dirección manualmente."],
  "No addresses found. Enter the address manually.": ["Nu s-au găsit adrese. Introdu adresa manual.", "No se encontraron direcciones. Introdúcela manualmente."],
  "No saved property matches this postcode.": ["Niciun imobil salvat nu are acest cod poștal.", "Ningún inmueble guardado coincide con este código postal."],
  "Previous addresses": ["Adrese anterioare", "Direcciones anteriores"],
  "More addresses": ["Mai multe adrese", "Más direcciones"],
  "Browse saved properties": ["Vezi imobilele salvate", "Ver inmuebles guardados"],
  "Notifications": ["Notificări", "Notificaciones"],
  "In360View admin updates": ["Actualizări pentru administratori", "Novedades para administradores"],
  "Phone notifications": ["Notificări pe telefon", "Notificaciones del teléfono"],
  "Lock-screen alerts never show booking or sign-up details.": ["Alertele de pe ecranul blocat nu afișează detalii despre rezervări sau înscrieri.", "Los avisos en la pantalla bloqueada no muestran datos de reservas ni de inscripciones."],
  "Turn off phone alerts": ["Dezactivează alertele pe telefon", "Desactivar avisos en el teléfono"],
  "Enable phone alerts": ["Activează alertele pe telefon", "Activar avisos en el teléfono"],
  "Phone alerts aren’t available in this build yet. New activity will still appear here.": ["Alertele pe telefon nu sunt încă disponibile în această versiune. Activitatea nouă va apărea aici.", "Los avisos en el teléfono aún no están disponibles en esta versión. La actividad nueva aparecerá aquí."],
  "Recent activity": ["Activitate recentă", "Actividad reciente"],
  "No bookings or confirmed waitlist sign-ups yet.": ["Nu există încă rezervări sau înscrieri confirmate pe lista de așteptare.", "Todavía no hay reservas ni inscripciones confirmadas en la lista de espera."],
  "New booking request": ["Cerere nouă de rezervare", "Nueva solicitud de reserva"],
  "Confirmed Founding 50 waitlist sign-up": ["Înscriere confirmată pe lista Founding 50", "Inscripción confirmada en la lista Founding 50"],
  "Selected booking": ["Rezervarea selectată", "Reserva seleccionada"],
  "Language": [
    "Limbă",
    "Idioma"
  ],
  "System language": [
    "Limba telefonului",
    "Idioma del dispositivo"
  ],
  "Home": [
    "Acasă",
    "Inicio"
  ],
  "Properties": [
    "Proprietăți",
    "Propiedades"
  ],
  "Reports": [
    "Rapoarte",
    "Informes"
  ],
  "Account": [
    "Cont",
    "Cuenta"
  ],
  "Settings": [
    "Setări",
    "Configuración"
  ],
  "Sync settings": [
    "Setări de sincronizare",
    "Configuración de sincronización"
  ],
  "Legal & privacy": [
    "Informații juridice și confidențialitate",
    "Legal y privacidad"
  ],
  "What's new": [
    "Noutăți",
    "Novedades"
  ],
  "Manage your workspace": [
    "Gestionează spațiul de lucru",
    "Gestiona tu espacio de trabajo"
  ],
  "Back to account": [
    "Înapoi la cont",
    "Volver a la cuenta"
  ],
  "Offline workspace": [
    "Spațiu de lucru offline",
    "Espacio de trabajo sin conexión"
  ],
  "Workspace": [
    "Spațiu de lucru",
    "Espacio de trabajo"
  ],
  "Invoices": [
    "Facturi",
    "Facturas"
  ],
  "Diary": ["Agendă", "Agenda"],
  "Diary management": [
    "Gestionarea programărilor",
    "Gestión de agenda"
  ],
  "Clients": [
    "Clienți",
    "Clientes"
  ],
  "Published reports": [
    "Rapoarte publicate",
    "Informes publicados"
  ],
  "Website bookings": [
    "Programări online",
    "Reservas web"
  ],
  "New features": [
    "Funcții noi",
    "Nuevas funciones"
  ],
  "Support": [
    "Asistență",
    "Soporte"
  ],
  "Log out": [
    "Deconectare",
    "Cerrar sesión"
  ],
  "Profile": [
    "Profil",
    "Perfil"
  ],
  "Name": [
    "Nume",
    "Nombre"
  ],
  "Company": [
    "Companie",
    "Empresa"
  ],
  "Telephone": [
    "Telefon",
    "Teléfono"
  ],
  "Save changes": [
    "Salvează modificările",
    "Guardar cambios"
  ],
  "Saving…": [
    "Se salvează…",
    "Guardando…"
  ],
  "Online reports": [
    "Rapoarte online",
    "Informes en línea"
  ],
  "Offline drafts": [
    "Rapoarte în lucru, fără internet",
    "Borradores sin conexión"
  ],
  "Manage downloaded reports": [
    "Gestionează rapoartele descărcate",
    "Gestionar informes descargados"
  ],
  "Create your account": [
    "Creează-ți contul",
    "Crea tu cuenta"
  ],
  "Welcome back": [
    "Bine ai revenit",
    "Bienvenido de nuevo"
  ],
  "Start your In360View workspace.": [
    "Configurează-ți contul In360View.",
    "Crea tu espacio de trabajo In360View."
  ],
  "Sign in to your In360View workspace.": [
    "Intră în contul tău In360View.",
    "Accede a tu espacio de trabajo In360View."
  ],
  "Sign up": [
    "Înregistrare",
    "Registrarse"
  ],
  "Log in": [
    "Autentificare",
    "Iniciar sesión"
  ],
  "Full name": [
    "Nume complet",
    "Nombre completo"
  ],
  "Your name": [
    "Numele tău",
    "Tu nombre"
  ],
  "Account type": [
    "Tip de cont",
    "Tipo de cuenta"
  ],
  "Inventory clerk": [
    "Inspector imobiliar",
    "Inspector de inventarios"
  ],
  "Estate agent": [
    "Agent imobiliar",
    "Agente inmobiliario"
  ],
  "Landlord": [
    "Proprietar",
    "Propietario"
  ],
  "Company (optional)": [
    "Companie (opțional)",
    "Empresa (opcional)"
  ],
  "Company name": [
    "Denumirea firmei",
    "Nombre de la empresa"
  ],
  "Email address": [
    "Adresă de e-mail",
    "Correo electrónico"
  ],
  "Password": [
    "Parolă",
    "Contraseña"
  ],
  "At least 8 characters": [
    "Cel puțin 8 caractere",
    "Al menos 8 caracteres"
  ],
  "Enter password": [
    "Introdu parola",
    "Introduce la contraseña"
  ],
  "Hide password": [
    "Ascunde parola",
    "Ocultar contraseña"
  ],
  "Show password": [
    "Afișează parola",
    "Mostrar contraseña"
  ],
  "Create account": [
    "Creează cont",
    "Crear cuenta"
  ],
  "Unlock offline inspections": [
    "Deblochează inspecțiile offline",
    "Desbloquear inspecciones sin conexión"
  ],
  "Other sign-in options": [
    "Alte opțiuni de autentificare",
    "Otras opciones de acceso"
  ],
  "Swipe up or tap · Google / Apple": [
    "Glisează în sus sau atinge · Google / Apple",
    "Desliza hacia arriba o toca · Google / Apple"
  ],
  "Continue with": [
    "Continuă cu",
    "Continuar con"
  ],
  "Continue with Google": [
    "Continuă cu Google",
    "Continuar con Google"
  ],
  "Sign in with Apple": [
    "Autentificare cu Apple",
    "Iniciar sesión con Apple"
  ],
  "Close": [
    "Închide",
    "Cerrar"
  ],
  "Swipe down to close": [
    "Glisează în jos pentru a închide",
    "Desliza hacia abajo para cerrar"
  ],
  "Sign in or create an account using your existing account.": [
    "Autentifică-te sau creează un cont folosind contul existent.",
    "Accede o crea una cuenta con tu cuenta existente."
  ],
  "INVENTORIES · INSPECTIONS · REPORTS": [
    "INVENTARIERE · INSPECȚII · RAPOARTE",
    "INVENTARIOS · INSPECCIONES · INFORMES"
  ],
  "Dashboard": [
    "Panou de control",
    "Panel"
  ],
  "Your inspections at a glance": [
    "Situația inspecțiilor tale",
    "Tus inspecciones de un vistazo"
  ],
  "Start an inspection": [
    "Începe o inspecție",
    "Iniciar una inspección"
  ],
  "Open Guru assistant": [
    "Deschide asistentul Guru",
    "Abrir asistente Guru"
  ],
  "Sort room photos, review reports and get help": [
    "Sortează fotografiile, verifică rapoartele și primește ajutor",
    "Ordena fotos, revisa informes y recibe ayuda"
  ],
  "Your workload": [
    "Activitatea ta",
    "Tu actividad"
  ],
  "Draft reports": [
    "Rapoarte în lucru",
    "Informes en borrador"
  ],
  "Completed": [
    "Finalizate",
    "Completados"
  ],
  "Signed": [
    "Semnate",
    "Firmados"
  ],
  "Upcoming inspections": [
    "Inspecții programate",
    "Próximas inspecciones"
  ],
  "No upcoming inspections listed.": [
    "Nu există inspecții programate.",
    "No hay inspecciones programadas."
  ],
  "Recent reports": [
    "Rapoarte recente",
    "Informes recientes"
  ],
  "View all": [
    "Vezi toate",
    "Ver todos"
  ],
  "No recent reports.": [
    "Nu există rapoarte recente.",
    "No hay informes recientes."
  ],
  "Sign out?": [
    "Te deconectezi?",
    "¿Cerrar sesión?"
  ],
  "Saved offline drafts remain on this device.": [
    "Rapoartele salvate local rămân pe acest dispozitiv.",
    "Los borradores sin conexión permanecen en este dispositivo."
  ],
  "Cancel": [
    "Anulează",
    "Cancelar"
  ],
  "Sign out": [
    "Deconectare",
    "Cerrar sesión"
  ],
  "Try again": [
    "Încearcă din nou",
    "Intentar de nuevo"
  ],
  "Manage your property portfolio": ["Gestionează portofoliul de proprietăți","Gestiona tu cartera de propiedades"],
  "Search properties": ["Caută proprietăți","Buscar propiedades"],
  "Address, postcode, tenant": ["Adresă, cod poștal, chiriaș","Dirección, código postal, inquilino"],
  "Clear search": ["Șterge căutarea","Borrar búsqueda"],
  "properties": ["proprietăți","propiedades"],
  "Add property": ["Adaugă proprietate","Añadir propiedad"],
  "Open": ["Deschide","Abrir"],
  "Postcode unavailable": ["Cod poștal indisponibil","Código postal no disponible"],
  "report": ["raport","informe"],
  "reports": ["rapoarte","informes"],
  "Tenant": ["Chiriaș","Inquilino"],
  "No matching properties.": ["Nu există proprietăți care corespund căutării.","No hay propiedades que coincidan."],
  "Inventories, check-ins, check-outs and mid-term inspections": ["Inventariere la predare, restituire și inspecții periodice","Inventarios de entrada, salida e inspecciones periódicas"],
  "All": ["Toate","Todos"],
  "Draft": ["În lucru","Borrador"],
  "Inventory Only": ["Inventariere independentă","Solo inventario"],
  "Check-in": ["Inventariere la predare","Entrada"],
  "Check-out": ["Raport la restituire","Salida"],
  "Mid-term inspection": ["Inspecție periodică","Inspección periódica"],
  "photos": ["fotografii","fotos"],
  "rooms": ["camere","estancias"],
  "of": ["din","de"],
  "rooms complete": ["încăperi verificate","estancias completadas"],
  "Prepare offline": ["Pregătește pentru utilizare fără internet","Preparar sin conexión"],
  "No reports in this category.": ["Nu există rapoarte în această categorie.","No hay informes en esta categoría."],
  "Offline edits are saved locally. Automatic synchronisation is not enabled.": ["Modificările offline sunt salvate local. Sincronizarea automată nu este activată.","Los cambios sin conexión se guardan localmente. La sincronización automática no está activada."],
  "WORKSPACE": ["SPAȚIU DE LUCRU","ESPACIO DE TRABAJO"],
  "Unable to load from In360View. Check your connection and account access.": ["Datele nu au putut fi încărcate din In360View. Verifică conexiunea și accesul la cont.","No se pudieron cargar los datos de In360View. Comprueba tu conexión y el acceso a tu cuenta."],
  "complete": ["finalizate","completado"],
  "draft": ["în lucru","borrador"],
  "completed": ["finalizat","completado"],
  "signed": ["semnat","firmado"],
  "Open report at": ["Deschide raportul de la","Abrir informe de"],
  "Report details": ["Detalii raport","Detalles del informe"],
  "Back to inspection": ["Înapoi la inspecție","Volver a la inspección"],
  "Signed report — read only": ["Raport semnat — nu mai poate fi modificat","Informe firmado — solo lectura"],
  "summary": ["Rezumat","Resumen"],
  "meters": ["Contoare","Contadores"],
  "keys": ["Chei","Llaves"],
  "alarms": ["Alarme","Alarmas"],
  "yes": ["Da","Sí"],
  "no": ["Nu","No"],
  "working": ["Funcțional","Funciona"],
  "not_working": ["Nefuncțional","No funciona"],
  "missing": ["Lipsește","Ausente"],
  "not_tested": ["Netestat","No comprobado"],
  "General observations": ["Observații generale","Observaciones generales"],
  "Tenant present?": ["Chiriașul este prezent?","¿Está presente el inquilino?"],
  "Only if the tenant is present may you request an optional signature. You can complete and email the report without it.": ["Poți solicita semnătura opțională numai dacă chiriașul este prezent. Poți finaliza și trimite raportul fără aceasta.","Solo puedes solicitar una firma opcional si el inquilino está presente. Puedes completar y enviar el informe sin ella."],
  "Weather (optional)": ["Vreme (opțional)","Tiempo (opcional)"],
  "Summary": ["Rezumat","Resumen"],
  "Maintenance issues": ["Probleme de întreținere","Problemas de mantenimiento"],
  "Tenant observations": ["Observațiile chiriașului","Observaciones del inquilino"],
  "Save inspection details": ["Salvează detaliile inspecției","Guardar detalles de la inspección"],
  "Meter readings": ["Indexurile contoarelor","Lecturas de contadores"],
  "Save readings before adding evidence photographs.": ["Salvează indexurile înainte de a adăuga fotografii.","Guarda las lecturas antes de añadir fotografías."],
  "Meter type": ["Tip contor","Tipo de contador"],
  "Serial number": ["Număr de serie","Número de serie"],
  "Reading": ["Index","Lectura"],
  "Location": ["Locație","Ubicación"],
  "Notes": ["Observații","Notas"],
  "Photograph meter": ["Fotografiază contorul","Fotografiar contador"],
  "Remove row": ["Elimină rândul","Eliminar fila"],
  "Add meter": ["Adaugă contor","Añadir contador"],
  "Save meters": ["Salvează contoarele","Guardar contadores"],
  "Keys & access": ["Chei și acces","Llaves y acceso"],
  "Record quantities and save before adding photographs.": ["Înregistrează cantitățile și salvează înainte de a adăuga fotografii.","Registra las cantidades y guarda antes de añadir fotografías."],
  "Description": ["Descriere","Descripción"],
  "Quantity": ["Cantitate","Cantidad"],
  "Photograph keys": ["Fotografiază cheile","Fotografiar llaves"],
  "Add keys": ["Adaugă chei","Añadir llaves"],
  "Save keys": ["Salvează cheile","Guardar llaves"],
  "Safety checks": ["Verificări de siguranță","Comprobaciones de seguridad"],
  "Only record tests actually performed.": ["Înregistrează doar testele efectuate.","Registra únicamente las pruebas realizadas."],
  "Alarm type": ["Tip alarmă","Tipo de alarma"],
  "Photograph alarm": ["Fotografiază alarma","Fotografiar alarma"],
  "Add alarm": ["Adaugă alarmă","Añadir alarma"],
  "Save alarms": ["Salvează alarmele","Guardar alarmas"],
  "Clear text": ["Șterge textul","Borrar texto"],
  "Clear": ["Șterge","Borrar"],
  "Preview & delivery": ["Previzualizare și trimitere","Vista previa y entrega"],
  "Signatures & delivery": ["Semnături și trimitere","Firmas y entrega"],
  "Mark inspection complete": ["Finalizează inspecția","Marcar inspección como completada"],
  "Optional tenant signature": ["Semnătura chiriașului (opțională)","Firma opcional del inquilino"],
  "01   Signatures": ["01   Semnături","01   Firmas"],
  "clerk": ["Inspector","Inspector"],
  "tenant": ["Chiriaș","Inquilino"],
  "Signer's full name": ["Numele complet al semnatarului","Nombre completo del firmante"],
  "Signer email (optional)": ["Adresa de e-mail a semnatarului (opțional)","Correo del firmante (opcional)"],
  "Declaration accepted ✓": ["Declarație acceptată ✓","Declaración aceptada ✓"],
  "Accept declaration": ["Acceptă declarația","Aceptar declaración"],
  "Clear signature": ["Șterge semnătura","Borrar firma"],
  "Save signature": ["Salvează semnătura","Guardar firma"],
  "Skip this section if the tenant does not wish to sign.": ["Omite această secțiune dacă chiriașul nu dorește să semneze.","Omite esta sección si el inquilino no desea firmar."],
  "Tenant review link": ["Link pentru confirmarea raportului de către chiriaș","Enlace de revisión del inquilino"],
  "Retry tenant review status": ["Verifică din nou stadiul confirmării","Volver a consultar el estado de revisión"],
  "Tenant email": ["E-mail chiriaș","Correo del inquilino"],
  "Tenant review awaiting response.": ["Se așteaptă răspunsul chiriașului.","Pendiente de respuesta del inquilino."],
  "Send tenant signing link": ["Trimite linkul de semnare chiriașului","Enviar enlace de firma al inquilino"],
  "Share private signing link": ["Trimite linkul privat de semnare","Compartir enlace privado de firma"],
  "Review comment": ["Comentariu de verificare","Comentario de revisión"],
  "Accept observation": ["Acceptă observația","Aceptar observación"],
  "Do not accept": ["Nu accepta","No aceptar"],
  "Report document": ["Raport PDF","Documento del informe"],
  "Generate & preview PDF": ["Generează și consultă PDF-ul","Generar y previsualizar PDF"],
  "Download / share PDF": ["Descarcă / trimite PDF-ul","Descargar / compartir PDF"],
  "Preview is available before finalisation, including with only the clerk signature. Original photographs remain unchanged.": ["Previzualizarea este disponibilă înainte de finalizare, inclusiv doar cu semnătura inspectorului. Fotografiile originale rămân neschimbate.","La vista previa está disponible antes de finalizar, incluso solo con la firma del inspector. Las fotografías originales no cambian."],
  "Lock completed inspection (optional)": ["Blochează inspecția finalizată (opțional)","Bloquear inspección completada (opcional)"],
  "Finalise inventory only": ["Finalizează doar inventarul","Finalizar solo inventario"],
  "Finalise both signatures": ["Finalizează ambele semnături","Finalizar ambas firmas"],
  "Client distribution": ["Distribuire către clienți","Distribución a clientes"],
  "Change client": ["Schimbă clientul","Cambiar cliente"],
  "Choose designated client": ["Alege clientul desemnat","Elegir cliente designado"],
  "Published to this client": ["Publicat pentru acest client","Publicado para este cliente"],
  "Publish final PDF": ["Publică PDF-ul final","Publicar PDF final"],
  "Finalise and lock the report before publishing.": ["Finalizează și blochează raportul înainte de publicare.","Finaliza y bloquea el informe antes de publicarlo."],
  "Revoke publication": ["Revocă publicarea","Revocar publicación"],
  "Email delivery": ["Trimitere prin e-mail","Envío por correo"],
  "Recipient email(s)": ["Adresele de e-mail ale destinatarilor","Correo(s) del destinatario"],
  "Subject (optional)": ["Subiect (opțional)","Asunto (opcional)"],
  "Message (optional)": ["Mesaj (opțional)","Mensaje (opcional)"],
  "Use landlord email": ["Folosește e-mailul proprietarului","Usar correo del propietario"],
  "Use tenant email": ["Folosește e-mailul chiriașului","Usar correo del inquilino"],
  "Send inspection report": ["Trimite raportul de inspecție","Enviar informe de inspección"],
  "Send final inventory report": ["Trimite inventarul final","Enviar inventario final"],
  "Send final signed report": ["Trimite raportul final semnat","Enviar informe final firmado"],
  "Send clerk-signed copy (tenant unsigned)": ["Trimite copia semnată de inspector (fără semnătura chiriașului)","Enviar copia firmada por el inspector (sin firma del inquilino)"],
  "Delivery history": ["Istoricul trimiterilor","Historial de envíos"],
  "No deliveries recorded.": ["Nu au fost înregistrate trimiteri.","No hay envíos registrados."]
};
export function resolveLanguage(value:string|undefined):Language {const s=(value??"").toLowerCase().split(/[-_]/)[0];return s==="ro"||s==="es"?s:"en";}
function systemLanguage():Language {
 try {
  const settings=NativeModules.SettingsManager?.settings;
  const locale=Platform.OS==="ios"?(settings?.AppleLanguages?.[0]??settings?.AppleLocale):Platform.OS==="android"?NativeModules.I18nManager?.localeIdentifier:undefined;
  return resolveLanguage(locale??Intl.DateTimeFormat().resolvedOptions().locale);
 } catch {return "en";}
}
const valid=(v:unknown):v is Preference=>v==="system"||v==="en"||v==="ro"||v==="es";
const Context=createContext<{language:Language;ready:boolean;preference:Preference;setPreference:(p:Preference)=>void;t:(s:string)=>string}>({language:"en",ready:false,preference:"system",setPreference:()=>{},t:s=>s});
async function load(){return Platform.OS==="web"?globalThis.localStorage?.getItem(KEY):SecureStore.getItemAsync(KEY);}
async function save(p:Preference){if(Platform.OS==="web")globalThis.localStorage?.setItem(KEY,p);else await SecureStore.setItemAsync(KEY,p);}
export function LanguageProvider({children}:{children:ReactNode}){
 const [preference,P]=useState<Preference>("system"),[system,S]=useState<Language>(()=>MOBILE_LANGUAGE_SWITCHING?systemLanguage():"en"),[ready,setReady]=useState(false);const changed=useRef(false),writes=useRef(Promise.resolve());
 useEffect(()=>{if(!MOBILE_LANGUAGE_SWITCHING){setReady(true);return;}let alive=true;void load().then(v=>{if(alive&&!changed.current&&valid(v))P(v);}).catch(()=>{}).finally(()=>{if(alive)setReady(true);});const sub=AppState.addEventListener("change",s=>{if(s==="active")S(systemLanguage());});return()=>{alive=false;sub.remove();};},[]);
 const setPreference=useCallback((p:Preference)=>{if(!MOBILE_LANGUAGE_SWITCHING)return;changed.current=true;P(p);if(p==="system")S(systemLanguage());writes.current=writes.current.then(()=>save(p)).catch(()=>{});},[]);
 const language=MOBILE_LANGUAGE_SWITCHING?(preference==="system"?system:preference):"en";
 const t=useCallback((s:string)=>language==="en"?s:copy[s]?.[language==="ro"?0:1]??s,[language]);
 return <Context.Provider value={{language,ready,preference,setPreference,t}}>{children}</Context.Provider>;
}
export const useLanguage=()=>useContext(Context);

