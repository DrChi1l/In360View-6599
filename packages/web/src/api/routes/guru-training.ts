import { ORPCError } from "@orpc/server";
import { and,desc,eq,gte,isNull,sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "../database";
import { guruCloudAttempts as attempts, guruTrainingExamples as examples } from "../database/schema";
import { adminOnly } from "../middleware/auth";
import { newId } from "../lib/ids";
import { cleanTenantImage } from "../lib/tenant-image";
import { GURU_LABELS,GURU_ROOMS,normaliseGroup,groupSplit,accuracy } from "../lib/guru-training";

import { GURU_CLOUD_MODEL,GURU_CLOUD_MONTHLY_LIMIT,guruCloudConfigured,suggestCloudLabel } from "../lib/guru-cloud";

const label=z.enum(GURU_LABELS),room=z.enum(GURU_ROOMS);
const group=z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_-]+$/,"Use an anonymous group code, not a property address.");
const own=(owner:string,id:string)=>and(eq(examples.ownerId,owner),eq(examples.id,id));
const summary={id:examples.id,propertyGroup:examples.propertyGroup,split:examples.split,room:examples.room,label:examples.label,description:examples.description,framing:examples.framing,createdAt:examples.createdAt,baseline:examples.baseline,assisted:examples.assisted,model:examples.model,evaluatedAt:examples.evaluatedAt};
const monthStart=()=>{const d=new Date();return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1));};
export const guruTraining={
 cloudStatus:adminOnly.handler(async()=>{
  const [row]=await db.select({n:sql<number>`count(*)::int`}).from(attempts).where(gte(attempts.createdAt,monthStart()));
  return {configured:guruCloudConfigured(),model:GURU_CLOUD_MODEL,used:row?.n??0,limit:GURU_CLOUD_MONTHLY_LIMIT};
 }),
 approvedWording:adminOnly.input(z.object({item:z.string().trim().min(1).max(200)})).handler(async({context,input})=>{
  const rows=await db.select({label:examples.label,description:examples.description}).from(examples).where(and(eq(examples.ownerId,context.user.id),eq(examples.split,"train"),sql`lower(${examples.label}) = lower(${input.item})`)).orderBy(desc(examples.createdAt)).limit(20);
  return [...new Set(rows.map(r=>r.description.trim()).filter(Boolean))].slice(0,5);
 }),
 cloudSuggest:adminOnly.input(z.object({image:z.string().min(4).max(2_000_000),room,framing:z.enum(["overview","detail","ambiguous"]),deidentified:z.literal(true),allowMeteredRequest:z.literal(true),referenceIds:z.array(z.string().max(100)).max(3)})).handler(async({context,input})=>{
  if(!guruCloudConfigured())throw new ORPCError("BAD_REQUEST",{message:"Cloud credentials are not configured."});
  let jpeg:Buffer;try{jpeg=await cleanTenantImage(Buffer.from(input.image,"base64"),"photo",{maxSide:768,quality:78,maxBytes:180000});}catch{throw new ORPCError("BAD_REQUEST",{message:"Invalid photograph."});}
  const references:{label:string;image:string}[]=[];
  for(const id of new Set(input.referenceIds)){const [r]=await db.select({label:examples.label,image:examples.imageJpeg,split:examples.split}).from(examples).where(own(context.user.id,id));if(!r||r.split!=="train")throw new ORPCError("BAD_REQUEST",{message:"Reference not available in your training library."});references.push({label:r.label,image:r.image});}
  await db.transaction(async tx=>{
   await tx.execute(sql`select pg_advisory_xact_lock(hashtext('guru-cloud-project-limit-v1'))`);
   const [row]=await tx.select({n:sql<number>`count(*)::int`}).from(attempts).where(gte(attempts.createdAt,monthStart()));
   if((row?.n??0)>=GURU_CLOUD_MONTHLY_LIMIT)throw new ORPCError("BAD_REQUEST",{message:"Monthly pilot limit reached. Manual reporting and local learning remain available."});
   await tx.insert(attempts).values({id:newId("gca"),ownerId:context.user.id});
  });
  try{return {label:await suggestCloudLabel(jpeg.toString("base64"),input.room,input.framing,references),model:GURU_CLOUD_MODEL,referenceCount:references.length};}catch(e){throw new ORPCError("BAD_GATEWAY",{message:e instanceof Error?e.message:"Cloud suggestion unavailable."});}
 }),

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
