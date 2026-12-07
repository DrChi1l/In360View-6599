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

/** Keep a bounded window of photo preparation/transfers running while registering in
 * capture order. A failed upload or registration never discards another photo. */
export async function orderedPhotoPipeline<T,R>(items:readonly T[],transfer:(item:T,index:number)=>Promise<R>,register:(result:R,index:number)=>Promise<void>,concurrency=3):Promise<PromiseSettledResult<void>[]>{
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>3)throw Error("Invalid photo concurrency");
 const jobs=new Map<number,Promise<PromiseSettledResult<R>>>();
 const start=(i:number)=>{if(i<items.length)jobs.set(i,(async()=>transfer(items[i],i))().then(value=>({status:"fulfilled" as const,value}),reason=>({status:"rejected" as const,reason})));};
 for(let i=0;i<concurrency;i++)start(i);
 const results:PromiseSettledResult<void>[]=[];
 for(let i=0;i<items.length;i++){
  const uploaded=await jobs.get(i)!;jobs.delete(i);start(i+concurrency);
  if(uploaded.status==="rejected"){results.push(uploaded);continue;}
  try{await register(uploaded.value,i);results.push({status:"fulfilled",value:undefined});}catch(reason){results.push({status:"rejected",reason});}
 }
 return results;
}

/** Transfer the original while generating its thumbnail. Wait for both operations
 * even after a failure so the caller can safely remove its temporary files. */
export async function uploadPhotoVariants(original:()=>Promise<void>,thumbnail:()=>Promise<void>){
 const result=await Promise.allSettled([Promise.resolve().then(original),Promise.resolve().then(thumbnail)]);
 for(const operation of result)if(operation.status==="rejected")throw operation.reason;
}
