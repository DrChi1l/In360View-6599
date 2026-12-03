import {useRouter} from "expo-router";
import {useQuery} from "@tanstack/react-query";
import {orpc} from "@/lib/api";
import {Action,Line,QueryState,Screen} from "@/components/mobile-ui";
import {ClientDirectory} from "@/components/client-directory";
export default function Clients(){
 const router=useRouter();const me=useQuery(orpc.account.me.queryOptions());
 return <Screen title="Clients" subtitle="Registered agency and landlord accounts"><Action kind="quiet" icon="chevron-back" label="Back" onPress={()=>router.back()}/><QueryState loading={me.isPending} error={me.isError} retry={()=>void me.refetch()}/>{me.data?.role==="admin"?<><Line muted>Select a client from the delivery screen of any finalised report to publish or email it.</Line><ClientDirectory/></>:me.isSuccess&&<Line>Administrator access required.</Line>}</Screen>;
}
