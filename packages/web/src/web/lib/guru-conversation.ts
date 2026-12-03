import { FAQ,findGuruFAQ } from "./guru-faq";
type Language=keyof typeof FAQ;
export type GuruAction="prices"|"book"|"bookings"|"contact";
export type GuruReply={text:string;actions:GuruAction[]};
const replies={
 en:{
  greeting:"Hi! I'm Guru, your In360View guide. How can I help you today?",
  thanks:"You're very welcome. I'm here if you need anything else.",
  unknown:"I’m not sure I have the right answer for that yet. Our team can help with anything beyond my current service guide.",
  answers:[
   "We provide standalone inventories, check-in and check-out inventories and mid-term inspections in the United Kingdom and Spain. We are based in the UK. What would you like to arrange?",
   "It depends on your property's size and location. Choose the country in our price calculator to see the rates in pounds or euros before requesting a booking.",
   "I can point you in the right direction. Choose your preferred inspection date and enter the property details. Our team will confirm the appointment by email.",
   "You can track your inspection through My bookings or the private link in your confirmation email. I can't see your personal booking details here.",
   "A check-out documents the condition of the property at the end of the tenancy, using the original check-in report for comparison where available."
  ]
 },
 es:{
  greeting:"¡Hola! Soy Guru, su guía de In360View. ¿En qué puedo ayudarle?",
  thanks:"De nada. Estoy aquí si necesita algo más.",
  unknown:"Aún no tengo una respuesta fiable para esa pregunta. Nuestro equipo puede ayudarle con las consultas que van más allá de mi guía de servicios.",
  answers:[
   "Realizamos inventarios sin entrega de llaves, inventarios de entrada y salida e inspecciones periódicas en el Reino Unido y España. Nuestra sede está en el Reino Unido. ¿Qué servicio necesita?",
   "Depende del tamaño y la ubicación del inmueble. Seleccione el país del inmueble en nuestra calculadora para consultar las tarifas en libras o euros antes de solicitar una reserva.",
   "Elija la fecha de inspección e introduzca los datos del inmueble. Nuestro equipo confirmará la cita por correo electrónico.",
   "Puede consultar su inspección en Mis reservas o mediante el enlace privado de su correo de confirmación. No tengo acceso a sus datos personales de reserva.",
   "Un inventario de salida documenta el estado del inmueble al final del alquiler, comparándolo con el inventario de entrada cuando esté disponible."
  ]
 }
} as const;
const actions:GuruAction[][]=[["book"],["prices"],["book"],["bookings"],["book"]];
export function guruReply(question:string,lang:Language,knownIndex?:number):GuruReply{
 const copy=replies[lang];
 const normalized=question.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[!?.¡¿]+/g,"").trim();
 if(knownIndex===undefined){
  if((lang==="en"?/^(hi|hello|hey|good morning|good afternoon|good evening)( guru)?$/:/^(hola|buenos dias|buenas tardes|buenas noches)( guru)?$/).test(normalized))return {text:copy.greeting,actions:[]};
  if((lang==="en"?/^(thank you|thanks|many thanks)( guru| very much)?$/:/^(gracias|muchas gracias)( guru)?$/).test(normalized))return {text:copy.thanks,actions:[]};
 }
 const matches=knownIndex===undefined?findGuruFAQ(question,lang):Number.isInteger(knownIndex)&&knownIndex>=0&&knownIndex<FAQ[lang].length?[knownIndex]:[];
 if(!matches.length)return {text:copy.unknown,actions:["contact"]};
 return {text:matches.map(i=>copy.answers[i]).join("\n\n"),actions:[...new Set(matches.flatMap(i=>actions[i]))]};
}
