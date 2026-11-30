import { eq } from "drizzle-orm";
import { db } from "../database";
import { profiles } from "../database/schema";
import { resolveReportBranding } from "./domain";
export async function resolveReportLogo(report: { userId: string; type: string; reportLogo: string | null; lockedAt: unknown }) {
  if (report.lockedAt || (report.type === "mid_term" && report.reportLogo)) return resolveReportBranding(report, null);
  const [owner] = await db.select({ logo: profiles.reportLogo }).from(profiles).where(eq(profiles.id, report.userId));
  return resolveReportBranding(report, owner?.logo);
}
