import { eq } from "drizzle-orm";
import { db } from "../database";
import { reportTemplateSnapshots } from "../database/schema";
import { reportTemplateConfigSchema } from "../../shared/report-template";

export function reportTemplateStorageReady(){return process.env.REPORT_TEMPLATE_STORAGE_READY==="1";}
export function reportTemplateStudioEnabled(){return reportTemplateStorageReady()&&process.env.REPORT_TEMPLATE_STUDIO==="1";}
export { canManageReportTemplates } from "../../shared/report-template";

export async function appliedReportTemplate(reportId:string){
  if(!reportTemplateStorageReady())return undefined;
  const [row]=await db.select({config:reportTemplateSnapshots.config}).from(reportTemplateSnapshots).where(eq(reportTemplateSnapshots.reportId,reportId));
  // Never silently substitute a different layout for a report that already selected one.
  return row ? reportTemplateConfigSchema.parse(row.config) : undefined;
}
