/** Load only the first view of each workspace tab. Details/photos and syncing stay on demand. */
import type {QueryClient} from "@tanstack/react-query";
import {client,orpc} from "./api";
import {loadWorkspaceTabs} from "./workspace-opening";

export const workspaceCacheTime=5*60_000;
const shift=(d:Date,n:number)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
export function diaryMonth(d:Date){
 const month=new Date(d.getFullYear(),d.getMonth(),1);
 const weekCount=Math.ceil(((month.getDay()+6)%7+new Date(month.getFullYear(),month.getMonth()+1,0).getDate())/7);
 const first=shift(month,-((month.getDay()+6)%7)),end=shift(first,weekCount*7);
 return {month,weekCount,first,end,range:{from:first.getTime(),to:end.getTime()}};
}
export const dashboardOptions=()=>({...orpc.dashboard.summary.queryOptions({input:{mobileWorkspace:true}}),gcTime:workspaceCacheTime});
export const accountOptions=()=>({...orpc.account.me.queryOptions(),gcTime:workspaceCacheTime});
export const propertiesOptions=()=>({...orpc.properties.list.queryOptions({input:{includeArchived:false,limit:100}}),gcTime:workspaceCacheTime});
type Range={from:number;to:number};
export const diaryOptions=(id:string|undefined,range:Range)=>({queryKey:["diary",id,range.from,range.to],queryFn:()=>client.properties.listSchedules(range),gcTime:workspaceCacheTime});
export const officeVisitsOptions=(id:string|undefined,range:Range)=>({queryKey:["diary",id,"office-visits",range.from,range.to],queryFn:()=>client.bookings.diary(range),gcTime:workspaceCacheTime});
export const pendingBookingsOptions=(id:string|undefined)=>({queryKey:["diary",id,"website-bookings"],queryFn:()=>client.bookings.list({status:"new",limit:200}),gcTime:workspaceCacheTime});

/** Share the exact same cache keys and query functions used by the mounted screens. */
export async function warmWorkspace(cache:QueryClient,userId:string,isCurrent:()=>boolean,now=new Date()){
 const range=diaryMonth(now).range;
 return loadWorkspaceTabs({
  dashboard:()=>cache.fetchQuery(dashboardOptions()),
  properties:()=>cache.fetchQuery(propertiesOptions()),
  account:()=>cache.fetchQuery(accountOptions()) as ReturnType<typeof client.account.me>,
  diary:id=>cache.fetchQuery(diaryOptions(id,range)),
  officeVisits:id=>cache.fetchQuery(officeVisitsOptions(id,range)),
  pendingBookings:id=>cache.fetchQuery(pendingBookingsOptions(id)),
 },userId,isCurrent);
}
