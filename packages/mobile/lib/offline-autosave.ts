// Serial writes, coalescing rapid edits without forgetting the newest draft on error.
export function createOfflineAutosave<T>(write:(draft:T)=>Promise<unknown>){
 let next:{draft:T}|null=null;
 let running:Promise<void>|null=null;
 function flush():Promise<void>{
  if(running)return running;
  if(!next)return Promise.resolve();
  running=Promise.resolve().then(async()=>{
   while(next){
    const entry=next;
    await write(entry.draft);
    if(next===entry)next=null;
   }
  }).finally(()=>{running=null;});
  return running;
 }
 return {queue(draft:T){next={draft};return flush();},flush,pending:()=>!!next||!!running};
}
