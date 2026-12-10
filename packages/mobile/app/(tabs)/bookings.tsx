import { Linking } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/lib/api";
import { useLanguage } from "@/lib/language";
import { Action, Line, Panel, QueryState, Screen, Section } from "@/components/mobile-ui";
import { useWork } from "@/components/editor-ui";

export default function BookingsTab(){
 const router=useRouter(),work=useWork(),{t}=useLanguage();
 const me=useQuery(orpc.account.me.queryOptions());
 const role=me.data?.role;
 return <Screen title={t("Bookings")} subtitle={t("Appointments, progress and final reports")}>
  <QueryState loading={me.isPending} error={me.isError} retry={()=>void me.refetch()}/>
  {role==="admin"&&<Panel><Section title={t("Website enquiries")}/><Line muted>{t("Confirm a visit, update progress or open the linked report.")}</Line><Action label={t("Manage bookings")} icon="briefcase-outline" onPress={()=>router.push({pathname:"/diary",params:{mode:"bookings"}})}/></Panel>}
  {(role==="admin"||role==="clerk")&&<Panel><Section title={t("Inspection diary")}/><Line muted>{t("See your appointments by day.")}</Line><Action kind="secondary" label={t("Open diary")} icon="calendar-outline" onPress={()=>router.push("/diary")}/></Panel>}
  {(role==="agency"||role==="landlord")&&<Panel><Section title={t("Track an inspection")}/><Line muted>{t("Use the email address you booked with to get a private tracking link.")}</Line><Action label={t("My bookings")} icon="calendar-outline" onPress={()=>void work.run(async()=>{await Linking.openURL("https://www.in360view.co.uk/my-bookings");})}/><Action kind="secondary" label={t("Published reports")} icon="document-text-outline" onPress={()=>router.push("/published-reports")}/>{work.error&&<Line>{work.error}</Line>}</Panel>}
 </Screen>;
}
