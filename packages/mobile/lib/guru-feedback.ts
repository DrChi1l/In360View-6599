export type GuruFeedbackPhoto={id:string;uri:string;assignment?:string|null;suggestedAssignment?:string|null;teachCandidate?:boolean;learned?:boolean};

export function clerkTeachingCandidate(suggested:string|null|undefined,chosen:string|null,explicitCorrection:boolean){
 // Keep accepting a model suggestion separate from teaching a true correction.
 return explicitCorrection&&(suggested===undefined||suggested!==chosen);
}
export function planClerkFeedback(photos:readonly GuruFeedbackPhoto[],keys:(assignment:string|null)=>readonly string[]){
 const ids=new Set<string>(), output:{id:string;uri:string;category:string}[]=[];
 for(const p of photos){
  if(!p.teachCandidate||p.learned||p.assignment===undefined||ids.has(p.id))continue;
  const options=keys(p.assignment);
  if(options.length!==1)continue;
  output.push({id:p.id,uri:p.uri,category:options[0]});
  ids.add(p.id);
  if(output.length===12)break;
 }
 return output;
}
