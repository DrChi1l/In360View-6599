import {useQuery} from "@tanstack/react-query";
import {useRouter} from "expo-router";
import {useSession} from "@/lib/session";
import {orpc} from "@/lib/api";
import {Action,Line,Panel,QueryState,Screen,StatusChip} from "@/components/mobile-ui";

export default function MyBookingUpdates(){
 const router=useRouter(),session=useSession();
 const q=useQuery({...orpc.portal.overview.queryOptions(),enabled:!!session,staleTime:0});
 return <Screen title="My booking updates" subtitle="Bookings made with your account email"
  refreshing={q.isRefetching} onRefresh={()=>void q.refetch()}>
   <Action kind="quiet" icon="chevron-back" label="Back" onPress={()=>router.canGoBack()?router.back():router.replace("/admin-notifications")}/>
   <QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>
   {q.data?.bookings.length===0&&<Panel><Line muted>No bookings are linked to this email address.</Line></Panel>}
   {!!session&&q.data?.bookings.map(row=><Panel key={row.id}>
    <Line>{row.propertyAddress}</Line><Line muted>{row.inspectionType??"Inspection"} · {row.reference}</Line>
    <Line>{row.confirmedDate??row.requestedDate} · {row.confirmedTime??row.requestedTime}</Line><StatusChip status={row.status}/>
   </Panel>)}
  </Screen>;
}
