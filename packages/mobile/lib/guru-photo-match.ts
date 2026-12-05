// UK inventory taxonomy. Rules are guidance, not a trained property-specific model.
// Match observed labels only to the actual saved items of the selected room.
export type VisionLabel={label:string;confidence:number;view?:"full"|"centre"|"detail"};
export type PhotoItem={id:string;name:string};
type Rule={id:string;item:string[];vision:string[];weak?:string[]};
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
const phrase=(s:string,p:string)=>(" "+s+" ").includes(" "+p+" ");
const rule=(id:string,item:string[],vision:string[],weak:string[]=[]):Rule=>({id,item,vision,weak});
export const inventoryTaxonomy:Rule[]=[
 rule("wall",["wall","walls","wall finish","wall covering","decoration","walls and skirting","rendering"],["wall","walls","wallpaper","painted wall","brick wall","plaster wall"],["plaster","paint"]),
 rule("ceiling",["ceiling","ceilings"],["ceiling","ceiling surface","ceiling plaster"]),
 rule("floor",["floor","flooring","floor covering","carpet","laminate","vinyl","floorboards"],["floor","flooring","carpet","rug","laminate flooring","hardwood floor","wood flooring","parquet","vinyl flooring","floorboard","floor tile"],["tile","wood"]),
 rule("skirting",["skirting","skirting board","baseboard"],["skirting board","baseboard","skirting","floor trim"],["moulding"]),
 rule("door",["door","doors","door frame","door frames","front door","external door","external doors","internal door","door internal","door front"],["door","doors","door frame","doorframe","door handle","doorknob","door knob","door hinge","door lock","door latch","door jamb","door panel","door furniture","door closer","door threshold","letterbox","door chain","door handle plate","sliding door","french door","front door","deadbolt"],["handle","hinge","lock"]),
 rule("window",["window","windows","sill","sills","window frame"],["window","windows","window frame","window sill","windowsill","window latch","window handle","window seal","window restrictor","window hinge","window glazing","double glazing","sash window"],["glass"]),
 rule("covering",["window covering","window coverings","curtain","curtains","blind","blinds"],["curtain","curtains","drape","drapes","window blind","window shade","venetian blind","roller blind","blinds","curtain rail","curtain rod"]),
 rule("lighting",["lighting","light fitting","light fittings","lights","light fixture"],["light fixture","ceiling light","pendant light","chandelier","wall light","light bulb","lightbulb","spotlight","lamp","light fitting","recessed light"]),
 rule("electrics",["socket","sockets","switch","switches","electrical socket","electrical sockets","tv point"],["electrical outlet","power outlet","wall socket","electrical socket","socket outlet","light switch","electrical switch","plug socket","switch plate","power socket","tv aerial socket"]),
 rule("heating",["heating","radiator","radiators"],["radiator","central heating radiator","panel radiator","radiator valve","heater","thermostatic radiator valve"],["heater"]),
 rule("worktop",["worktop","worktops","worksurface","worksurfaces","countertop","countertops","work surface","work surfaces","kitchen worksurfaces"],["countertop","countertops","worktop","worktops","kitchen counter","work surface","counter top"],["counter"]),
 rule("units",["unit","units","cupboard","cupboards","kitchen cupboard","kitchen cupboards","kitchen units","cabinet","cabinets"],["kitchen cabinet","cabinet","cabinetry","cupboard","kitchen cupboard","kitchen unit","cabinet door","cabinet handle","cabinet drawer","kitchen drawer","cupboard door","cupboard handle","cupboard shelf","cabinet hinge"],["drawer","shelf"]),
 rule("sink",["sink","basin","washbasin","wash basin"],["sink","kitchen sink","bathroom sink","washbasin","wash basin","basin","sink drain","sink plug","sink tap","faucet","tap","mixer tap"],["drain","plug"]),
 rule("tiling",["splashback","tiling","tiles","grout"],["splashback","backsplash","wall tile","wall tiles","tiling","grout","ceramic tile"],["tile"]),
 rule("sealant",["sealant","silicone"],["silicone sealant","caulk","caulking","sealant"],["seal"]),
 rule("oven",["oven","ovens"],["oven","wall oven","built in oven","oven door","oven rack","oven grill","oven tray","cooker"],["range","grill"]),
 rule("hob",["hob","hobs","cooktop"],["hob","cooktop","stovetop","gas hob","gas burner","electric hob","induction hob","cooking range","burner"],["stove","range","cooker"]),
 rule("extractor",["extractor","extractor fan","extractor hood","cooker hood"],["extractor fan","extractor hood","range hood","cooker hood","exhaust fan","ventilation fan","hood filter"],["vent","fan"]),
 rule("fridge",["fridge","refrigerator"],["refrigerator","fridge","refrigerator door","refrigerator shelf","fridge shelf","crisper drawer"],["refrigeration"]),
 rule("freezer",["freezer"],["freezer","freezer drawer","freezer compartment"],["refrigeration"]),
 rule("washer",["washing machine","washer"],["washing machine","clothes washer","laundry washer","washing machine drum","washer door"],["washer","drum"]),
 rule("dryer",["tumble dryer","dryer"],["tumble dryer","clothes dryer","laundry dryer","dryer drum"],["dryer","drum"]),
 rule("dishwasher",["dishwasher"],["dishwasher","dishwasher rack","dishwasher basket"]),
 rule("microwave",["microwave"],["microwave","microwave oven"]),
 rule("boiler",["boiler"],["boiler","central heating boiler","water heater","gas boiler"],["heater"]),
 rule("crockery",["crockery","utensils","cutlery"],["crockery","cutlery","utensil","utensils","plate","bowl","saucepan","frying pan"]),
 rule("bath",["bath","bathtub"],["bathtub","bath tub","bath","bath panel","bath drain"]),
 rule("shower",["shower","shower screen","shower enclosure","shower cubicle","shower tray"],["shower","shower enclosure","shower screen","shower door","shower tray","shower cubicle","shower riser","shower waste"],["glass"]),
 rule("showerhead",["shower head","shower hose","showerhead"],["showerhead","shower head","shower hose","handheld shower"]),
 rule("toilet",["wc","toilet","cistern"],["toilet","toilet bowl","toilet seat","cistern","flush button","toilet tank","water closet"]),
 rule("towel",["towel rail","towel rack"],["towel rail","towel rack","heated towel rail"]),
 rule("mirror",["mirror"],["mirror","wall mirror","bathroom mirror","mirrored cabinet"]),
 rule("sofa",["sofa","sofas","settee","couch"],["sofa","couch","settee","loveseat","sofa cushion","upholstered sofa"]),
 rule("chair",["chair","chairs","armchair","armchairs"],["chair","chairs","armchair","dining chair","office chair","stool"]),
 rule("table",["table","tables"],["table","dining table","coffee table","side table"]),
 rule("bedside",["bedside table","bedside tables","nightstand"],["nightstand","bedside table","bedside cabinet"]),
 rule("shelf",["shelving","shelf","shelves","shelfs","bookcase","bookshelf","storage","sideboard","shelving racks"],["bookshelf","bookcase","shelving","shelf","sideboard","storage cabinet"]),
 rule("bed",["bed frame","bed base","bed","headboard","bedstead"],["bed frame","bed base","headboard","footboard","bedstead","divan base"],["bed"]),
 rule("mattress",["mattress"],["mattress","box spring","mattress topper"],["bed"]),
 rule("wardrobe",["wardrobe","closet","storage cupboard"],["wardrobe","closet","clothes rail","wardrobe door","hanging rail"]),
 rule("drawers",["chest of drawers","dresser"],["chest of drawers","dresser","bureau"],["drawer"]),
 rule("fireplace",["fireplace"],["fireplace","hearth","mantelpiece","mantel"]),
 rule("smoke",["smoke alarm","heat alarm","smoke detector"],["smoke alarm","smoke detector","heat detector","heat alarm"]),
 rule("co",["carbon monoxide alarm","co alarm"],["carbon monoxide alarm","carbon monoxide detector","co detector"]),
 rule("entry",["entry phone","intercom"],["intercom","entry phone","door entry handset"]),
 rule("stair",["stair covering","stairs","staircase","stairway"],["stairs","staircase","stair tread","stair carpet","stair riser"]),
 rule("banister",["bannister","banister","spindles","handrail","balustrade"],["banister","bannister","balustrade","stair railing","handrail","spindle"]),
 rule("lawn",["lawn","grass"],["lawn","grass lawn","turf"]),
 rule("plant",["borders","planting"],["flower bed","garden border","shrub","hedge"]),
 rule("patio",["patio","decking","paving","surface"],["patio","decking","paving slab","pavement","driveway","asphalt","paving"]),
 rule("fence",["fencing","fence","gate","gates","barrier"],["fence","fencing","garden gate","gate","wooden fence","fence panel"]),
 rule("shed",["shed","outbuilding"],["garden shed","shed","outbuilding"]),
 rule("bin",["bin","bins"],["wheelie bin","trash bin","garbage can","rubbish bin"]),
 rule("roof",["roof"],["roof","roof tile","roof shingles"]),
 rule("gutter",["guttering","gutter","downpipe","downpipes"],["gutter","guttering","downspout","downpipe"]),
 rule("garage",["garage door"],["garage door","roller garage door"]),
 rule("kitchenDrawer",["kitchen drawers","kitchen drawer"],["kitchen drawer","cabinet drawer","cutlery drawer","drawer runner","drawer front"],["drawer"]),
 rule("bathFix",["bathroom fixings","bathroom fittings","bathroom accessories"],["toilet roll holder","toilet paper holder","soap dish","soap dispenser","towel hook","robe hook","toothbrush holder","bathroom shelf","towel ring"]),
 rule("fuse",["fuse board","fuseboard","consumer unit","electrical connections"],["consumer unit","fuse box","fuse board","circuit breaker","distribution board","electrical panel","breaker panel"]),
 rule("fireEquipment",["fire extinguisher","fire blanket"],["fire extinguisher","fire blanket"]),
 rule("mattressCover",["mattress protector","mattress cover"],["mattress protector","mattress cover"]),
 rule("desk",["desk","writing desk"],["desk","writing desk","computer desk"]),
 rule("sofaBed",["sofa bed","sofabed"],["sofa bed","sofabed","sleeper sofa"]),
 rule("loft",["loft hatch","attic hatch"],["loft hatch","attic hatch","attic access"]),
 rule("pullCord",["switches cord","pull cord","pull switch"],["pull cord switch","pull switch","light pull cord","shower pull cord"]),
 rule("meter",["gas meter","electric meter","electricity meter","water meter","meter readings"],["gas meter","electricity meter","electric meter","water meter","utility meter"]),
 rule("keys",["keys","key set","key handover"],["keys","keyring","key ring","door key","key fob"]),
 rule("manuals",["appliance manuals","instruction manuals"],["instruction manual","appliance manual","user manual"]),
 rule("balcony",["balcony","balustrade"],["balcony","balcony railing"]),
 rule("bedsideCabinet",["bedside cabinet"],["bedside cabinet","nightstand"]),
 rule("external",["front external","front elevation","rear elevation"],["house facade","building facade","front elevation","rear elevation"],["house","building"]),
];
const generic=new Set(["room","interior","indoors","furniture","home","house","appliance","kitchen","bathroom","bedroom","living room","building","architecture","object","wood","metal","glass","tile","handle","drawer","shelf","bed"]);
const overview=new Set(["room","interior","living room","bedroom","kitchen","bathroom","interior design","dining room","hallway"]);
function tokens(label:string){return [...new Set([norm(label),...label.split(/[,;/|]/).map(norm)])].filter(Boolean);}
function itemRules(name:string){
 const n=norm(name);
 const hits=inventoryTaxonomy.flatMap(r=>r.item.filter(p=>phrase(n,p)).map(p=>({rule:r,phrase:p})));
 // A specific component name must not inherit unrelated generic aliases.
 // Keep true compound titles (e.g. door frame & skirting or oven & hob).
 return [...new Set(hits.filter(h=>!hits.some(other=>other.rule!==h.rule&&other.phrase!==h.phrase&&phrase(other.phrase,h.phrase))).map(h=>h.rule))];
}
export type RankedPhotoItem={id:string;name:string;score:number;label:string;direct:boolean};
type ViewKind="full"|"centre"|"detail";
type Evidence={score:number;label:string;direct:boolean};
type ItemEvidence={item:PhotoItem;views:Partial<Record<ViewKind,Evidence>>};

