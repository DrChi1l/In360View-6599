import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { z } from "zod";
import type { Context } from "hono";
import { db } from "../database";
import { adminOnly } from "../middleware/auth";
import { GURU_LABELS } from "../lib/guru-training";
import { guruPcConfig,guruPcFixture,guruPcOwner,guruPcWorkerDigest,newGuruPcPairingCode } from "../lib/guru-pc-auth";

const status=z.object({id:z.string().uuid()});
const reply=z.discriminatedUnion("ok",[
 z.object({id:z.string().uuid(),lease:z.string().uuid(),ok:z.literal(true),suggestion:z.enum(GURU_LABELS)}).strict(),
 z.object({id:z.string().uuid(),lease:z.string().uuid(),ok:z.literal(false)}).strict(),
]);
const enabledOwner=(id:string)=>{
 const cfg=guruPcConfig();
 if(!guruPcOwner(cfg,id))throw new ORPCError("NOT_FOUND");
 return cfg!.owner;
};
type Job={id:string;state:"queued"|"running"|"complete"|"failed";suggestion:string|null};
export const guruPc={
 available:adminOnly.handler(({context})=>({enabled:guruPcOwner(guruPcConfig(),context.user.id)})),
 pair:adminOnly.handler(async({context})=>{
  const owner=enabledOwner(context.user.id),code=newGuruPcPairingCode(),digest=guruPcWorkerDigest("Bearer "+code)!;
  await db.transaction(async tx=>{
   await tx.execute(sql`insert into public.guru_pc_pairings (owner_id,code_digest,paired_until)
    values (${owner}::uuid,${digest},now()+interval '1 hour')
    on conflict(owner_id) do update set code_digest=excluded.code_digest,paired_until=excluded.paired_until`);
   await tx.execute(sql`delete from public.guru_pc_fixture_pilot where owner_id=${owner}::uuid`);
  });
  return {code};
 }),
 disconnect:adminOnly.handler(async({context})=>{
  const owner=enabledOwner(context.user.id);
  await db.transaction(async tx=>{
   await tx.execute(sql`delete from public.guru_pc_pairings where owner_id=${owner}::uuid`);
   await tx.execute(sql`delete from public.guru_pc_fixture_pilot where owner_id=${owner}::uuid`);
  });
  return {ok:true};
 }),
 start:adminOnly.handler(async({context})=>{
  const owner=enabledOwner(context.user.id),id=randomUUID();
  const [job]=await db.execute<Job>(sql`
   insert into public.guru_pc_fixture_pilot as q (owner_id,id,state) select ${owner}::uuid,${id}::uuid,'queued' where exists (
    select 1 from public.guru_pc_pairings where owner_id=${owner}::uuid and paired_until>now())

   on conflict (owner_id) do update set id=excluded.id,state='queued',lease=null,suggestion=null,
     created_at=now(),expires_at=now()+interval '10 minutes'
   where q.expires_at <= now() or (q.state in ('complete','failed') and q.created_at < now()-interval '10 seconds')
   returning id,state,suggestion`);
  if(!job)throw new ORPCError("CONFLICT",{message:"Pair the Windows worker first, or cancel the current test."});
  return job;
 }),
 current:adminOnly.handler(async({context})=>{
  const owner=enabledOwner(context.user.id);
  const [job]=await db.execute<Job>(sql`select id,state,suggestion from public.guru_pc_fixture_pilot where owner_id=${owner}::uuid and expires_at>now()`);
  const [pair]=await db.execute<{paired:boolean}>(sql`select exists(
   select 1 from public.guru_pc_pairings where owner_id=${owner}::uuid and paired_until>now()) as paired`);
  return {job:job??null,paired:pair?.paired===true};
 }),
 cancel:adminOnly.input(status).handler(async({context,input})=>{
  const owner=enabledOwner(context.user.id);
  await db.execute(sql`delete from public.guru_pc_fixture_pilot where owner_id=${owner}::uuid and id=${input.id}::uuid`);
  return {ok:true};
 }),
};

async function workerOwner(c:Context){
 const cfg=guruPcConfig();
 const digest=guruPcWorkerDigest(c.req.header("authorization"));
 if(!cfg||!digest)return null;
 const operators=(process.env.ADMIN_EMAILS??"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
 const [owner]=await db.execute<{id:string}>(sql`select id from public.profiles where id=${cfg!.owner}::uuid and disabled is not true
  and (role='admin' or lower(email) in (select jsonb_array_elements_text(${JSON.stringify(operators)}::jsonb)))`);
 return owner?.id?{id:owner.id,digest}:null;
}
export async function claimGuruPcFixture(c:Context){
 c.header("Cache-Control","private, no-store");
 const owner=await workerOwner(c);
 if(!owner)return c.json({error:"Not found"},404);
 const lease=randomUUID();
 const [job]=await db.execute<{id:string}>(sql`
  update public.guru_pc_fixture_pilot set state='running',lease=${lease}::uuid
  where owner_id=${owner.id}::uuid and state='queued' and expires_at>now()
   and exists (select 1 from public.guru_pc_pairings where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now()) returning id`);
 if(!job){
  const [paired]=await db.execute<{ok:boolean}>(sql`select exists(select 1 from public.guru_pc_pairings
   where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now()) as ok`);
  if(!paired?.ok)return c.json({error:"Not found"},404);
 }
 return c.json({job:job?{id:job.id,lease,fixture:guruPcFixture}:null});
}
export async function completeGuruPcFixture(c:Context){
 c.header("Cache-Control","private, no-store");
 const owner=await workerOwner(c);
 if(!owner)return c.json({error:"Not found"},404);
 const input=reply.safeParse(await c.req.json().catch(()=>null));
 if(!input.success)return c.json({error:"Invalid result"},400);
 const r=input.data;
 const [row]=await db.execute<{id:string}>(sql`
  update public.guru_pc_fixture_pilot set state=${r.ok?"complete":"failed"},suggestion=${r.ok?r.suggestion:null},lease=null
  where owner_id=${owner.id}::uuid and id=${r.id}::uuid and lease=${r.lease}::uuid and state='running' and expires_at>now()
    and exists (select 1 from public.guru_pc_pairings where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now())
  returning id`);
 return row?c.json({ok:true}):c.json({error:"Job is expired, cancelled or already finished"},409);
}
