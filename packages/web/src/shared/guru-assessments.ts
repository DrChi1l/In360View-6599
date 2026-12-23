/** Shared, human-entered item assessments. AI photo classification never sets these values. */
export type GuruAssessment<Condition extends string=string,Cleanliness extends string=string> = {
 condition:Condition|null;
 cleanliness:Cleanliness|null;
 notes:string|null;
};
export type GuruAssessmentPatch<C extends string=string,L extends string=string> = Partial<GuruAssessment<C,L>>;
export function itemAssessmentStatus(value:GuruAssessment,saved=0,selected=0){
 return value.condition&&value.cleanliness?"Assessed":value.condition||value.cleanliness||value.notes?.trim()||saved||selected?"In progress":"To do";
}
export function pendingAssessmentItems<C extends string,L extends string>(itemIds:readonly string[],drafts:Record<string,GuruAssessmentPatch<C,L>>){
 const ids=new Set(itemIds);
 return Object.entries(drafts).filter(([id,patch])=>ids.has(id)&&Object.keys(patch).length>0).map(([id,patch])=>({id,...patch}));
}
/** Merge only fields touched in Guru into the existing local or server room, preserving untouched fields. */
export function applyGuruAssessment<T extends {id:string;condition:string|null;cleanliness:string|null;notes:string|null}>(items:readonly T[],drafts:Record<string,Partial<Pick<T,"condition"|"cleanliness"|"notes">>>):T[]{
 return items.map(item=>({...item,...drafts[item.id]}));
}
/** Assessment display-only A–Z list. Preserve the input/report order and original order for equal names. */
export function alphabeticAssessmentItems<T extends {name:string}>(items:readonly T[]):T[]{
 const collator=new Intl.Collator("en-GB",{sensitivity:"base",numeric:true});
 return items.map((item,index)=>({item,index})).sort((a,b)=>collator.compare(a.item.name.trim(),b.item.name.trim())||a.index-b.index).map(entry=>entry.item);
}
