import type { VisionLabel } from "./guru-photo-match";

type Room = {id:string;name:string};
type RoomCategory = "kitchen"|"bathroom"|"wc"|"bedroom"|"living"|"entrance"|"utility"|"exterior"|"dining"|"open";
const normalise = (s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const word = (s:string,re:RegExp)=>re.test(normalise(s));
const nameCategory = (s:string):RoomCategory|null=>{
  if(word(s,/\b(open plan|kitchen living|kitchen lounge|kitchen diner|kitchen dining)\b/))return "open";
  if(word(s,/\b(en suite|ensuite|bathroom|shower room|wet room)\b/))return "bathroom";
  if(word(s,/\b(wc|toilet|cloakroom|lavatory)\b/))return "wc";
  if(word(s,/\b(bedrooms?|guest room|nursery)\b/))return "bedroom";
  if(word(s,/\b(utility|laundry)\b/))return "utility";
  if(word(s,/\b(kitchen|kitchens)\b/))return "kitchen";
  if(word(s,/\b(living|lounge|reception|sitting room)\b/))return "living";
  if(word(s,/\b(dining room|dining)\b/))return "dining";
  if(word(s,/\b(hall|hallway|entrance|landing|stairs|staircase|entryway|foyer)\b/))return "entrance";
  if(word(s,/\b(exterior|outside|garden|patio|balcony|communal|driveway|yard|front elevation)\b/))return "exterior";
  return null;
};
// Each row is a different clue. Synonyms for the same object cannot vote twice.
// A door, sink, carpet, window or wall by itself cannot identify a room.
const featureRules:Partial<Record<RoomCategory,readonly RegExp[]>>={
 kitchen:[/\b(oven|cooktop|hob|cooking range|stove)\b/,/\b(kitchen cabinet|kitchen cupboard|range hood|extractor hood)\b/,/\b(fridge|refrigerator|dishwasher|kitchen island)\b/],
 bathroom:[/\b(bathtub|bath tub|shower|shower screen)\b/,/\b(toilet|wc|cistern)\b/,/\b(bathroom vanity|bathroom sink|washbasin)\b/],
 bedroom:[/\b(bed|mattress|headboard)\b/,/\b(bedside table|nightstand|bedside cabinet)\b/],
 living:[/\b(sofa|couch|sectional sofa)\b/,/\b(coffee table|television stand|tv stand|entertainment center)\b/],
 utility:[/\b(washing machine|clothes washer)\b/,/\b(tumble dryer|clothes dryer|laundry basket)\b/],
 exterior:[/\b(facade|house exterior|building exterior)\b/,/\b(garden|lawn|driveway|outdoor patio)\b/],
};
function explicitScene(label:string):RoomCategory|null {
  const s=normalise(label);
  if(/\b(open plan kitchen|open plan living|kitchen living room|kitchen dining room)\b/.test(s))return "open";
  if(/^(kitchen|kitchen interior|domestic kitchen)$/.test(s))return "kitchen";
  if(/^(bathroom|restroom|bathroom interior|shower room)$/.test(s))return "bathroom";
  if(/^(bedroom|bedroom interior)$/.test(s))return "bedroom";
  if(/^(living room|sitting room|lounge|living room interior)$/.test(s))return "living";
  if(/^(hallway|entrance hall|entryway|foyer|landing)$/.test(s))return "entrance";
  if(/^(laundry room|utility room)$/.test(s))return "utility";
  if(/^(dining room|dining room interior)$/.test(s))return "dining";
  if(/^(building exterior|house exterior|front yard|backyard|garden scene)$/.test(s))return "exterior";
  return null;
}

export function suggestPhotoRoom(labels:readonly VisionLabel[],rooms:readonly Room[]) {
  const full=labels.filter(l=>(!l.view||l.view==="full")&&Number.isFinite(l.confidence)&&l.confidence>=.44&&l.confidence<=1);
  const scores=new Map<RoomCategory,number>();
  for(const l of full){
    const scene=explicitScene(l.label);
    if(scene&&l.confidence>=.64)scores.set(scene,Math.max(scores.get(scene)??0,l.confidence));
  }
  for(const [kind,rules] of Object.entries(featureRules) as [RoomCategory,readonly RegExp[]][]){
    const strengths=rules.map(re=>Math.max(0,...full.filter(l=>word(l.label,re)).map(l=>l.confidence))).filter(n=>n>=.49).sort((a,b)=>b-a);
    if(strengths.length>=2&&strengths[0]>=.69)scores.set(kind,Math.max(scores.get(kind)??0,.55+.19*strengths[0]+.18*strengths[1]));
  }
  const ranked=[...scores].sort((a,b)=>b[1]-a[1]);
  const top=ranked[0];
  if(!top)return {room:null,candidates:[] as Room[],reason:"unclear" as const};
  const permitted=(k:RoomCategory,r:Room)=>nameCategory(r.name)===k || (k==="bathroom"&&nameCategory(r.name)==="wc") || (["living","dining","kitchen"].includes(k)&&nameCategory(r.name)==="open");
  const credible=ranked.filter(([,sc])=>sc>=.64&&sc>=top[1]-.17);
  const candidates=rooms.filter(r=>credible.some(([k])=>permitted(k,r)));
  if(top[1]<.72||credible.length>1||candidates.length!==1)return {room:null,candidates,reason:candidates.length?"ambiguous" as const:"not-in-report" as const};
  // Kitchen/living labels or a toilet do not establish an open-plan room or separate WC.
  if(nameCategory(candidates[0].name)!==top[0])return {room:null,candidates,reason:"ambiguous" as const};
  return {room:candidates[0],candidates,reason:"suggested" as const};
}

type RoomWithItems = Room & {items:readonly {id:string}[]};
export function photoDestination(rooms:readonly RoomWithItems[],roomId:string|undefined,itemId:string|null|undefined) {
  const room=rooms.find(r=>r.id===roomId);
  if(!room||itemId===undefined||(itemId!==null&&!room.items.some(i=>i.id===itemId)))return null;
  return {roomId:room.id,itemId};
}
