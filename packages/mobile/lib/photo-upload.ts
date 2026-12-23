export async function parallelPair<T,R>(items:readonly T[],run:(item:T,index:number)=>Promise<R>):Promise<PromiseSettledResult<R>[]>{
 if(items.length>2)throw Error("Only two simultaneous photo preparations are allowed.");
 return Promise.allSettled(items.map(run));
}
const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export async function uploadWithRetry(send:()=>Promise<{ok:boolean;status:number}>,delay=wait){
 for(let attempt=0;attempt<3;attempt++){
  let result:{ok:boolean;status:number};
  try{result=await send();}catch(error){if(attempt===2)throw error;await delay(400*2**attempt);continue;}
  if(result.ok)return;
  if(attempt===2||!(result.status===408||result.status===429||result.status>=500))throw Error("Photo upload failed: "+result.status);
  await delay(400*2**attempt);
 }
}

/** Send the main image and thumbnail while the optional phone-album copy runs.
 * Wait for all three before the caller removes its temporary JPEGs, even if
 * a transfer fails. The album-copy function is responsible for warning about
 * optional copy failure; it cannot turn an uploaded evidence photo into failure. */
export async function transferPhotoAndBackup(full:()=>Promise<void>,thumb:()=>Promise<void>,backup?:()=>Promise<void>){
 const [main,preview]=await Promise.allSettled([Promise.resolve().then(full),Promise.resolve().then(thumb),Promise.resolve().then(backup)]);
 if(main.status==="rejected")throw main.reason;
 if(preview.status==="rejected")throw preview.reason;
}

/** Keep transfer workers busy independently of ordered registration.
 * Callers supply bounded groups (at most 20 photos). Transfer outputs contain
 * only receipt/metadata; temporary JPEGs and image bytes are released by the
 * caller before transfer resolves. Only registration changes report order. */
export async function orderedPhotoPipeline<T,R>(items:readonly T[],transfer:(item:T,index:number)=>Promise<R>,register:(result:R,index:number)=>Promise<void>,concurrency=3,registrationScope?:(item:T)=>string):Promise<PromiseSettledResult<void>[]>{
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>3)throw Error("Invalid photo concurrency");
 const slots=items.map(()=>{
  let finish!:(result:PromiseSettledResult<R>)=>void;
  const result=new Promise<PromiseSettledResult<R>>(resolve=>{finish=resolve;});
  return {result,finish};
 });
 let next=0;
 const workers=Array.from({length:Math.min(concurrency,items.length)},async()=>{
  while(next<items.length){
   const i=next++;
   try{slots[i].finish({status:"fulfilled",value:await transfer(items[i],i)});}
   catch(reason){slots[i].finish({status:"rejected",reason});}
  }
 });
 const results:PromiseSettledResult<void>[]=[];
 const stoppedScopes=new Set<string>();
 for(let i=0;i<items.length;i++){
  const uploaded=await slots[i].result,scope=registrationScope?.(items[i]!);
  if(uploaded.status==="rejected"){results.push(uploaded);if(scope!==undefined)stoppedScopes.add(scope);continue;}
  if(scope!==undefined&&stoppedScopes.has(scope)){results.push({status:"rejected",reason:new Error("Waiting for the earlier photograph in this item or room to sync first.")});continue;}
  try{await register(uploaded.value,i);results.push({status:"fulfilled",value:undefined});}catch(reason){results.push({status:"rejected",reason});if(scope!==undefined)stoppedScopes.add(scope);}
 }
 await Promise.all(workers);
 return results;
}
