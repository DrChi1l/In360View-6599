import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { AppRouterClient } from "@template/web";
import { accessToken } from "./session";

import {billingSandboxConfig} from "./native-billing-config";

// Receipt requests are bearer-authenticated and never follow a redirect to another host.
export const hasNativeBillingSandbox=!!billingSandboxConfig;
export const nativeBillingClient=billingSandboxConfig ? (createORPCClient(new RPCLink({
  url:billingSandboxConfig.rpc,
  headers:()=>{const token=accessToken();return token?{Authorization:"Bearer "+token}:{};},
  fetch:(request)=>fetch(request,{redirect:"error"}),
})) as AppRouterClient).nativeBilling : null;
export type NativeTestCatalog=Extract<Awaited<ReturnType<AppRouterClient["nativeBilling"]["catalog"]>>,{sandbox:true}>;
