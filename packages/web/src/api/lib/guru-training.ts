// Fine-grained intended subject, not every object visible in a photograph.
export const GURU_LABELS=["Room overview","Walls","Ceiling","Flooring","Skirting","Door","Door frame","Door handle","Door lock","Door hinge","Window","Window sill","Window frame","Window handle","Curtains / blinds","Light fitting","Socket","Switch","Radiator","Worktop","Kitchen units","Cupboard handle","Drawer","Sink","Tap","Tiles / grout","Sealant","Oven","Hob","Extractor","Fridge","Freezer","Washing machine","Dishwasher","Microwave","Boiler","Bath","Shower","Shower screen","Toilet","Mirror","Towel rail","Basin","Bed","Mattress","Wardrobe","Sofa","Table","Chair","Smoke alarm","CO alarm","Meter","Keys","External area","Other / uncertain"] as const;
export const GURU_ROOMS=["General","Entrance / hallway","Living room","Kitchen","Bedroom","Bathroom","WC","Utility","Garden / exterior","Other"] as const;
export function normaliseGroup(value:string){return value.trim().toLowerCase();}
export function groupSplit(value:string):"train"|"test"{
 // Stable per anonymous property group; no group can cross partitions.
 let hash=2166136261;for(const c of normaliseGroup(value)){hash=Math.imul(hash^c.charCodeAt(0),16777619);}
 return (hash>>>0)%5===0?"test":"train";
}
export function accuracy(rows:readonly {label:string;baseline:string|null;assisted:string|null}[]){
 const tested=rows.filter(r=>r.baseline!==null&&r.assisted!==null);
 return {tested:tested.length,baselineCorrect:tested.filter(r=>r.baseline===r.label).length,assistedCorrect:tested.filter(r=>r.assisted===r.label).length};
}
