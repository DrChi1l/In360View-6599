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
