import { ORPCError } from "@orpc/server";
import type { Context } from "hono";
import { z } from "zod";
import { db } from "../database";
import { authed } from "../middleware/auth";
import { tenancySigningStore } from "../lib/tenancy-signing-service";
import { createSigningInput, signInput, tenantAccess, tenantSignInput } from "../../shared/tenancy-signing";

const service = tenancySigningStore(db);
const enabled = () => process.env.TENANCY_SIGNING_ENABLED === "1";
const landlord = authed.use(async ({context,next})=>{
  if (context.user.role !== "landlord") throw new ORPCError("FORBIDDEN");
  return next({context});
});
const open = landlord.use(async ({context,next})=>{
  if (!enabled()) throw new ORPCError("NOT_FOUND", {message:"Signing is not enabled on this site."});
  return next({context});
});
const one = z.object({id:z.uuid()});
export const tenancySigning = {
  available: landlord.handler(() => ({enabled:enabled()})),
  create: open.input(createSigningInput).handler(({context,input})=>service.create(context.user.id,input.draft)),
  list: open.input(z.object({offset:z.number().int().min(0).max(100000)})).handler(({context,input})=>service.list(context.user.id,input.offset)),
  detail: open.input(one).handler(({context,input})=>service.get(context.user.id,input.id)),
  issue: open.input(one.extend({signerId:z.uuid()})).handler(({context,input})=>service.issue(context.user.id,input.id,input.signerId)),
  cancel: open.input(one).handler(({context,input})=>service.cancel(context.user.id,input.id)),
  sign: open.input(one.merge(signInput)).handler(({context,input})=>service.signOwner(context.user.id,input.id,input)),
};

export function publicSigning(sign: boolean) {
  return async (c: Context) => {
    c.header("Cache-Control","private, no-store, max-age=0");
    c.header("Referrer-Policy","no-referrer");
    c.header("X-Robots-Tag","noindex, nofollow");
    if (!enabled()) return c.json({message:"This agreement or invitation isn’t available."},404);
    const raw = await c.req.json().catch(()=>null);
    const signature = sign ? tenantSignInput.safeParse(raw) : null;
    const input = tenantAccess.safeParse(raw && typeof raw === "object" ? {token:raw.token,code:raw.code} : raw);
    if (!input.success || (signature && !signature.success)) return c.json({message:"Enter the invitation details exactly as provided."},400);
    try {
      const {token,code} = input.data;
      return c.json(await service.tenant(token,code,signature?.success ? signature.data : undefined));
    } catch (e) {
      if (e instanceof ORPCError) {
        if (e.code === "NOT_FOUND") return c.json({message:"This agreement or invitation isn’t available. Check the access code or ask the landlord for a new invitation."},404);
        if (e.code === "CONFLICT") return c.json({message:e.message},409);
        if (e.code === "BAD_REQUEST") return c.json({message:e.message},400);
      }
      return c.json({message:"Unable to open the agreement right now. Please try again."},500);
    }
  };
}
