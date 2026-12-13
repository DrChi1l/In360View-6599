export const photoConditions=[["excellent","Excellent"],["good","Good"],["fair","Fair"],["poor","Poor"],["damaged","Damaged"],["na","N/A"]] as const;
export const photoCleanliness=[["clean","Clean"],["generally_clean","Generally clean"],["fair","Fair"],["poor","Poor"],["very_poor","Very poor"],["na","N/A"]] as const;
export type PhotoAssessment={condition:typeof photoConditions[number][0]|null;cleanliness:typeof photoCleanliness[number][0]|null;notes:string};
export const blankPhotoAssessment:PhotoAssessment={condition:null,cleanliness:null,notes:""};
export type PhotoAssessmentPatch=Partial<PhotoAssessment>;
export type AssessmentChange={before:PhotoAssessment;after:PhotoAssessment};
export type AssessmentSubject={id:string|null;name:string;base:PhotoAssessment};
const keys=["condition","cleanliness","notes"] as const;
export function readPhotoAssessment(x:{condition?:string|null;cleanliness?:string|null;notes?:string|null}):PhotoAssessment{
 return {condition:photoConditions.find(v=>v[0]===x.condition)?.[0]??null,cleanliness:photoCleanliness.find(v=>v[0]===x.cleanliness)?.[0]??null,notes:x.notes??""};
}
export function assessmentPatch(before:PhotoAssessment,after:PhotoAssessment):PhotoAssessmentPatch{
 return Object.fromEntries(keys.filter(k=>before[k]!==after[k]).map(k=>[k,after[k]]));
}
// Accept an already-applied value on retry, but never overwrite a conflicting edit
// detected since the clerk opened the sheet. Fields that weren't touched stay untouched.
export function mergePhotoAssessment(latest:PhotoAssessment,{before,after}:AssessmentChange):PhotoAssessmentPatch|null{
 const patch=assessmentPatch(before,after);
 if(keys.some(k=>k in patch&&latest[k]!==before[k]&&latest[k]!==after[k]))return null;
 return Object.fromEntries(keys.filter(k=>k in patch&&latest[k]!==after[k]).map(k=>[k,after[k]]));
}
export function destinationMatches(name:string,query:string){
 const key=name.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N} ]/gu," ");
 return query.toLowerCase().trim().split(/\s+/).filter(Boolean).every(term=>key.includes(term));
}
