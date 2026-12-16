import { ORPCError } from "@orpc/server";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { and, desc, eq, isNull, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import { auditLog, profiles, reportTemplateReferenceObjects as objects, reportTemplates as templates, reportTemplateSnapshots as snapshots, reports, signatures } from "../database/schema";
import { authed } from "../middleware/auth";
import { customReportLogoKey } from "../lib/domain";
import { getObjectBytes, s3 } from "../lib/s3";
import { newId } from "../lib/ids";
import { activeReport } from "../lib/report-archive";
import { latestShare } from "../lib/tenant-store";
import { canManageReportTemplates, reportTemplateStudioEnabled } from "../lib/report-template-studio";
import { reportTemplateBase64Limit, reportTemplateConfigSchema, reportTemplateDraftSchema, reportTemplateTypeSchema } from "../../shared/report-template";
import { parseReportTemplateReference } from "../lib/report-template-files";
import { buildReportPdf } from "../lib/pdf";
import { loadTemplateHouseBytes, loadLogoBytes } from "../lib/brand";

const id = z.string().min(1).max(128);
const access = authed.use(async ({context,next})=>{
  if(!reportTemplateStudioEnabled())throw new ORPCError("NOT_FOUND",{message:"The template studio is not enabled here."});
  if(!canManageReportTemplates(context.user.role))throw new ORPCError("FORBIDDEN",{message:"Report templates are available to clerks and workspace owners."});
  return next({context});
});
const owned=(ownerId:string, templateId:string)=>and(eq(templates.id,templateId),eq(templates.ownerId,ownerId),isNull(templates.archivedAt));
const visible={id:templates.id,name:templates.name,reportType:templates.reportType,config:templates.config,version:templates.version,referenceName:templates.referenceName,updatedAt:templates.updatedAt};
const maximum=12;
const gone=()=>new ORPCError("NOT_FOUND",{message:"Template not found."});
function bucket(){
  const name=process.env.REPORT_TEMPLATE_REFERENCE_BUCKET;
  if(!name||name===process.env.S3_BUCKET)throw new ORPCError("PRECONDITION_FAILED",{message:"Private reference storage is not configured."});
  return name;
}
const accountReferenceBudget=8*1024*1024;
const workspaceReferenceBudget=16*1024*1024;
async function cleanQueued(Bucket:string){
  const rows=await db.select({key:objects.storageKey}).from(objects)
    .where(lte(objects.cleanupAfter,new Date())).orderBy(objects.cleanupAfter).limit(4);
  await Promise.all(rows.map(async({key:Key})=>{
    if(!/^[0-9a-f-]{36}\/templates\/tmpl_[a-z0-9]+\/ref_[a-z0-9]+\.(pdf|docx)$/.test(Key))return;
    try{
      await s3.send(new DeleteObjectCommand({Bucket,Key}),{abortSignal:AbortSignal.timeout(5000)});
      await db.delete(objects).where(and(eq(objects.storageKey,Key),lte(objects.cleanupAfter,new Date())));
    }catch(error){ console.warn("REPORT_TEMPLATE_REFERENCE_CLEANUP_PENDING",{kind:error instanceof Error?error.name:"Unknown"}); }
  }));
}

export const reportTemplates = {
  list: access.input(z.object({reportType:reportTemplateTypeSchema.optional()})).handler(({input,context})=>
    db.select(visible).from(templates).where(and(eq(templates.ownerId,context.user.id),isNull(templates.archivedAt),input.reportType?eq(templates.reportType,input.reportType):undefined)).orderBy(desc(templates.updatedAt)).limit(maximum)),
  save: access.input(reportTemplateDraftSchema.extend({id:id.optional(),expectedVersion:z.number().int().positive().optional()})).handler(async({input,context})=>{
    const {id:templateId,expectedVersion,...draft}=input;
    const ownerId=context.user.id;
    if(templateId){
      if(expectedVersion===undefined)throw new ORPCError("BAD_REQUEST",{message:"Refresh the studio before editing this template."});
      const [row]=await db.update(templates).set({...draft,version:sql`${templates.version}+1`,updatedAt:new Date()})
        .where(and(owned(ownerId,templateId),eq(templates.version,expectedVersion))).returning(visible);
      if(!row)throw new ORPCError("CONFLICT",{message:"This template changed or is unavailable. Refresh and try again."});
      return row;
    }
    return db.transaction(async tx=>{
      await tx.select({id:profiles.id}).from(profiles).where(eq(profiles.id,ownerId)).for("update");
      const rows=await tx.select({id:templates.id}).from(templates).where(and(eq(templates.ownerId,ownerId),isNull(templates.archivedAt))).limit(maximum);
      if(rows.length>=maximum)throw new ORPCError("CONFLICT",{message:"You can keep up to 12 active templates. Archive one first."});
      const [row]=await tx.insert(templates).values({...draft,id:newId("tmpl"),ownerId}).returning(visible);
      return row;
    });
  }),
  archive: access.input(z.object({id})).handler(async({input,context})=>{
    const [row]=await db.select({key:templates.referenceKey}).from(templates).where(owned(context.user.id,input.id));
    if(!row)throw gone();
    const Bucket=row.key?bucket():null;
    const archived=await db.transaction(async tx=>{
      const [updated]=await tx.update(templates).set({archivedAt:new Date(),updatedAt:new Date(),referenceKey:null,referenceName:null,referenceType:null,referenceBytes:null})
        .where(and(owned(context.user.id,input.id),row.key?eq(templates.referenceKey,row.key):isNull(templates.referenceKey))).returning({id:templates.id});
      if(!updated)throw new ORPCError("CONFLICT",{message:"The reference changed. Refresh and try again."});
      if(row.key)await tx.update(objects).set({cleanupAfter:new Date()}).where(eq(objects.storageKey,row.key));
      return updated;
    });
    if(Bucket)await cleanQueued(Bucket).catch(()=>{});
    return archived;
  }),
  upload: access.input(z.strictObject({id,filename:z.string().min(1).max(180),base64:z.string().min(4).max(reportTemplateBase64Limit)})).handler(async({input,context})=>{
    const ownerId=context.user.id;
    const [prior]=await db.select({key:templates.referenceKey}).from(templates).where(owned(ownerId,input.id));
    if(!prior)throw gone();
    let file:ReturnType<typeof parseReportTemplateReference>;
    try{file=parseReportTemplateReference(input.filename,input.base64);}
    catch(error){throw new ORPCError("BAD_REQUEST",{message:error instanceof Error?error.message:"Invalid reference."});}
    const Bucket=bucket();
    const Key=`${ownerId}/templates/${input.id}/${newId("ref")}.${file.extension}`;
    await cleanQueued(Bucket).catch(()=>{});
    await db.transaction(async tx=>{
      await tx.execute(sql`select pg_advisory_xact_lock(217067104)`);
      const [usage]=await tx.select({total:sql<number>`coalesce(sum(${objects.sizeBytes}),0)`,account:sql<number>`coalesce(sum(${objects.sizeBytes}) filter(where ${objects.ownerId}=${ownerId}),0)`}).from(objects);
      if(Number(usage.total)+file.bytes.length>workspaceReferenceBudget||Number(usage.account)+file.bytes.length>accountReferenceBudget)
        throw new ORPCError("CONFLICT",{message:"Reference storage is full. Archive an unused template or import editable settings instead."});
      await tx.insert(objects).values({storageKey:Key,ownerId,sizeBytes:file.bytes.length,cleanupAfter:new Date(Date.now()+600_000)});
    });
    try { await s3.send(new PutObjectCommand({Bucket,Key,Body:file.bytes,ContentType:file.type,ContentDisposition:"attachment",CacheControl:"private, no-store"}),{abortSignal:AbortSignal.timeout(12000)}); }
    catch (error) { console.warn("REPORT_TEMPLATE_REFERENCE_UPLOAD_FAILED",{kind:error instanceof Error?error.name:"Unknown"}); throw new ORPCError("SERVICE_UNAVAILABLE",{message:"Private storage couldn’t save the reference. Your template is unchanged. Try again later."}); }
    // Failed or interrupted uploads are already durably queued. Never delete a
    // key on an ambiguous transaction failure: the reference may have committed.
    const row=await db.transaction(async tx=>{
      const [reserved]=await tx.select({key:objects.storageKey}).from(objects).where(and(eq(objects.storageKey,Key),sql`${objects.cleanupAfter}>now()`)).for("update");
      if(!reserved)throw new ORPCError("CONFLICT",{message:"The upload reservation expired."});
      const [updated]=await tx.update(templates).set({referenceKey:Key,referenceName:file.name,referenceType:file.type,referenceBytes:file.bytes.length,updatedAt:new Date()})
        .where(and(owned(ownerId,input.id),prior.key?eq(templates.referenceKey,prior.key):isNull(templates.referenceKey))).returning(visible);
      if(!updated)throw new ORPCError("CONFLICT",{message:"The template changed while uploading. Refresh and retry."});
      await tx.update(objects).set({cleanupAfter:null}).where(eq(objects.storageKey,Key));
      if(prior.key)await tx.update(objects).set({cleanupAfter:new Date()}).where(eq(objects.storageKey,prior.key));
      return updated;
    });
    await cleanQueued(Bucket).catch(()=>{});
    return row;
  }),
  openReference: access.input(z.object({id})).handler(async({input,context})=>{
    const [row]=await db.select({key:templates.referenceKey,name:templates.referenceName}).from(templates).where(owned(context.user.id,input.id));
    if(!row?.key||!row.name)throw gone();
    const filename=row.name.replace(/[^\x20-\x7e]/g,"_");
    const url=await getSignedUrl(s3,new GetObjectCommand({Bucket:bucket(),Key:row.key,ResponseContentDisposition:`attachment; filename="${filename}"`,ResponseCacheControl:"private, no-store"}),{expiresIn:60});
    return {url};
  }),
  applied: access.input(z.object({reportId:id})).handler(async({input,context})=>{
    const [report]=await db.select({id:reports.id}).from(reports).where(and(eq(reports.id,input.reportId),eq(reports.userId,context.user.id),activeReport));
    if(!report)throw new ORPCError("NOT_FOUND");
    const [row]=await db.select({name:snapshots.templateName,version:snapshots.templateVersion}).from(snapshots).where(eq(snapshots.reportId,report.id));
    return row??null;
  }),
  apply: access.input(z.strictObject({reportId:id,templateId:id.nullable()})).handler(({input,context})=>db.transaction(async tx=>{
    const {reportId,templateId}=input;
    const [report]=await tx.select({type:reports.type,status:reports.status,lockedAt:reports.lockedAt}).from(reports)
      .where(and(eq(reports.id,reportId),eq(reports.userId,context.user.id),activeReport)).for("update");
    if(!report)throw new ORPCError("NOT_FOUND");
    const [signature]=await tx.select({id:signatures.id}).from(signatures).where(eq(signatures.reportId,reportId)).limit(1);
    if(report.status!=="draft"||report.lockedAt||signature||await latestShare(reportId,tx))
      throw new ORPCError("CONFLICT",{message:"Choose a template before completing, signing or sharing the draft."});
    if(templateId){
      const [template]=await tx.select(visible).from(templates).where(owned(context.user.id,templateId));
      if(!template)throw gone();
      if(template.reportType!==report.type)throw new ORPCError("BAD_REQUEST",{message:"Choose a template intended for this report type."});
      const snapshot={sourceTemplateId:template.id,templateName:template.name,templateVersion:template.version,config:reportTemplateConfigSchema.parse(template.config)};
      await tx.insert(snapshots).values({reportId,...snapshot}).onConflictDoUpdate({target:snapshots.reportId,set:snapshot});
    }else await tx.delete(snapshots).where(eq(snapshots.reportId,reportId));
    await tx.update(reports).set({pdfKey:null,pdfGeneratedAt:null,updatedAt:sql`greatest(clock_timestamp() at time zone 'utc', ${reports.updatedAt} + interval '1 millisecond')`}).where(eq(reports.id,reportId));
    await tx.insert(auditLog).values({id:newId("aud"),userId:context.user.id,entityType:"report",entityId:reportId,action:templateId?"report_template_applied":"report_template_reset"});
    return {ok:true};
  })),
  preview: access.input(reportTemplateDraftSchema).handler(async({input,context})=>{
    const [profile]=await db.select({logo:profiles.reportLogo}).from(profiles).where(eq(profiles.id,context.user.id));
    const key=customReportLogoKey(profile?.logo??null);
    const [brand,front,custom]=await Promise.all([loadLogoBytes(),loadTemplateHouseBytes(),key?getObjectBytes(key):null]);
    if(key&&!custom)throw new ORPCError("PRECONDITION_FAILED",{message:"Your logo could not be loaded. Retry or update your account logo."});
    const logo=custom??brand;
    if(!front)throw new ORPCError("PRECONDITION_FAILED",{message:"The fictional preview asset is missing."});
    const bytes=await buildReportPdf({
      reportTemplate:input.config, illustratedSample:true,
      report:{id:"template-studio-fictional",type:input.reportType,status:"draft",reference:"SAMPLE-001",inspectionDate:new Date("2026-01-12T10:00:00Z"),clerkName:"Example Inventories",clerkEmail:null,tenantPresent:false,weather:null,generalCondition:"good",generalCleanliness:"generally_clean",maintenanceIssues:null,tenantObservations:null,summaryNotes:"Fictional design preview. Not an issued report.",completedAt:null,lockedAt:null},
      property:{addressLine1:"Flat 2, Example Court",addressLine2:null,city:null,postcode:"",reference:null,propertyType:"Flat",furnishing:"Unfurnished",bedrooms:1,bathrooms:1,frontPhotoKey:"fictional-house",landlordName:null,landlordEmail:null,tenantName:null,tenantEmail:null,notes:null},
      rooms:[{id:"hall",name:"Entrance / Hallway",condition:"good",cleanliness:"generally_clean",notes:"A faint scuff on the lower frame.",items:[]}],
      photos:[],signatures:[],meters:[],keys:[],previousItems:{},logoBytes:logo,brandLogoBytes:logo,
    },async key=>key==="fictional-house"?front:null);
    return {base64:Buffer.from(bytes).toString("base64")};
  }),
};