// The report heading is the destination, not necessarily the object name.
// Distinguish separately listed door components without penalising combined headings.
function componentFit(label:string,name:string,rules:Rule[]){
 const n=norm(name);
 if(!rules.some(r=>r.id==="door"))return 1;
 const frame=/\b(door frame|doorframe|door jamb)\b/.test(label);
 const hardware=/\b(door handle|doorknob|door knob|door hinge|door lock|door latch|door chain|door closer|door furniture|door handle plate|letterbox|deadbolt)\b/.test(label);
 const frameOnly=/^(door frames?|door jambs?|frames?|door frame (and|&) skirting|door frame skirting)$/.test(n);
 const hardwareOnly=/^(door )?(handles?|hinges?|locks?|latches?|door furniture)$/.test(n);
 if(frame&&hardwareOnly||hardware&&frameOnly)return .35;
 if(frame&&frameOnly||hardware&&hardwareOnly)return 1.08;
 if(frame&&/^(door|door internal|internal door|front door|external door)$/.test(n))return .63;
 return 1;
}
function collectEvidence(labels:readonly VisionLabel[],items:readonly PhotoItem[]){
 const entries=new Map<string,ItemEvidence>();
 for(const l of labels){
  if(!Number.isFinite(l.confidence)||l.confidence<.20||l.confidence>1)continue;
  for(const t of tokens(l.label)){
   for(const i of items){
    const n=norm(i.name),rules=itemRules(i.name);
    const exact=t===n&&!generic.has(t);
    const direct=exact||(!generic.has(t)&&rules.some(r=>r.vision.includes(t)));
    const weak=rules.some(r=>r.weak?.includes(t))||generic.has(t)&&rules.some(r=>r.vision.includes(t));
    if(!direct&&!weak)continue;
    const fit=componentFit(t,i.name,rules);
    const score=Math.min(1,l.confidence*(direct?1:.57)*(exact?1.06:1)*fit);
    const view=l.view??"full";
    const e=entries.get(i.id)??{item:i,views:{}};
    const prior=e.views[view];
    if(!prior||score>prior.score)e.views[view]={score,label:t,direct:direct&&fit>=.9};
    entries.set(i.id,e);
   }
  }
 }
 return [...entries.values()];
}
function rankEvidence(entries:ItemEvidence[],hasCentre:boolean){
 return entries.map(e=>{
  const f=e.views.full,c=e.views.centre,d=e.views.detail;
  const focal=[c,d].filter((v):v is Evidence=>!!v).sort((a,b)=>b.score-a.score)[0];
  // Centre 60% and inner detail 40% of the image are the principal evidence.
  // The whole image adds context; it must not outweigh two consistent focal views.
  const score=hasCentre?.20*(f?.score??0)+.43*(c?.score??0)+.37*(d?.score??0):(f?.score??0);
  const best=hasCentre?focal??f:f;
  return {...e.item,score,label:best?.label??"",direct:!!best?.direct};
 }).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
}
export function rankPhotoItems(labels:readonly VisionLabel[],items:readonly PhotoItem[]):RankedPhotoItem[]{
 return rankEvidence(collectEvidence(labels,items),labels.some(l=>l.view==="centre"||l.view==="detail"));
}
export function suggestPhotoItem(labels:readonly VisionLabel[],items:readonly PhotoItem[],options:{requireCentre?:boolean}={}){
 const hasCentre=labels.some(l=>l.view==="centre"||l.view==="detail");
 const evidence=collectEvidence(labels,items);
 const ranked=rankEvidence(evidence,hasCentre),best=ranked[0];
 if(!best||!best.direct)return null;
 const scene=labels.some(l=>(!l.view||l.view==="full")&&l.confidence>=.65&&tokens(l.label).some(t=>overview.has(t)));
 if(!hasCentre){
  if(options.requireCentre||scene||best.score<.70)return null;
  if(ranked[1]&&best.score-ranked[1].score<.20)return null;
  return best;
 }
 const e=evidence.find(v=>v.item.id===best.id)!;
 const f=e.views.full,c=e.views.centre,d=e.views.detail;
 const strong=(v:Evidence|undefined,threshold:number)=>!!v?.direct&&v.score>=threshold;
 const bothFocal=strong(c,.70)&&strong(d,.70);
 const fullAndCentre=strong(f,.70)&&strong(c,.75);
 // A single crop, generic material label or a wide scene alone is insufficient.
 if(!(bothFocal||(!scene&&fullAndCentre)))return null;
 // Reject a conflicting strong centred subject even if its overall score is lower.
 if(evidence.some(other=>other.item.id!==best.id&&(
   strong(other.views.centre,.70)&&(other.views.centre!.score>=(c?.score??0)-.12)||
   strong(other.views.detail,.70)&&(other.views.detail!.score>=(d?.score??0)-.12)
 )))return null;
 if(best.score<.57||(ranked[1]&&best.score-ranked[1].score<.14))return null;
 return best;
}

