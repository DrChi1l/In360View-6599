// UK inventory taxonomy. Rules are guidance, not a trained property-specific model.
// Match observed labels only to the actual saved items of the selected room.
export type VisionLabel={label:string;confidence:number;view?:"full"|"centre"};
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
export function rankPhotoItems(labels:readonly VisionLabel[],items:readonly PhotoItem[]):RankedPhotoItem[]{
 const candidates=new Map<string,RankedPhotoItem>();
 for(const l of labels){
  if(!Number.isFinite(l.confidence)||l.confidence<.20||l.confidence>1)continue;
  for(const t of tokens(l.label)){
   for(const i of items){
    const n=norm(i.name),rules=itemRules(i.name);
    const exact=t===n&&!generic.has(t);
    const direct=exact||(!generic.has(t)&&rules.some(r=>r.vision.includes(t)));
    const weak=rules.some(r=>r.weak?.includes(t))||generic.has(t)&&rules.some(r=>r.vision.includes(t));
    if(!direct&&!weak)continue;
    // A crop supports manual review; only full-frame evidence can trigger auto-suggestions.
    const score=Math.min(1,l.confidence*(direct?1:.57)*(l.view==="centre"?.86:1)*(exact?1.06:1));
    const old=candidates.get(i.id);
    if(!old||score>old.score)candidates.set(i.id,{...i,score,label:t,direct:direct&&l.view!=="centre"});
   }
  }
 }
 return [...candidates.values()].sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
}
export function suggestPhotoItem(labels:readonly VisionLabel[],items:readonly PhotoItem[]){
 const ranked=rankPhotoItems(labels,items),best=ranked[0];
 if(!best||!best.direct||best.score<.70)return null;
 if(ranked[1]&&best.score-ranked[1].score<.20)return null;
 // Broad scene evidence indicates a room overview, not necessarily its most prominent object.
 if(labels.some(l=>l.view!=="centre"&&l.confidence>=.65&&tokens(l.label).some(t=>overview.has(t))))return null;
 // Never classify compliance, operation, or damage from the image. Safety objects are suggestions only.
 // Generic 'door' cannot distinguish an internal door from a front door, etc.
 // A microwave oven is not a conventional oven; exact label matching prevents this.
 return best;
}
