import {ChevronDown} from "lucide-react";
import {Link} from "wouter";
import {useLang} from "../lib/i18n";
const questions=[
  [
    "What is a property inventory?",
    "A dated written and photographic record of the accessible rooms, fixtures, fittings, contents, condition and cleanliness of a rental property. It gives landlords and tenants a shared starting point, including in unfurnished properties.",
    "¿Qué es un inventario de vivienda?",
    "Un registro fechado, escrito y fotográfico de las estancias accesibles, instalaciones, mobiliario, estado y limpieza. Sirve de referencia para ambas partes, incluso en viviendas sin amueblar."
  ],
  [
    "Why is an inventory important?",
    "A reliable starting record helps distinguish pre-existing defects from changes during the tenancy. It protects both parties from misunderstandings and supports evidence-based discussions about the deposit. It does not guarantee the outcome of a dispute.",
    "¿Por qué es importante un inventario?",
    "Permite distinguir daños previos de cambios durante el alquiler, evita malentendidos y facilita la resolución de desacuerdos sobre la fianza. No garantiza el resultado de una disputa."
  ],
  [
    "Can a landlord claim from a deposit without an inventory in England?",
    "A claim may still be possible, but proving that condition deteriorated beyond normal wear can be much harder without reliable starting evidence. Other relevant evidence may be considered.",
    "¿Puede un propietario reclamar parte de la fianza sin inventario en Inglaterra?",
    "Es posible, pero demostrar un deterioro superior al desgaste normal puede resultar más difícil sin pruebas fiables del estado inicial. Pueden valorarse otras pruebas pertinentes."
  ],
  [
    "What is the difference between check-in, check-out and inventory only?",
    "Inventory only records the property as observed without documenting a tenant handover. Check-in records the starting condition and handover details where applicable. Check-out records the end condition and compares it with the earlier evidence where available.",
    "¿En qué se diferencian el inventario, la entrada y la salida?",
    "El inventario independiente registra el estado sin documentar la entrega al inquilino. La entrada registra el estado inicial y los datos de entrega pertinentes. La salida compara el estado final con las pruebas anteriores disponibles."
  ],
  [
    "How can an inventory help with a deposit dispute?",
    "In England, a party claiming a deduction must support it with evidence. Reports, dated photographs, correspondence and relevant costs can help establish what changed and justify a claim. The deposit scheme decides disputed deductions, not the clerk.",
    "¿Cómo ayuda un inventario en una disputa sobre la fianza en Inglaterra?",
    "Quien reclama una deducción debe aportar pruebas. Los informes, fotografías fechadas, comunicaciones y costes pertinentes ayudan a justificarla. El servicio de resolución de disputas decide las deducciones controvertidas."
  ],
  [
    "What is fair wear and tear?",
    "Normal deterioration through reasonable use and time. Age, quality, original condition, length of occupation and number of occupants matter. Replacing a worn old item with a new one at the tenant's full expense is not automatically justified.",
    "¿Qué es el desgaste normal?",
    "El deterioro ordinario por el uso razonable y el paso del tiempo. Se valoran la antigüedad, calidad, estado inicial, duración y ocupantes. No se justifica automáticamente cobrar al inquilino el coste íntegro de un elemento nuevo."
  ],
  [
    "Can tenants add comments or challenge a report?",
    "Tenants should review their report and promptly raise inaccuracies or missing information. Keep dated photographs and correspondence. Digital review and observations are available where enabled by the report provider.",
    "¿Puede el inquilino comentar o cuestionar un informe?",
    "Debe revisar el informe y comunicar pronto los errores u omisiones. Conserve fotografías fechadas y comunicaciones. La revisión digital está disponible cuando el proveedor la activa."
  ],
  [
    "Why arrange mid-term inspections?",
    "A periodic visit can identify visible maintenance issues, changes in condition and concerns during the tenancy. It is not a full inventory or safety assessment. Agree an appropriate frequency and arrange lawful access with the occupant.",
    "¿Para qué sirven las inspecciones periódicas?",
    "Ayudan a detectar necesidades visibles de mantenimiento y cambios de estado durante el alquiler. No sustituyen un inventario completo ni una evaluación de seguridad. Acuerde la frecuencia y el acceso conforme a la normativa aplicable."
  ],
  [
    "Do tenants have to pay for professional cleaning in England?",
    "A landlord cannot routinely require a tenant to pay a cleaning fee. The initial standard of cleanliness and end-of-tenancy evidence matter when considering a justified deduction. Fair wear and tear must be allowed for when assessing condition.",
    "¿Debe el inquilino pagar una limpieza profesional en Inglaterra?",
    "No se puede exigir de forma rutinaria una tarifa de limpieza. El estándar inicial y las pruebas finales son relevantes para valorar una deducción justificada. Debe tenerse en cuenta el desgaste normal al evaluar el estado."
  ],
  [
    "Are photographs enough on their own?",
    "Photographs are strongest when dated and tied to clear written observations. New In360View PDFs with photographic evidence include private gallery links to inspect the stored images in detail. Share these only with authorised recipients.",
    "¿Bastan las fotografías por sí solas?",
    "Son más útiles cuando están fechadas y vinculadas a observaciones claras. Los nuevos PDF de In360View con fotografías incluyen enlaces privados para consultar las imágenes almacenadas. Compártalos solo con destinatarios autorizados."
  ],
  [
    "How should I prepare for an inspection?",
    "Arrange keys, safe access and relevant meter access. Provide the earlier inventory for a check-out, complete moving and cleaning preparations where possible, and inform the clerk of any access limitations.",
    "¿Cómo preparo una inspección?",
    "Organice las llaves y el acceso seguro, incluidos los contadores pertinentes. Facilite el inventario anterior para una salida, complete los preparativos de mudanza y limpieza e informe de limitaciones de acceso."
  ],
  [
    "Does an inventory replace safety certificates?",
    "No. Inventories document visual observations and any expressly recorded limited checks; they do not replace required gas, electrical, energy performance or other specialist assessments.",
    "¿Sustituye un inventario los certificados de seguridad?",
    "No. Registra observaciones visuales y comprobaciones limitadas expresamente indicadas; no sustituye las evaluaciones exigidas de gas, electricidad, eficiencia energética u otras."
  ]
];
const romanianQuestions=[["Ce este un inventar al locuinței?","Un raport scris, însoțit de fotografii datate, care consemnează starea încăperilor, inventarul bunurilor, dotările și nivelul de curățenie. Poate însoți procesul-verbal de predare-primire și servește drept referință pentru proprietar și chiriaș."],["De ce este important inventarul?","Un raport inițial clar ajută la identificarea modificărilor apărute în timpul închirierii și reduce riscul neînțelegerilor privind garanția."],["Poate proprietarul solicita rețineri din garanție fără inventar în Anglia?","Da, în anumite situații, însă fără dovezi inițiale este mai dificil să demonstreze deteriorări peste uzura normală."],["Care este diferența dintre inventarierea independentă, predare și restituire?","Inventarierea independentă consemnează starea locuinței fără predarea către chiriaș. Raportul de predare documentează starea inițială, iar raportul de restituire consemnează starea finală și o compară cu dovezile anterioare, dacă există."],["Cum ajută inventarul într-un litigiu privind garanția în Anglia?","Rapoartele, fotografiile datate și celelalte dovezi relevante pot susține o solicitare. Organismul de soluționare a litigiului decide asupra sumelor contestate."],["Ce înseamnă uzură normală?","Deteriorarea firească rezultată din utilizarea rezonabilă și trecerea timpului. Contează vechimea, calitatea, starea inițială și durata utilizării."],["Poate chiriașul adăuga observații la raport?","Da, chiriașul ar trebui să verifice raportul și să semnaleze prompt eventualele erori sau omisiuni. Funcția de verificare digitală este disponibilă acolo unde a fost activată."],["De ce sunt utile inspecțiile periodice?","Ajută la identificarea problemelor vizibile de întreținere și a modificărilor stării locuinței. Accesul se stabilește cu ocupantul, conform legislației aplicabile."],["Trebuie chiriașul să plătească pentru curățenie profesională în Anglia?","Nu se poate impune automat o taxă de curățenie. La evaluarea unei rețineri justificate contează starea inițială, dovezile finale și uzura normală."],["Sunt suficiente doar fotografiile?","Fotografiile datate sunt mai utile când sunt însoțite de observații scrise clare. Linkurile private către fotografii se distribuie numai persoanelor autorizate."],["Cum mă pregătesc pentru inspecție?","Asigură accesul la locuință, chei și contoare. Pentru restituire, pune la dispoziție raportul inițial și informează inspectorul despre eventualele limitări de acces."],["Inventarul înlocuiește certificatele de siguranță?","Nu. Raportul consemnează observații vizuale și verificări limitate, fără a înlocui evaluările de specialitate obligatorii."]];
const sources=[["Tenancy Deposit Scheme — understanding inventories","https://www.tenancydepositscheme.com/article/Understanding-property-inventories-check-in-and-check-out"],["Tenancy Deposit Scheme — evidence for disputes","https://www.tenancydepositscheme.com/article/What-evidence-should-I-submit-agent"],["Tenancy Deposit Scheme — fair wear and tear","https://www.tenancydepositscheme.com/article/Ask-TDS-What-is-fair-wear-and-tear-in-a-rental-property"],["Deposit Protection Service — dispute resolution","https://www.depositprotection.com/claims-and-disputes/the-dispute-resolution-process"],["GOV.UK — tenancy fees","https://www.gov.uk/guidance/fees-you-can-charge-as-part-of-a-tenancy"],["GOV.UK — deposit disputes","https://www.gov.uk/tenancy-deposit-protection/disputes-and-problems"]];
export function InventoryFAQ(){const {lang,language}=useLang(),es=lang==="es",ro=language==="ro";return <section id="faq" className="scroll-mt-24 border-t border-ink-100 bg-white px-5 py-16 sm:py-20"><div className="mx-auto max-w-4xl"><p className="text-xs font-semibold uppercase tracking-[.16em] text-brand-800">{ro?"Ghid de inventariere":es?"Guía de inventarios":"Your inventory guide"}</p><h2 className="mt-3 text-3xl font-semibold leading-tight text-brand-900 sm:text-4xl">{ro?"Întrebări frecvente despre inventarierea locuințelor":es?"Preguntas frecuentes sobre inventarios":"Frequently asked questions about property inventories"}</h2><p className="mt-3 text-sm leading-relaxed text-ink-700">{ro?"Informații utile pentru proprietari, agenții și chiriași. Răspunsurile juridice se referă la Anglia acolo unde este precizat.":es?"Información práctica para propietarios, agencias e inquilinos. Las respuestas legales se refieren a Inglaterra cuando se indica.":"Practical guidance for landlords, letting agents and tenants. Legal answers refer to England where stated."}</p><div className="mt-7 divide-y divide-ink-100 rounded-xl border border-ink-100">{questions.map((row,i)=>{const q=ro?romanianQuestions[i][0]:row[es?2:0],a=ro?romanianQuestions[i][1]:row[es?3:1];return <details key={q} className="group px-5 py-4"><summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-4 font-semibold text-brand-900 [&::-webkit-details-marker]:hidden">{q}<ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180"/></summary><p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-700">{a}</p></details>;})}</div><details className="mt-6 text-xs leading-relaxed text-ink-600"><summary className="cursor-pointer font-semibold">{ro?"Surse și îndrumări oficiale (în engleză)":es?"Fuentes de consulta (en inglés)":"Further reading and official guidance"}</summary><ul className="mt-2 space-y-2">{sources.map(([name,url])=><li key={url}><a className="underline underline-offset-2 text-brand-800" href={url} target="_blank" rel="noopener noreferrer">{name}</a></li>)}</ul></details><p className="mt-3 text-xs text-ink-500">{ro?"Informații generale, nu consultanță juridică.":es?"Información general, no asesoramiento jurídico.":"General guidance, not legal advice."}</p><Link href="/prices" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-brand-800 px-5 text-sm font-semibold text-white">{ro?"Consultă tarifele pentru inspecții":es?"Consultar precios":"Explore inspection prices"}</Link></div></section>;}
