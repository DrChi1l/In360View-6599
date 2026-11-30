// Curated drafting guidance, not a source of evidence or legal advice.
export const guidance = [
 {title:"Walls and decoration",match:/wall|ceiling|paint|skirting|wallpaper/i,rule:"Record visible finish, location and observed marks. Do not infer damp, structural movement or cause."},
 {title:"Floor coverings",match:/floor|carpet|laminate|rug|board/i,rule:"Distinguish wear, staining, tears and surface marks only when supported. Do not infer material or concealed condition."},
 {title:"Appliances",match:/oven|hob|fridge|freezer|washing machine|dishwasher|extractor|microwave/i,rule:"Separate visible condition from functional tests. Preserve exact test scope and not-tested statements."},
 {title:"Bathrooms and fittings",match:/bath|shower|tap|sink|basin|sealant|grout/i,rule:"Distinguish visible residue, discolouration and marks; do not diagnose leaks, mould or causes without evidence."},
 {title:"Windows and doors",match:/window|door|glass|lock|handle|blind|curtain/i,rule:"Describe visible fittings and marks. Do not infer operation, security or compliance."},
 {title:"Furniture",match:/chair|sofa|bed|wardrobe|drawer|upholstery|table/i,rule:"Record visible wear, marks, tears and counts only when supplied or clearly observable."},
 {title:"Meters, keys and alarms",match:/meter|key|alarm|serial|reading/i,rule:"Preserve exact numbers, labels, counts and recorded test status. Do not infer certification, expiry or safety."},
];
export function guidanceFor(input) {
 return guidance.filter(g=>g.match.test(input)).map(g=>g.title+": "+g.rule).join("\n");
}
