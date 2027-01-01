import { bodyLimit } from "hono/body-limit";
import { authEmailHook } from "./routes/auth-email-hook";
import { confirmFounding50, founding50Admin, joinFounding50 } from "./routes/founding50";
import type { RouterClient } from "@orpc/server";
import { createApp } from "./__core/app";
import { guruPcChat } from "./routes/guru-pc-chat";
import { claimGuruPcFixture, completeGuruPcFixture, guruPc } from "./routes/guru-pc";
import { guruTraining } from "./routes/guru-training";
import { accountDeletion } from "./routes/account-deletion";
import { captureAppleRevocationToken } from "./routes/apple-account-revocation";
import { account } from "./routes/account";
import { addresses } from "./routes/addresses";
import { bookings } from "./routes/bookings";
import { dashboard } from "./routes/dashboard";
import { documents } from "./routes/documents";
import { invoices } from "./routes/invoices";
import { inspection } from "./routes/inspection";
import { myBookings } from "./routes/my-bookings";
import {reportGallery} from "./routes/report-gallery";
import { photoOpen } from "./routes/photo-open";
import { photos } from "./routes/photos";
import { portal } from "./routes/portal";
import { mobileNotifications, revokeMobileNotificationDevice } from "./routes/mobile-notifications";
import { ping } from "./routes/ping";
import { properties } from "./routes/properties";
import { reportTemplates } from "./routes/report-templates";
import { reportAudit } from "./routes/report-audit";
import { reports } from "./routes/reports";
import { search } from "./routes/search";
import { publicSigning, tenancySigning } from "./routes/tenancy-signing";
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
  founding50Admin,
  mobileNotifications,
  account,
  accountDeletion,
  guruTraining,
  guruPc,
  guruPcChat,
  dashboard,
  bookings,
  myBookings,
  addresses,
  properties,
  reports,
  reportAudit,
  reportTemplates,
  inspection,
  photos,
  signatures,
  tenancySigning,
  documents,
  invoices,
  search,
  tenantReport,
  portal,
};

export type AppRouter = typeof router;
/** Typed client for the router — used by the web and mobile api clients. */
export type AppRouterClient = RouterClient<AppRouter>;

const app = createApp(router);
app.post("/api/auth/send-email",bodyLimit({maxSize:32*1024}),authEmailHook);
app.post("/api/guru-pc/claim",bodyLimit({maxSize:128}),claimGuruPcFixture);
app.post("/api/guru-pc/complete",bodyLimit({maxSize:1024}),completeGuruPcFixture);
app.post("/api/app/notification-device/revoke", bodyLimit({maxSize:512}), revokeMobileNotificationDevice);
app.post("/api/app/apple-revocation-token", bodyLimit({maxSize:8192}), captureAppleRevocationToken);
const waitlistLimit = bodyLimit({ maxSize: 4096 });
app.post("/api/founding-50/join", waitlistLimit, joinFounding50);
app.post("/api/founding-50/confirm", waitlistLimit, confirmFounding50);

app.post("/api/tenancy-signing/open", bodyLimit({maxSize:1024}), publicSigning(false));
app.post("/api/tenancy-signing/sign", bodyLimit({maxSize:2048}), publicSigning(true));

app.post("/api/tenant-report", ingestTenantReport);
app.get("/api/tenant-report/:token", streamTenantReport);

// Used by the inspector app (Supabase bearer token): send a report to a tenant, read their response.
app.post("/api/app/tenant-link", appSendTenantLink);
app.get("/api/app/tenant-link/:reportId", appTenantLinkStatus);

// Photograph links inside downloaded report PDFs — redirects to a freshly
// presigned storage URL so the link never expires.
app.get("/api/photos/:id/open", photoOpen);
app.get("/api/report-gallery/:token",reportGallery);


export default app;
