import { ORPCError } from "@orpc/server";
import { and,desc,eq,isNull,sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "../database";
import { guruTrainingExamples as examples } from "../database/schema";
import { adminOnly } from "../middleware/auth";
import { newId } from "../lib/ids";
import { cleanTenantImage } from "../lib/tenant-image";
import { GURU_LABELS,GURU_ROOMS,normaliseGroup,groupSplit,accuracy } from "../lib/guru-training";

const label=z.enum(GURU_LABELS),room=z.enum(GURU_ROOMS);
const group=z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_-]+$/,"Use an anonymous group code, not a property address.");
const own=(owner:string,id:string)=>and(eq(examples.ownerId,owner),eq(examples.id,id));
const summary={id:examples.id,propertyGroup:examples.propertyGroup,split:examples.split,room:examples.room,label:examples.label,description:examples.description,framing:examples.framing,createdAt:examples.createdAt,baseline:examples.baseline,assisted:examples.assisted,model:examples.model,evaluatedAt:examples.evaluatedAt};
export const guruTraining={
 list:adminOnly.handler(async({context})=>{
  const rows=await db.select(summary).from(examples).where(eq(examples.ownerId,context.user.id)).orderBy(desc(examples.createdAt)).limit(500);
  const test=rows.filter(r=>r.split==="test");
  return {rows,trainCount:rows.length-test.length,testCount:test.length,...accuracy(test)};
 }),
 create:adminOnly.input(z.object({propertyGroup:group,room,label,description:z.string().trim().max(1500),framing:z.enum(["overview","detail","ambiguous"]),image:z.string().min(4).max(2_000_000),permission:z.literal(true)})).handler(async({context,input})=>{
  const owner=context.user.id;let jpeg:Buffer;
  try{jpeg=await cleanTenantImage(Buffer.from(input.image,"base64"),"photo",{maxSide:1024,quality:83,maxBytes:250000});}catch{throw new ORPCError("BAD_REQUEST",{message:"Could not decode the image. Try a JPEG or PNG photograph."});}
  const hash=createHash("sha256").update(jpeg).digest("hex"),propertyGroup=normaliseGroup(input.propertyGroup);
  return db.transaction(async tx=>{
   // Serialise uploads for this operator to enforce the storage limit.
   await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${owner}))`);
   const [count]=await tx.select({n:sql<number>`count(*)::int`}).from(examples).where(eq(examples.ownerId,owner));
   if((count?.n??0)>=500)throw new ORPCError("BAD_REQUEST",{message:"The initial library limit is 500 photos. Remove unused examples before adding more."});
   const [saved]=await tx.insert(examples).values({id:newId("guru"),ownerId:owner,propertyGroup,split:groupSplit(propertyGroup),room:input.room,label:input.label,description:input.description,framing:input.framing,imageJpeg:jpeg.toString("base64"),imageHash:hash}).onConflictDoNothing().returning({id:examples.id,split:examples.split});
   if(!saved)throw new ORPCError("CONFLICT",{message:"This photograph is already in your training library."});
   return saved;
  });
 }),
 photo:adminOnly.input(z.object({id:z.string().max(100)})).handler(async({context,input})=>{
  const [row]=await db.select({image:examples.imageJpeg}).from(examples).where(own(context.user.id,input.id));
  if(!row)throw new ORPCError("NOT_FOUND");return row;
 }),
 remove:adminOnly.input(z.object({id:z.string().max(100)})).handler(async({context,input})=>{
  await db.delete(examples).where(own(context.user.id,input.id));return {ok:true};
 }),
 export:adminOnly.handler(async({context})=>{
  // Labels/metadata only to avoid oversized responses. Images can be retrieved individually.
  const rows=await db.select(summary).from(examples).where(eq(examples.ownerId,context.user.id)).limit(500);
  return {version:1,rows};
 }),
 nextTest:adminOnly.handler(async({context})=>{
  const owner=context.user.id;
  const [target]=await db.select({id:examples.id,room:examples.room,image:examples.imageJpeg,framing:examples.framing}).from(examples).where(and(eq(examples.ownerId,owner),eq(examples.split,"test"),isNull(examples.evaluatedAt))).orderBy(examples.createdAt).limit(1);
  if(!target)return null;
  const candidates=await db.select({id:examples.id,room:examples.room,label:examples.label,description:examples.description,framing:examples.framing}).from(examples).where(and(eq(examples.ownerId,owner),eq(examples.split,"train"))).orderBy(desc(examples.createdAt)).limit(500);
  // Diverse same-room examples first; do not reveal held-out labels to the worker.
  const ordered=[...candidates.filter(r=>r.room===target.room),...candidates.filter(r=>r.room!==target.room)];
  const unique=new Set<string>();const selected=ordered.filter(r=>{if(unique.has(r.label))return false;unique.add(r.label);return true;}).slice(0,5);
  const references=await Promise.all(selected.map(async r=>{const [p]=await db.select({image:examples.imageJpeg}).from(examples).where(own(owner,r.id));return {...r,image:p?.image??""};}));
  return {...target,references:references.filter(r=>r.image)};
 }),
 saveResult:adminOnly.input(z.object({id:z.string().max(100),model:z.string().min(1).max(100),baseline:label,assisted:label,referenceIds:z.array(z.string().max(100)).max(5)})).handler(async({context,input})=>{
  const owner=context.user.id;
  for(const id of input.referenceIds){const [ref]=await db.select({split:examples.split}).from(examples).where(own(owner,id));if(ref?.split!=="train")throw new ORPCError("BAD_REQUEST",{message:"Invalid training reference."});}
  const [saved]=await db.update(examples).set({baseline:input.baseline,assisted:input.assisted,model:input.model,referenceIds:input.referenceIds,evaluatedAt:new Date()}).where(and(own(owner,input.id),eq(examples.split,"test"),isNull(examples.evaluatedAt))).returning({id:examples.id});
  if(!saved)throw new ORPCError("CONFLICT",{message:"Test already completed or not found."});return saved;
 }),
 resetTests:adminOnly.handler(async({context})=>{
  await db.update(examples).set({baseline:null,assisted:null,model:null,evaluatedAt:null,referenceIds:null}).where(and(eq(examples.ownerId,context.user.id),eq(examples.split,"test")));return {ok:true};
 })
};
