import {useEffect,useState} from "react";
import {View,Text} from "react-native";
import {useColors} from "@/hooks/use-colors";
import {reviewRemaining,type ReviewStatus} from "@/lib/review-delivery";
export function TenantReviewCountdown({status,dueAt,finalisedAt}:{status:ReviewStatus;dueAt?:string|Date|null;finalisedAt?:string|Date|null}){
 const c=useColors(),[now,setNow]=useState(Date.now);
 useEffect(()=>{if(status!=="open")return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[status,dueAt]);
 const time=reviewRemaining(dueAt,now);
 if(status==="none"||status==="submitted"||(!time&&status==="open"))return null;
 const expired=status==="deadline_passed";
 return <View style={{padding:12,gap:4,borderRadius:10,borderWidth:1,borderColor:c.border,backgroundColor:c.secondary}}>
 <Text style={{fontSize:12,fontWeight:"600",color:c.mutedForeground}}>Tenant review deadline</Text>
 <Text accessibilityRole="text" style={{fontSize:18,fontWeight:"700",color:c.foreground}}>{expired?finalisedAt?"Review closed · final PDF ready":"Review period ended":time?.minutes?`${time.text} remaining`:"Deadline reached · checking status"}</Text>
 {time&&<Text style={{fontSize:12,color:c.mutedForeground}}>{new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Europe/London"}).format(time.due)} UK time</Text>}
 <Text style={{fontSize:12,color:c.mutedForeground}}>{expired?"No tenant signature was submitted.": "Time left for the tenant to submit a signed response."}</Text>
 </View>;
}
