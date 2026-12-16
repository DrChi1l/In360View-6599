import { PUBLIC_UK_ONLY } from "./public-market";
type LocalCopy = {name:string; context:string; esContext:string};
export const locations:Record<string,LocalCopy>={
 cluj:{name:"Cluj",context:"We provide property inventory and inspection services throughout Cluj County, Romania, subject to local availability. Contact us with the full address for a quote in RON.",esContext:"Ofrecemos inventarios e inspecciones en el condado de Cluj, Rumanía, según disponibilidad. Contacte con nosotros para obtener un presupuesto en RON."},
 valencia:{name:"Valencia, España / Spain",context:"We carry out rental property inventories and inspections in the Valencia area, including Sagunto / Puerto de Sagunto, Puçol and Massamagrell. Confirm your address and availability when booking.",esContext:"Realizamos inventarios e inspecciones de viviendas de alquiler en la provincia de Valencia, incluidas las zonas de Sagunto / Puerto de Sagunto, Puçol y Massamagrell. Consulte la disponibilidad indicando la dirección del inmueble."},
 ealing:{name:"Ealing",context:"For flats and houses across the Ealing area, coordinate handovers with your letting agent and document the property's condition at the start and end of the tenancy.",esContext:"Para pisos y casas del zona de Ealing, coordine la entrega de llaves con su agencia y documente el estado al inicio y al final del alquiler."},
 greenford:{name:"Greenford",context:"For Greenford rental properties, request a visit around your key collection and move-in arrangements. Our Ealing rates apply to eligible addresses.",esContext:"Para inmuebles de alquiler en Greenford, reserve la visita según la entrega de llaves y la mudanza. Las tarifas de Ealing se aplican a direcciones elegibles."},
 "high-wycombe":{name:"High Wycombe",context:"For High Wycombe and nearby Buckinghamshire rental properties, arrange check-ins, check-outs and periodic visits with clear access instructions for the clerk.",esContext:"Para alquileres en High Wycombe y zonas cercanas de Buckinghamshire, organice inventarios e inspecciones periódicas con instrucciones claras de acceso."},
 slough:{name:"Slough",context:"For Slough rental flats and houses, our Berkshire rates give landlords and agents a clear starting point when planning tenancy handovers. Confirm parking and key arrangements when booking.",esContext:"Para pisos y casas de Slough, las tarifas de Berkshire ayudan a planificar la entrega del inmueble. Confirme el aparcamiento y la recogida de llaves al reservar."},
 buckinghamshire:{name:"Buckinghamshire",context:"From High Wycombe to surrounding towns, request a property visit with the full postcode so we can confirm coverage and travel requirements before attending.",esContext:"Desde High Wycombe hasta localidades cercanas, indique el código postal completo para confirmar la cobertura y los desplazamientos antes de la visita."},
 berkshire:{name:"Berkshire",context:"For rental portfolios in Slough and the wider Berkshire area, enquire about recurring mid-term inspections and coordinated check-in/check-out bookings.",esContext:"Para carteras de alquiler en Slough y el resto de Berkshire, consulte inspecciones periódicas y reservas coordinadas de entrada y salida."},
};
export const sampleReports=[{id:"check-in",en:"Check-in inventory",es:"Inventario de entrada"},{id:"check-out",en:"Check-out inventory",es:"Inventario de salida"},{id:"mid-term",en:"Mid-term inspection",es:"Inspección intermedia"},{id:"inventory-only",en:"Inventory Only",es:"Solo inventario"}] as const;

// Town-level marketing tags only; the regional pricing bands remain unchanged.
export const coverageTowns=[["Ealing","ealing"],["Acton","ealing"],["Greenford","greenford"],["Hanwell","ealing"],["Northolt","ealing"],["Perivale","ealing"],["Southall","ealing"],["High Wycombe","high-wycombe"],["Amersham","buckinghamshire"],["Beaconsfield","buckinghamshire"],["Chesham","buckinghamshire"],["Marlow","buckinghamshire"],["Gerrards Cross","buckinghamshire"],["Slough","slough"],["Maidenhead","berkshire"],["Windsor","berkshire"],["Reading","berkshire"],["Bracknell","berkshire"],["Wokingham","berkshire"],["Sagunto / Puerto de Sagunto","valencia"],["Puçol","valencia"],["Massamagrell","valencia"],["Cluj","cluj"]] as const;

export function coverageTownSlug(name:string){return name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");}
export function coverageRegion(area?:string){return coverageTowns.find(([name])=>coverageTownSlug(name)===area)?.[1]??area;}
export function isSpanishCoverage(area?:string){return coverageRegion(area)==="valencia";}
export function coveragePricingArea(area?:string):"ealing"|"bucks"|"berks"{const r=coverageRegion(area);return r==="high-wycombe"||r==="buckinghamshire"?"bucks":r==="slough"||r==="berkshire"?"berks":"ealing";}
export function coverageSpainArea(area?:string):"sagunto"|"pucol"|"massamagrell"{return area==="pucol"||area==="massamagrell"?area:"sagunto";}
for(const [name] of coverageTowns){const slug=coverageTownSlug(name);if(!locations[slug])locations[slug]={name,context:"Arrange an inventory or inspection in "+name+". Provide your full property address and preferred date to confirm availability.",esContext:"Solicite un inventario o una inspección en "+name+". Indique la dirección completa y la fecha preferida para confirmar la disponibilidad."};}
// Allow only the market’s known UK regions in the public UK launch.
const ukCoverageRegions=new Set(["ealing","greenford","high-wycombe","slough","buckinghamshire","berkshire"]);
export function isPublicCoverageArea(area:string):boolean{
 const region=coverageRegion(area);
 return Object.prototype.hasOwnProperty.call(locations,area)&&(!PUBLIC_UK_ONLY||!!region&&ukCoverageRegions.has(region));
}
export const publicCoverageTowns=coverageTowns.filter(([name])=>isPublicCoverageArea(coverageTownSlug(name)));
export const publicPaths=["/","/prices","/sample-reports","/letting-agents","/landlords","/inventory-clerks","/technology","/areas","/about","/contact",...Object.keys(locations).filter(isPublicCoverageArea).map(k=>"/areas/"+k)];
