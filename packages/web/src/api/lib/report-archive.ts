import { sql } from "drizzle-orm";

export const reportArchiveType = "report_owner_archive";
export const reportArchiveId = (reportId: string) => `report-archive:${reportId}`;

// A workspace flag, not a mutation of signed report evidence or published copies.
// Explicit SQL aliases keep PostgreSQL correlation intact in Drizzle single-table projections.
export const isReportArchived = sql<boolean>`exists (
  select 1 from audit_log as archive_event
  where archive_event.entity_type = ${reportArchiveType}
    and archive_event.entity_id = reports.id
    and archive_event.user_id = reports.user_id
    and archive_event.action = 'archived'
)`;
export const activeReport = sql<boolean>`not (${isReportArchived}) and not exists (select 1 from audit_log as offline_job where offline_job.id = 'offline-import:' || reports.id and offline_job.user_id = reports.user_id and offline_job.action = 'pending')`;
export const restoredReport = { action: "restored" } as const;
export const archiveRow = (reportId: string, userId: string) => ({
  id: reportArchiveId(reportId), entityType: reportArchiveType, entityId: reportId, userId, action: "archived",
});
