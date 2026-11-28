import type { RouterClient } from "@orpc/server";
import { createApp } from "./__core/app";
import { account } from "./routes/account";
import { addresses } from "./routes/addresses";
import { bookings } from "./routes/bookings";
import { dashboard } from "./routes/dashboard";
import { appCompliance, compliance, cronComplianceReminders, streamComplianceShare } from "./routes/compliance";
import { documents } from "./routes/documents";
import { appGuru, guru } from "./routes/guru";
import { invoices } from "./routes/invoices";
import { inspection } from "./routes/inspection";
import { myBookings } from "./routes/my-bookings";
import { photoOpen } from "./routes/photo-open";
import { photos } from "./routes/photos";
import { portal } from "./routes/portal";
import { ping } from "./routes/ping";
import { properties } from "./routes/properties";
import { reports } from "./routes/reports";
import { search } from "./routes/search";
import { signatures } from "./routes/signatures";
import {
  appSendTenantLink,
  appTenantLinkStatus,
  ingestTenantReport,
  streamTenantReport,
  tenantReport,
} from "./routes/tenant-report";

// API features are oRPC procedures, one file per feature in ./routes/,
// composed into this router — typed end-to-end via the clients
// (web: src/web/lib/api.ts, mobile: lib/api.ts).
export const router = {
  ping,
  account,
  dashboard,
  bookings,
  myBookings,
  addresses,
  properties,
  reports,
  inspection,
  photos,
  signatures,
  documents,
  invoices,
  search,
  tenantReport,
  portal,
  compliance,
  guru,
};

export type AppRouter = typeof router;
/** Typed client for the router — used by the web and mobile api clients. */
export type AppRouterClient = RouterClient<AppRouter>;

const app = createApp(router);

app.post("/api/app/guru/:action", appGuru);
app.post("/api/app/compliance/:action", appCompliance);
app.get("/api/compliance-share/:token", streamComplianceShare);
app.get("/api/cron/compliance-reminders", cronComplianceReminders);
app.post("/api/cron/compliance-reminders", cronComplianceReminders);
app.post("/api/tenant-report", ingestTenantReport);
app.get("/api/tenant-report/:token", streamTenantReport);

// Used by the inspector app (Supabase bearer token): send a report to a tenant, read their response.
app.post("/api/app/tenant-link", appSendTenantLink);
app.get("/api/app/tenant-link/:reportId", appTenantLinkStatus);

// Photograph links inside downloaded report PDFs — redirects to a freshly
// presigned storage URL so the link never expires.
app.get("/api/photos/:id/open", photoOpen);


export default app;
