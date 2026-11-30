import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { AppRouterClient } from "@template/web";
import { accessToken } from "./session";
// Same server and permission checks as the website; no direct database access.
const link=new RPCLink({url:"https://www.in360view.co.uk/api/rpc",headers:()=>{const token=accessToken();return token?{Authorization:"Bearer "+token}:{};}});
export const client:AppRouterClient=createORPCClient(link);
export const orpc=createTanstackQueryUtils(client);
