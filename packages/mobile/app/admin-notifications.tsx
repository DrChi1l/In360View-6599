import {useEffect,useState} from "react";
import {Linking,Platform} from "react-native";
import {useRouter} from "expo-router";
import {useQuery} from "@tanstack/react-query";
import {Action,Line,NavRow,Panel,QueryState,Screen,Section} from "@/components/mobile-ui";
import {orpc} from "@/lib/api";
import {disablePhoneNotifications,enablePhoneNotifications,nativePushEnabled,pushEnabledOnThisDevice} from "@/lib/account-notifications";
import {useLanguage} from "@/lib/language";
import {useWork} from "@/components/editor-ui";
import {useSession} from "@/lib/session";

export default function AccountNotifications(){
 const router=useRouter(),{t}=useLanguage(),work=useWork(),session=useSession();
 const me=useQuery({...orpc.account.me.queryOptions(),enabled:!!session&&Platform.OS!=="web"});
 const canRead=!!session&&me.data?.id===session.userId&&Platform.OS!=="web";
 const admin=canRead&&me.data?.role==="admin";
 const recipient=canRead&&(me.data?.role==="agency"||me.data?.role==="landlord");
 const config=useQuery({...orpc.mobileNotifications.status.queryOptions(),enabled:canRead});
 const q=useQuery({...orpc.mobileNotifications.list.queryOptions(),enabled:admin,refetchInterval:20_000,staleTime:0});
 const [enabled,setEnabled]=useState(false);
 useEffect(()=>{if(canRead)void pushEnabledOnThisDevice().then(setEnabled).catch(()=>null);},[canRead,session?.userId]);
 const back=<Action label="Back to account" icon="chevron-back" kind="quiet" onPress={()=>router.canGoBack()?router.back():router.replace("/(tabs)/account")}/>;
 if(!canRead)return <Screen title="Notifications">{back}<QueryState loading={!!session&&Platform.OS!=="web"&&me.isPending} error={me.isError} retry={()=>void me.refetch()}/>{!me.isPending&&!me.isError&&<Line>{t("Admin access required.")}</Line>}</Screen>;
 return <Screen title="Notifications" subtitle="Updates for this account" refreshing={admin&&q.isRefetching} onRefresh={admin?()=>void q.refetch():undefined}>
  {back}
  <Panel>
   <Section title="Phone notifications"/>
   <Line muted>{t("Lock-screen alerts do not show addresses, names or report details.")}</Line>
   {work.error&&<><Line>{work.error}</Line><Action kind="quiet" label="Open phone settings" onPress={()=>void Linking.openSettings().catch(()=>null)}/></>}
   {(config.data?.pushConfigured&&nativePushEnabled)||enabled?<Action icon="notifications-outline" disabled={work.busy} label={enabled?"Turn off phone alerts":"Enable phone alerts"} onPress={()=>work.run(async()=>{
    if(enabled){try{await disablePhoneNotifications();}finally{setEnabled(await pushEnabledOnThisDevice());}}
    else{await enablePhoneNotifications();setEnabled(true);}
   })}/>:config.data&&<Line muted>{t("Phone alerts aren’t available in this build yet.")}</Line>}
  </Panel>
  <NavRow title={t("My booking updates")} icon="calendar-outline" onPress={()=>router.push("/my-booking-updates")}/>
  {recipient&&<NavRow title={t("Published reports")} icon="document-text-outline" onPress={()=>router.push("/published-reports")}/>}
  {admin&&<>
  <QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>
  <Section title="Recent activity"/>
  {q.data?.rows.length===0&&<Panel><Line>{t("No bookings or confirmed waitlist sign-ups yet.")}</Line></Panel>}
  {q.data?.rows.map(row=>{
   const time=new Date(row.occurred_at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
   return row.kind==="booking"?
    <NavRow key={row.id} title={t("New booking request")} icon="calendar-outline"
     detail={[row.service? t(row.service):null,row.reference,time].filter(Boolean).join(" · ")}
     onPress={()=>router.push({pathname:"/diary",params:{mode:"bookings",bookingId:row.id}})}/>:
    <Panel key={row.id}><Line>{t("Confirmed Founding 50 waitlist sign-up")}</Line>
     <Line muted>#{row.position} · {time}</Line></Panel>;
  })}
  </>}
 </Screen>;
}
