import { sql } from "drizzle-orm";
import { auditLog, reports } from "../database/schema";

export const reportArchiveType = "report_owner_archive";
export const reportArchiveId = (reportId: string) => `report-archive:${reportId}`;

// A workspace flag, not a mutation of signed report evidence or published copies.
export const isReportArchived = sql<boolean>`exists (
  select 1 from ${auditLog}
  where ${auditLog.entityType} = ${reportArchiveType}
    and ${auditLog.entityId} = ${reports.id}
    and ${auditLog.userId} = ${reports.userId}
    and ${auditLog.action} = 'archived'
)`;
export const activeReport = sql<boolean>`not (${isReportArchived})`;
export const restoredReport = { action: "restored" } as const;
export const archiveRow = (reportId: string, userId: string) => ({
  id: reportArchiveId(reportId), entityType: reportArchiveType, entityId: reportId, userId, action: "archived",
});