// On-device classifiers provide labels, not object locations. Start with the
// intact frame so an off-centre subject survives; use crops to verify or flag
// competing interpretations, not as a prerequisite for every clear photograph.
export function sortRoomPhoto(labels:readonly VisionLabel[],items:readonly PhotoItem[]){
 const entries=collectEvidence(labels,items);
 const full=entries.filter(e=>e.views.full?.direct).sort((a,b)=>b.views.full!.score-a.views.full!.score);
 const scene=labels.some(l=>(!l.view||l.view==="full")&&l.confidence>=.65&&tokens(l.label).some(t=>overview.has(t)));
 const best=full[0];
 const cropStrong=(e:ItemEvidence,k:"centre"|"detail",n=.76)=>!!e.views[k]?.direct&&e.views[k]!.score>=n;
 const competingCrop=(e:ItemEvidence)=>entries.some(other=>other.item.id!==e.item.id&&
   (["centre","detail"] as const).some(k=>cropStrong(other,k)&&other.views[k]!.score>=(e.views[k]?.score??0)-.05));
 const fullClear=!!best&&best.views.full!.score>=.84&&(!full[1]||best.views.full!.score-full[1].views.full!.score>=.18);
 const candidates=entries.map(e=>{
   const f=e.views.full,c=e.views.centre,d=e.views.detail;
   const evidence=[f,c,d].filter((v):v is Evidence=>!!v).sort((a,b)=>b.score-a.score)[0];
   return {...e.item,label:evidence?.label??"",direct:!!evidence?.direct,
     score:Math.max(.84*(f?.score??0),.66*(c?.score??0),.60*(d?.score??0))+.10*(c?.score??0)+.08*(d?.score??0)};
 }).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
 let match:RankedPhotoItem|null=null;
 if(fullClear&&best&&(!scene||cropStrong(best,"centre")||cropStrong(best,"detail"))&&!competingCrop(best)){
   match={...best.item,label:best.views.full!.label,score:best.views.full!.score,direct:true};
 }else if(!fullClear||scene){
   const focused=suggestPhotoItem(labels,items,{requireCentre:true});
   const entry=focused&&entries.find(e=>e.item.id===focused.id);
   // A wide scene needs both close views before proposing a specific item.
   if(focused&&entry&&(!scene||(cropStrong(entry,"centre")&&cropStrong(entry,"detail"))))match=focused;
 }
 return {match,candidates};
}

