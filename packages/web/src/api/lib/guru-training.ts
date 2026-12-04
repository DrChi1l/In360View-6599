import {z} from "zod";
// Fine-grained intended subject, not every object visible in a photograph.
export const GURU_LABELS=["Room overview","Walls","Ceiling","Flooring","Skirting","Door","Door frame","Door handle","Door lock","Door hinge","Window","Window sill","Window frame","Window handle","Curtains / blinds","Light fitting","Socket","Switch","Radiator","Worktop","Kitchen units","Cupboard handle","Drawer","Sink","Tap","Tiles / grout","Sealant","Oven","Hob","Extractor","Fridge","Freezer","Washing machine","Dishwasher","Microwave","Boiler","Bath","Shower","Shower screen","Toilet","Mirror","Towel rail","Basin","Bed","Mattress","Wardrobe","Sofa","Table","Chair","Smoke alarm","CO alarm","Meter","Keys","External area","Other / uncertain"] as const;
export const GURU_ROOMS=["General","Entrance / hallway","Living room","Kitchen","Bedroom","Bathroom","WC","Utility","Garden / exterior","Other"] as const;
export function normaliseGroup(value:string){return value.trim().toLowerCase().replace(/\s+/g,"-");}
export function groupSplit(value:string):"train"|"test"{
 // Stable per anonymous property group; no group can cross partitions.
 let hash=2166136261;for(const c of normaliseGroup(value)){hash=Math.imul(hash^c.charCodeAt(0),16777619);}
 return (hash>>>0)%5===0?"test":"train";
}
export function accuracy(rows:readonly {label:string;baseline:string|null;assisted:string|null}[]){
 const tested=rows.filter(r=>r.baseline!==null&&r.assisted!==null);
 return {tested:tested.length,baselineCorrect:tested.filter(r=>r.baseline===r.label).length,assistedCorrect:tested.filter(r=>r.assisted===r.label).length};
}

export const guruGroupSchema=z.string().transform(normaliseGroup).pipe(z.string().min(1,"Enter a property group code or generate one.").max(40,"Property group must be 40 characters or fewer.").regex(/^[a-z0-9_-]+$/,"Use an anonymous code with letters, numbers, spaces, hyphens or underscores; do not enter an address."));
export const guruExampleSchema=z.object({
 propertyGroup:guruGroupSchema,
 room:z.enum(GURU_ROOMS),
 label:z.enum(GURU_LABELS),
 description:z.string().trim().max(1500,"Keep the description within 1,500 characters."),
 framing:z.enum(["overview","detail","ambiguous"]),
 image:z.string().min(4,"Choose a photograph.").max(2_000_000,"Photograph is too large; choose a smaller image."),
 permission:z.literal(true)
});
export const guruExampleErrors=(input:unknown)=>{
 const result=guruExampleSchema.safeParse(input);
 return result.success?null:result.error.issues.map(issue=>issue.path.join(".")+": "+issue.message).join("; ");
};
