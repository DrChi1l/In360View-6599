export async function syncNewInspection(input:{
 persist:()=>Promise<void>;
 createOnlineDraft:()=>Promise<unknown>;
 uploadPhotos:()=>Promise<{remaining:number;reason:string}>;
 finishOnlineReport:()=>Promise<{completed:boolean}>;
 recordSynced:()=>Promise<void>;
}){
 await input.persist();
 await input.createOnlineDraft();
 const photos=await input.uploadPhotos();
 if(photos.remaining)throw Error(photos.remaining+" photos still waiting. "+(photos.reason||"Retry when back online."));
 const finish=await input.finishOnlineReport();
 if(!finish.completed)throw Error("Completion wasn’t confirmed. Retry sync.");
 await input.recordSynced();
}
