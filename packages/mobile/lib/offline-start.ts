type OfflineRoute = {entry:"new-report"; prepareProperty?:string};

export function confirmOfflineStart(
 alert:(title:string,message:string,buttons:{text:string;style?:"cancel";onPress?:()=>void}[])=>void,
 open:(params:OfflineRoute)=>void,
 propertyId?:string,
){
 alert("Continue offline?",
  "Start a new report on this phone. Your photos and notes won’t upload until you tap Create online report & sync. Choose a property saved for offline use.",
  [
   {text:"Cancel",style:"cancel"},
   {text:"Continue offline",onPress:()=>open({entry:"new-report",...(propertyId?{prepareProperty:propertyId}:{})})},
  ]);
}

export function offlineStartProperties<T extends {id:string}>(saved:readonly T[],entry:boolean,propertyId?:string){
 return entry&&propertyId?saved.filter(p=>p.id===propertyId):saved;
}
