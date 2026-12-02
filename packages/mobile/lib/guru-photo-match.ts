export type VisionLabel={label:string;confidence:number};
export type PhotoItem={id:string;name:string};
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const groups=[
 ["oven"],["hob","cooktop","stovetop"],["extractor hood","range hood","cooker hood"],
 ["refrigerator","fridge","freezer"],["dishwasher"],["washing machine","washer"],["tumble dryer","clothes dryer"],
 ["microwave","microwave oven"],["sink","washbasin","basin","wash basin"],["toilet","wc","cistern","toilet bowl"],
 ["bathtub","bath tub","bath"],["shower","shower screen"],["sofa","sofas","couch","settee"],["chair","chairs","armchair","armchairs"],
 ["wardrobe","closet"],["mattress"],["bed frame","bed"],["chest of drawers","dresser"],["table","tables","dining table","bedside table"],
 ["window","windows"],["door","doors"],["curtain","curtains","drapes"],["blind","blinds"],["mirror"],
 ["carpet","rug","floor covering"],["floor","flooring"],["radiator"],["light fixture","ceiling light","lighting"],
 ["fireplace"],["bookshelf","shelving"],["cupboard","cabinet","kitchen unit","units"],["countertop","worktop","worktops"],
 ["smoke detector","smoke alarm"],["electrical socket","power outlet"],["wall","walls"],["ceiling"],["skirting","baseboard"],
];
export function suggestPhotoItem(labels:readonly VisionLabel[],items:readonly PhotoItem[]){
 const candidates=new Map<string,{id:string;name:string;score:number;label:string}>();
 for(const l of labels){
  if(!Number.isFinite(l.confidence)||l.confidence<.70||l.confidence>1)continue;
  const label=norm(l.label);if(!label)continue;
  const aliases=groups.find(g=>g.includes(label))??[];
  const matched=items.filter(i=>{const name=norm(i.name);return name===label||aliases.some(a=>(" "+name+" ").includes(" "+a+" "));});
  if(matched.length!==1)continue;
  const item=matched[0];const prior=candidates.get(item.id);
  if(!prior||l.confidence>prior.score)candidates.set(item.id,{...item,score:l.confidence,label:l.label});
 }
 const sorted=[...candidates.values()].sort((a,b)=>b.score-a.score);
 return !sorted.length||(sorted[1]&&sorted[0].score-sorted[1].score<.20)?null:sorted[0];
}