export const referenceClassNames:Record<string,string>={
 door:"Door & hardware",doorFrame:"Door frame",skirting:"Skirting",window:"Windows & sills",wall:"Walls",
 ceiling:"Ceiling",floor:"Floor covering",lighting:"Light fittings",electrics:"Sockets & switches",heating:"Radiator",
 units:"Kitchen units",worktop:"Worktop",sink:"Sink / basin & taps",oven:"Oven",hob:"Hob",extractor:"Extractor",
 fridge:"Fridge / fridge-freezer",washer:"Washing machine",dishwasher:"Dishwasher",toilet:"WC & cistern",
 shower:"Shower / screen",bath:"Bath",mirror:"Mirror",smoke:"Smoke alarm",banister:"Bannister",overview:"Room overview"
};
export function referenceKeys(name:string):string[]{
 const n=norm(name);
 if(/^(general |room )?overview$/.test(n))return ["overview"];
 const keys=new Set(itemRules(name).map(r=>r.id).filter(id=>!!referenceClassNames[id]));
 // Door panels/hardware, frames and skirting are different intended subjects.
 if(keys.has("door")){
   const frame=/\b(door frames?|frames?|jambs?)\b/.test(n);
   const hardware=/\b(door handles?|door hinges?|door locks?)\b/.test(n);
   const frameOnly=/^door frames?(?: (?:and )?skirting)?$/.test(n)||/^door jambs?$/.test(n);
   if(frame&&!hardware)keys.add("doorFrame");
   if(frameOnly)keys.delete("door");
 }
 if(/^(frames?|door jambs?)$/.test(n))keys.add("doorFrame");
 if(/\b(doors? (?:and )?frames?|door frame|door frames|door frame skirting)\b/.test(n))keys.add("doorFrame");
 if(/\bskirting\b/.test(n))keys.add("skirting");
 // A broad heading must not take a reference labelled for an absent specific item.
 return [...keys];
}
export type LibraryHit={category:string;distance:number;groups:number;eligible:boolean};
export type ReferenceChoice={id:string|null;name:string;label:string;score:number;eligible:boolean};
export function visualChoices(hits:readonly LibraryHit[],items:readonly PhotoItem[]):ReferenceChoice[]{
 const ranked:ReferenceChoice[]=[];
 for(const h of hits){
   if(!referenceClassNames[h.category]||!Number.isFinite(h.distance)||h.distance<0)continue;
   const matches=h.category==="overview"?[]:items.filter(i=>referenceKeys(i.name).includes(h.category));
   if(h.category==="overview"){
     const existing=items.filter(i=>referenceKeys(i.name).includes("overview"));
     if(existing.length>1)continue;
     ranked.push({id:existing[0]?.id??null,name:existing[0]?.name??"Room overview",label:referenceClassNames[h.category],score:Math.max(0,1-h.distance),eligible:h.eligible});
   }else for(const i of matches)ranked.push({...i,label:referenceClassNames[h.category],score:Math.max(0,1-h.distance),eligible:h.eligible&&matches.length===1});
 }
 const unique=new Map<string|null,ReferenceChoice>();
 for(const v of ranked)if(!unique.has(v.id)||unique.get(v.id)!.score<v.score)unique.set(v.id,v);
 return [...unique.values()].sort((a,b)=>b.score-a.score);
}
// Only the global best visual class can be an automatic suggestion. Do not force an
// unrelated photograph into a room item merely because the correct category is absent.
export function chooseReference(hits:readonly LibraryHit[],items:readonly PhotoItem[],semantic:RankedPhotoItem|null):ReferenceChoice|null{
 const top=hits[0];
 if(!top?.eligible)return null;
 const choices=visualChoices([top],items);
 if(choices.length!==1||!choices[0].eligible)return null;
 const best=choices[0];
 if(semantic&&semantic.id!==best.id)return null;
 return best;
}
