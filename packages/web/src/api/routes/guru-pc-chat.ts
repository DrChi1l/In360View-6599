import {randomUUID} from "node:crypto";
import {sql} from "drizzle-orm";
import {ORPCError} from "@orpc/server";
import {z} from "zod";
import {db} from "../database";
import {adminOnly} from "../middleware/auth";
import {guruPcConfig,guruPcOwner} from "../lib/guru-pc-auth";
import {stagedPcKey,sealPcPhoto,openPcPhoto,pcPhotoContext} from "../lib/guru-pc-staged";

const uuid=z.string().uuid();
const answer=z.string().trim().min(1).max(1200).regex(/^[^\x00-\x08\x0b\x0c\x0e-\x1f\x7f]*$/u);
export const pcChatResult=z.discriminatedUnion("ok",[
 z.object({mode:z.literal("chat"),id:uuid,lease:uuid,ok:z.literal(true),answer}).strict(),
 z.object({mode:z.literal("chat"),id:uuid,lease:uuid,ok:z.literal(false)}).strict(),
]);
type WorkerOwner={id:string;digest:string};
type Status="queued"|"running"|"complete"|"failed";
function chatKey(){return process.env.IN360VIEW_GURU_PC_CHAT==="true"?stagedPcKey():null;}
function settings(id:string){
 const cfg=guruPcConfig(),key=chatKey();
 if(!guruPcOwner(cfg,id)||!key)throw new ORPCError("NOT_FOUND");
 return {owner:cfg!.owner,key};
}
export const guruPcChat={
 available:adminOnly.handler(async({context})=>{
  const cfg=guruPcConfig();
  if(!guruPcOwner(cfg,context.user.id)||!chatKey())return {enabled:false,paired:false};
  const [row]=await db.execute<{paired:boolean}>(sql`select exists(select 1 from public.guru_pc_pairings
    where owner_id=${cfg!.owner}::uuid and paired_until>now()) as paired`);
  return {enabled:true,paired:row?.paired===true};
 }),
 ask:adminOnly.input(z.object({question:z.string().trim().min(3).max(500),noPersonalDetails:z.literal(true)}).strict()).handler(async({context,input})=>{
  const {owner,key}=settings(context.user.id),id=randomUUID();
  const question=sealPcPhoto(key,input.question,pcPhotoContext(owner,id,"chat:question"));
  const [row]=await db.execute<{id:string}>(sql`
   insert into public.guru_pc_chat_pilot as q (owner_id,id,state,question_sealed)
   select ${owner}::uuid,${id}::uuid,'queued',${question}
   where exists (select 1 from public.guru_pc_pairings where owner_id=${owner}::uuid and paired_until>now())
   on conflict(owner_id) do update set id=excluded.id,state='queued',question_sealed=excluded.question_sealed,
    answer_sealed=null,lease=null,created_at=now(),expires_at=now()+interval '5 minutes'
   where q.expires_at<=now() or (q.state in ('complete','failed') and q.created_at<now()-interval '3 seconds') returning id`);
  if(!row)throw new ORPCError("CONFLICT",{message:"Pair your PC first, or wait for the previous question."});
  return row;
 }),
 result:adminOnly.input(z.object({id:uuid})).handler(async({context,input})=>{
  const {owner,key}=settings(context.user.id);
  const [row]=await db.execute<{state:Status;answer_sealed:string|null}>(sql`
   select state,answer_sealed from public.guru_pc_chat_pilot
   where owner_id=${owner}::uuid and id=${input.id}::uuid and expires_at>now()`);
  if(!row)return {state:"expired" as const,answer:null};
  try{
   return {state:row.state,answer:row.state==="complete"&&row.answer_sealed?openPcPhoto(key,row.answer_sealed,pcPhotoContext(owner,input.id,"chat:answer")):null};
  }catch{return {state:"failed" as const,answer:null};}
 }),
 cancel:adminOnly.input(z.object({id:uuid})).handler(async({context,input})=>{
  const {owner}=settings(context.user.id);
  await db.execute(sql`delete from public.guru_pc_chat_pilot where owner_id=${owner}::uuid and id=${input.id}::uuid`);
  return {ok:true};
 }),
};

export async function claimPcChat(owner:WorkerOwner,lease:string){
 const key=chatKey();if(!key)return null;
 const q=await db.transaction(async tx=>{
  const [next]=await tx.execute<{id:string;question_sealed:string|null}>(sql`
    select id,question_sealed from public.guru_pc_chat_pilot where owner_id=${owner.id}::uuid and state='queued' and expires_at>now()
     and exists (select 1 from public.guru_pc_pairings where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now())
    for update skip locked`);
  if(!next)return null;
  const [started]=await tx.execute<{id:string}>(sql`
   update public.guru_pc_chat_pilot set state='running',lease=${lease}::uuid,question_sealed=null
    where owner_id=${owner.id}::uuid and id=${next.id}::uuid and state='queued' and expires_at>now()
     and exists (select 1 from public.guru_pc_pairings where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now()) returning id`);
  return started?next:null;
 });
 if(!q)return null;
 try{
  if(!q.question_sealed)throw Error("No question");
  return {id:q.id,lease,fixture:"chat-01",question:openPcPhoto(key,q.question_sealed,pcPhotoContext(owner.id,q.id,"chat:question"))};
 }catch{
  await db.execute(sql`update public.guru_pc_chat_pilot set state='failed',lease=null
   where owner_id=${owner.id}::uuid and id=${q.id}::uuid and lease=${lease}::uuid`);
  return null;
 }
}
export async function finishPcChat(owner:WorkerOwner,r:z.infer<typeof pcChatResult>){
 const key=chatKey();if(!key)return false;
 const sealed=r.ok?sealPcPhoto(key,r.answer,pcPhotoContext(owner.id,r.id,"chat:answer")):null;
 const [row]=await db.execute<{id:string}>(sql`
  update public.guru_pc_chat_pilot set state=${r.ok?"complete":"failed"},answer_sealed=${sealed},lease=null
  where owner_id=${owner.id}::uuid and id=${r.id}::uuid and lease=${r.lease}::uuid and state='running' and expires_at>now()
   and exists (select 1 from public.guru_pc_pairings where owner_id=${owner.id}::uuid and code_digest=${owner.digest} and paired_until>now()) returning id`);
 return !!row;
}
