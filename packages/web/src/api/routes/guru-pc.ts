import {claimPcChat,finishPcChat,pcChatResult} from "./guru-pc-chat";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { z } from "zod";
import type { Context } from "hono";
import { db } from "../database";
import { adminOnly } from "../middleware/auth";
import { GURU_LABELS,GURU_ROOMS } from "../lib/guru-training";
import {cleanTenantImage} from "../lib/tenant-image";
import {stagedPcKey,sealPcPhoto,openPcPhoto,pcPhotoContext} from "../lib/guru-pc-staged";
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
 available:adminOnly.handler(({context})=>({enabled:guruPcOwner(guruPcConfig(),context.user.id),staged:guruPcOwner(guruPcConfig(),context.user.id)&&!!stagedPcKey()})),
 pair:adminOnly.handler(async({context})=>{
  const owner=enabledOwner(context.user.id),code=newGuruPcPairingCode(),digest=guruPcWorkerDigest("Bearer "+code)!;
  await db.transaction(async tx=>{
   await tx.execute(sql`insert into public.guru_pc_pairings (owner_id,code_digest,paired_until)
    values (${owner}::uuid,${digest},now()+interval '1 hour')
    on conflict(owner_id) do update set code_digest=excluded.code_digest,paired_until=excluded.paired_until`);
   await tx.execute(sql`delete from public.guru_pc_fixture_pilot where owner_id=${owner}::uuid`);
   if(process.env.IN360VIEW_GURU_PC_CHAT==="true")await tx.execute(sql`delete from public.guru_pc_chat_pilot where owner_id=${owner}::uuid`);
  });
  return {code};
 }),
 disconnect:adminOnly.handler(async({context})=>{
  const owner=enabledOwner(context.user.id);
  await db.transaction(async tx=>{
   await tx.execute(sql`delete from public.guru_pc_pairings where owner_id=${owner}::uuid`);
   await tx.execute(sql`delete from public.guru_pc_fixture_pilot where owner_id=${owner}::uuid`);
   if(process.env.IN360VIEW_GURU_PC_CHAT==="true")await tx.execute(sql`delete from public.guru_pc_chat_pilot where owner_id=${owner}::uuid`);
  });
  return {ok:true};
 }),
 start:adminOnly.handler(async({context})=>{
  const owner=enabledOwner(context.user.id),id=randomUUID();
  const [job]=await db.execute<Job>(sql`
   insert into public.guru_pc_fixture_pilot as q (owner_id,id,state) select ${owner}::uuid,${id}::uuid,'queued' where exists (
    select 1 from public.guru_pc_pairings where owner_id=${owner}::uuid and paired_until>now())

   on conflict (owner_id) do update set id=excluded.id,state='queued',lease=null,suggestion=null,kind='fixture',staged_room=null,staged_sealed=null,
     created_at=now(),expires_at=now()+interval '10 minutes'
   where q.expires_at <= now() or (q.state in ('complete','failed') and q.created_at < now()-interval '10 seconds')
   returning id,state,suggestion`);
  if(!job)throw new ORPCError("CONFLICT",{message:"Pair the Windows worker first, or cancel the current test."});
  return job;
 }),
 stage:adminOnly.input(z.object({
  image:z.string().min(100).max(500_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  room:z.enum(GURU_ROOMS),stagedOnly:z.literal(true),
 })).handler(async({context,input})=>{
  const owner=enabledOwner(context.user.id),key=stagedPcKey(),id=randomUUID();
  if(!key)throw new ORPCError("NOT_FOUND");
  const raw=Buffer.from(input.image,"base64");
  if(raw[0]!==255||raw[1]!==216||raw[2]!==255)throw new ORPCError("BAD_REQUEST",{message:"Choose a staged JPEG."});
  const photo=await cleanTenantImage(raw,"photo",{maxSide:900,maxBytes:360_000}).catch(()=>null);
  const image=photo?.toString("base64");
  if(!image||image.length>500_000)throw new ORPCError("BAD_REQUEST",{message:"Could not prepare the staged photo."});
  const sealed=sealPcPhoto(key,image,pcPhotoContext(owner,id,input.room));
  const [job]=await db.execute<Job>(sql`
    insert into public.guru_pc_fixture_pilot as q
      (owner_id,id,state,kind,staged_room,staged_sealed,expires_at)
    select ${owner}::uuid,${id}::uuid,'queued','staged',${input.room},${sealed},now()+interval '5 minutes'
    where exists (select 1 from public.guru_pc_pairings where owner_id=${owner}::uuid and paired_until>now())
    on conflict (owner_id) do update set id=excluded.id,state='queued',kind='staged',lease=null,suggestion=null,
      staged_room=excluded.staged_room,staged_sealed=excluded.staged_sealed,created_at=now(),expires_at=excluded.expires_at
    where q.expires_at <= now() or (q.state in ('complete','failed') and q.created_at < now()-interval '10 seconds')
    returning id,state,suggestion`);
  if(!job)throw new ORPCError("CONFLICT",{message:"Pair your PC or cancel the current test first."});
  return job;
 }),
 current:adminOnly.handler(async({context})=>{
  const owner=enabledOwner(context.user.id);
  if(stagedPcKey())await db.execute(sql`delete from public.guru_pc_fixture_pilot
    where owner_id=${owner}::uuid and kind='staged' and staged_sealed is not null and expires_at<=now()`);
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
 const key=stagedPcKey(),canStage=!!key&&c.req.header("x-in360view-guru-worker")==="staged-v1";
 if(key)await db.execute(sql`delete from public.guru_pc_fixture_pilot where owner_id=${owner.id}::uuid
   and kind='staged' and staged_sealed is not null and expires_at<=now()`);
 // Take the encrypted bytes and remove them from the queue in one transaction.
 const job=await db.transaction(async tx=>{
  const [picked]=await tx.execute<{id:string;kind:"fixture"|"staged";staged_room:string|null;staged_sealed:string|null}>(sql`
   select id,kind,staged_room,staged_sealed from public.guru_pc_fixture_pilot
    where owner_id=${owner.id}::uuid and state='queued' and expires_at>now()
      and (kind='fixture' or ${canStage})
      and exists (select 1 from public.guru_pc_pairings where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now())
    for update skip locked`);
  if(!picked)return null;
  const [started]=await tx.execute<{id:string}>(sql`update public.guru_pc_fixture_pilot set state='running',lease=${lease}::uuid,staged_sealed=null
   where owner_id=${owner.id}::uuid and id=${picked.id}::uuid and state='queued' and expires_at>now()
   and exists (select 1 from public.guru_pc_pairings where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now()) returning id`);
  return started?picked:null;
 });
 if(!job){
  const [paired]=await db.execute<{ok:boolean}>(sql`select exists(select 1 from public.guru_pc_pairings
   where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now()) as ok`);
  if(!paired?.ok)return c.json({error:"Not found"},404);
  const chatJob=c.req.header("x-in360view-guru-chat")==="text-v1"?await claimPcChat(owner,lease):null;
  return c.json({job:chatJob});
 }
 if(job.kind==="fixture")return c.json({job:{id:job.id,lease,fixture:guruPcFixture}});
 try {
  if(!key||!job.staged_room||!job.staged_sealed)throw Error("Staged data unavailable.");
  const image=openPcPhoto(key,job.staged_sealed,pcPhotoContext(owner.id,job.id,job.staged_room));
  return c.json({job:{id:job.id,lease,fixture:"staged-01",room:job.staged_room,image}});
 }catch{
  await db.execute(sql`update public.guru_pc_fixture_pilot set state='failed',lease=null
   where owner_id=${owner.id}::uuid and id=${job.id}::uuid and lease=${lease}::uuid`);
  return c.json({job:null});
 }
}
export async function completeGuruPcFixture(c:Context){
 c.header("Cache-Control","private, no-store");
 const owner=await workerOwner(c);
 if(!owner)return c.json({error:"Not found"},404);
 const raw=await c.req.json().catch(()=>null);
 const chat=pcChatResult.safeParse(raw);
 if(chat.success){
  return await finishPcChat(owner,chat.data)?c.json({ok:true}):c.json({error:"Job is expired, cancelled or already finished"},409);
 }
 const input=reply.safeParse(raw);
 if(!input.success)return c.json({error:"Invalid result"},400);
 const r=input.data;
 const [row]=await db.execute<{id:string}>(sql`
  update public.guru_pc_fixture_pilot set state=${r.ok?"complete":"failed"},suggestion=${r.ok?r.suggestion:null},lease=null
  where owner_id=${owner.id}::uuid and id=${r.id}::uuid and lease=${r.lease}::uuid and state='running' and expires_at>now()
    and exists (select 1 from public.guru_pc_pairings where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now())
  returning id`);
 return row?c.json({ok:true}):c.json({error:"Job is expired, cancelled or already finished"},409);
}
