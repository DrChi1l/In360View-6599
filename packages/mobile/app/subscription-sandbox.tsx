import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Action, Line, QueryState, Screen } from "@/components/mobile-ui";
import NativeSubscriptionSandbox from "@/components/native-subscription-sandbox";
import { nativeBillingClient } from "@/lib/native-billing";
import { useSession } from "@/lib/session";

export default function SubscriptionSandbox() {
  const router=useRouter(),session=useSession();
  const q=useQuery({
    queryKey:["native-billing-sandbox",session?.userId],
    enabled:!!nativeBillingClient&&!!session,
    queryFn:()=>nativeBillingClient!.catalog(),
    gcTime:0,retry:false,staleTime:0,
  });
  return <Screen title="Subscription test" subtitle="In360View · store sandbox">
    <Action kind="quiet" icon="chevron-back" label="Back" onPress={()=>router.back()}/>
    {!!nativeBillingClient&&<QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>}
    {q.data?.sandbox?<NativeSubscriptionSandbox key={session?.userId} catalog={q.data}/>:(!nativeBillingClient||q.data)&&<Line>Subscriptions cannot be purchased in this build.</Line>}
  </Screen>;
}
