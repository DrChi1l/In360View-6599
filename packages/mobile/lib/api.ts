import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { AppRouterClient } from "@template/web";
import { accessToken } from "./session";
import {billingSandboxConfig,isBillingSandboxBuild} from "./native-billing-config";
// Same server and permission checks as the website; no direct database access.
const url=isBillingSandboxBuild?(billingSandboxConfig?.rpc??"https://invalid.invalid/api/rpc"):"https://www.in360view.co.uk/api/rpc";
const link=new RPCLink({url,headers:()=>{const token=accessToken();return token?{Authorization:"Bearer "+token}:{};},...(isBillingSandboxBuild?{fetch:(request:Request)=>fetch(request,{redirect:"error"})}:{})});
export const client:AppRouterClient=createORPCClient(link);
export const orpc=createTanstackQueryUtils(client);
