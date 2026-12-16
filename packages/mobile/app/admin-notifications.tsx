import {useEffect,useState} from "react";
import {Platform} from "react-native";
import {useRouter} from "expo-router";
import {useQuery} from "@tanstack/react-query";
import {Action,Line,NavRow,Panel,QueryState,Screen,Section} from "@/components/mobile-ui";
import {orpc} from "@/lib/api";
import {disableAdminNotifications,enableAdminNotifications,directApplePush,directGooglePush,nativePushEnabled,pushEnabledOnThisDevice} from "@/lib/admin-notifications";
import {useLanguage} from "@/lib/language";
import {useWork} from "@/components/editor-ui";
import {useSession} from "@/lib/session";

export default function AdminNotifications(){
 const router=useRouter(),{t}=useLanguage(),work=useWork(),session=useSession();
 const me=useQuery({...orpc.account.me.queryOptions(),enabled:!!session&&Platform.OS!=="web"});
 const canRead=!!session&&me.data?.id===session.userId&&me.data.role==="admin"&&Platform.OS!=="web";
 const q=useQuery({...orpc.mobileNotifications.list.queryOptions(),enabled:canRead,refetchInterval:20_000,staleTime:0});
 const [enabled,setEnabled]=useState(false);
 useEffect(()=>{if(canRead)void pushEnabledOnThisDevice().then(setEnabled).catch(()=>null);},[canRead,session?.userId]);
 const back=<Action label="Back to account" icon="chevron-back" kind="quiet" onPress={()=>router.canGoBack()?router.back():router.replace("/(tabs)/account")}/>;
 if(!canRead)return <Screen title="Notifications">{back}<QueryState loading={!!session&&Platform.OS!=="web"&&me.isPending} error={me.isError} retry={()=>void me.refetch()}/>{!me.isPending&&!me.isError&&<Line>{t("Admin access required.")}</Line>}</Screen>;
 return <Screen title="Notifications" subtitle="In360View admin updates" refreshing={q.isRefetching} onRefresh={()=>void q.refetch()}>
  {back}
  <Panel>
   <Section title="Phone notifications"/>
   <Line muted>{t("Lock-screen alerts never show booking or sign-up details.")}</Line>
   {work.error&&<Line>{work.error}</Line>}
   {((directApplePush?q.data?.iosApnsConfigured:directGooglePush?q.data?.androidFcmConfigured:q.data?.pushConfigured)&&nativePushEnabled)||enabled?<Action icon="notifications-outline" disabled={work.busy} label={enabled?"Turn off phone alerts":"Enable phone alerts"} onPress={()=>work.run(async()=>{
    if(enabled){try{await disableAdminNotifications();}finally{setEnabled(await pushEnabledOnThisDevice());}}
    else{await enableAdminNotifications();setEnabled(true);}
   })}/>:q.data&&<Line muted>{t("Phone alerts aren’t enabled yet. New activity will still appear here.")}</Line>}
  </Panel>
  <QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>
  <Section title="Recent activity"/>
  {q.data?.rows.length===0&&<Panel><Line>{t("No bookings or confirmed waitlist sign-ups yet.")}</Line></Panel>}
  {q.data?.rows.map(row=>{
   const time=new Date(row.occurred_at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
   return row.kind==="booking"?
    <NavRow key={row.id} title={t("New booking request")} icon="calendar-outline"
     detail={[row.service? t(row.service):null,row.reference,time].filter(Boolean).join(" · ")}
     onPress={()=>router.push({pathname:"/(tabs)/diary-management",params:{mode:"bookings",bookingId:row.id}})}/>:
    <Panel key={row.id}><Line>{t("Confirmed Founding 50 waitlist sign-up")}</Line>
     <Line muted>#{row.position} · {time}</Line></Panel>;
  })}
 </Screen>;
}
