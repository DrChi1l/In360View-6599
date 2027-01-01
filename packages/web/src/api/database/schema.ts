import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, integer, jsonb, pgTable, real, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { profiles } from "./auth-schema";
import type { ReportTemplateConfig, ReportTemplateType } from "../../shared/report-template";
import type { SpanishAddress } from "../lib/spain-address";

export * from "./auth-schema";

const now = () => new Date();

/** Properties managed by a clerk / agency / landlord account. */
export const properties = pgTable(
  "properties",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    reference: text("reference"),
    addressLine1: text("address_line1").notNull(),
    addressLine2: text("address_line2"),
    city: text("city"),
    postcode: text("postcode").notNull(),
    propertyType: text("property_type"),
    furnishing: text("furnishing"),
    bedrooms: integer("bedrooms").default(0).notNull(),
    bathrooms: integer("bathrooms").default(0).notNull(),
    otherRooms: integer("other_rooms").default(0).notNull(),
    /** The agency account this property is managed for; it sees progress and invoices in its portal. */
    agencyUserId: text("agency_user_id"),
    landlordName: text("landlord_name"),
    landlordEmail: text("landlord_email"),
    tenantName: text("tenant_name"),
    tenantEmail: text("tenant_email"),
    notes: text("notes"),
    /**
     * Front elevation of the property, uploaded against the property itself
     * rather than any one inspection. Used as the cover photograph on every
     * report view and PDF for this property.
     */
    frontPhotoKey: text("front_photo_key"),
    frontPhotoThumbKey: text("front_photo_thumb_key"),
    frontPhotoWidth: integer("front_photo_width"),
    frontPhotoHeight: integer("front_photo_height"),
    frontPhotoUpdatedAt: timestamp("front_photo_updated_at", { mode: "date", precision: 3 }),
    archived: boolean("archived").default(false).notNull(),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [
    index("properties_user_idx").on(t.userId),
    index("properties_postcode_idx").on(t.postcode),
    index("properties_agency_idx").on(t.agencyUserId),
  ],
);

/** Private inspection grouping, distinct from a signed tenancy agreement. */
export const propertyTenancies = pgTable(
  "property_tenancies",
  {
    id: text("id").primaryKey(),
    propertyId: text("property_id").notNull().references(() => properties.id, { onDelete: "cascade" }),
    tenantName: text("tenant_name").notNull(),
    tenantEmail: text("tenant_email"),
    occupantsKey: text("occupants_key").notNull(),
    startDate: date("start_date"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [
    unique("property_tenancies_property_id_unique").on(t.propertyId, t.id),
    uniqueIndex("property_tenancies_names_period_unique").on(t.propertyId, t.occupantsKey, sql`coalesce(${t.startDate}, '0001-01-01'::date)`),
  ],
);

/** An inspection report: check-in, check-out or mid-term. */
export const reports = pgTable(
  "reports",
  {
    id: text("id").primaryKey(),
    propertyId: text("property_id").notNull(),
    userId: text("user_id").notNull(),
    /** check_in | check_out | mid_term */
    type: text("type").notNull(),
    /** draft | completed | signed */
    status: text("status").default("draft").notNull(),
    reference: text("reference"),
    tenancyId: text("tenancy_id"),
    tenancyTenantName: text("tenancy_tenant_name"),
    tenancyTenantEmail: text("tenancy_tenant_email"),
    /** For a check-out: the check-in report it is compared against. */
    baseReportId: text("base_report_id"),
    inspectionDate: timestamp("inspection_date", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
    clerkName: text("clerk_name"),
    clerkEmail: text("clerk_email"),
    tenantPresent: boolean("tenant_present").default(false).notNull(),
    weather: text("weather"),
    generalCondition: text("general_condition"),
    generalCleanliness: text("general_cleanliness"),
    maintenanceIssues: text("maintenance_issues"),
    tenantObservations: text("tenant_observations"),
    summaryNotes: text("summary_notes"),
    reportLogo: text("report_logo"),
    pdfKey: text("pdf_key"),
    pdfGeneratedAt: timestamp("pdf_generated_at", { mode: "date", precision: 3 }),
    completedAt: timestamp("completed_at", { mode: "date", precision: 3 }),
    lockedAt: timestamp("locked_at", { mode: "date", precision: 3 }),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [
    foreignKey({ name:"reports_property_guard_fk", columns:[t.propertyId], foreignColumns:[properties.id] }).onDelete("restrict"),
    index("reports_property_idx").on(t.propertyId),
    index("reports_user_idx").on(t.userId),
    index("reports_status_idx").on(t.status),
    index("reports_tenancy_idx").on(t.tenancyId),
    foreignKey({
      name: "reports_property_tenancy_fk",
      columns: [t.propertyId, t.tenancyId],
      foreignColumns: [propertyTenancies.propertyId, propertyTenancies.id],
    }),
  ],
);

/** Owner-only template drafts. Application never embeds the original uploaded file. */
export const reportTemplates=pgTable("report_templates",{
  id:text("id").primaryKey(),
  ownerId:uuid("owner_id").notNull().references(()=>profiles.id,{onDelete:"cascade"}),
  name:text("name").notNull(),
  reportType:text("report_type").notNull().$type<ReportTemplateType>(),
  config:jsonb("config").notNull().$type<ReportTemplateConfig>(),
  version:integer("version").notNull().default(1),
  referenceKey:text("reference_key"),
  referenceName:text("reference_name"),
  referenceType:text("reference_type"),
  referenceBytes:integer("reference_bytes"),
  archivedAt:timestamp("archived_at",{mode:"date",withTimezone:true}),
  updatedAt:timestamp("updated_at",{mode:"date",withTimezone:true}).notNull().defaultNow(),
}, t=>[index("report_templates_owner_idx").on(t.ownerId,t.archivedAt)]);

export const reportTemplateReferenceObjects=pgTable("report_template_reference_objects",{
  storageKey:text("storage_key").primaryKey(),
  ownerId:uuid("owner_id").notNull(),
  sizeBytes:integer("size_bytes").notNull(),
  cleanupAfter:timestamp("cleanup_after",{mode:"date",withTimezone:true}),
},t=>[index("report_template_objects_cleanup_idx").on(t.cleanupAfter),index("report_template_objects_owner_idx").on(t.ownerId)]);

export const reportTemplateSnapshots=pgTable("report_template_snapshots",{
  reportId:text("report_id").primaryKey().references(()=>reports.id,{onDelete:"cascade"}),
  sourceTemplateId:text("source_template_id").notNull(),
  templateName:text("template_name").notNull(),
  templateVersion:integer("template_version").notNull(),
  config:jsonb("config").notNull().$type<ReportTemplateConfig>(),
});

/** Rooms/areas within a report. */
export const rooms = pgTable(
  "rooms",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id").notNull(),
    name: text("name").notNull(),
    /** Template key, e.g. kitchen, bedroom, bathroom, custom */
    roomType: text("room_type").default("custom").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    condition: text("condition"),
    cleanliness: text("cleanliness"),
    notes: text("notes"),
    /** Clerk has finished this room (drives inspection progress). */
    completed: boolean("completed").default(false).notNull(),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("rooms_report_idx").on(t.reportId)],
);

/** Items/areas inspected within a room. */
export const items = pgTable(
  "items",
  {
    id: text("id").primaryKey(),
    roomId: text("room_id").notNull(),
    reportId: text("report_id").notNull(),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    quantity: integer("quantity").default(1).notNull(),
    condition: text("condition"),
    cleanliness: text("cleanliness"),
    description: text("description"),
    notes: text("notes"),
    /** Check-out only: unchanged | changed | damaged | missing | cleaning_required */
    changeStatus: text("change_status"),
    /** Check-out only: the check-in item this row was copied from. */
    previousItemId: text("previous_item_id"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("items_room_idx").on(t.roomId), index("items_report_idx").on(t.reportId)],
);

/** Photos — always linked to property + report, and optionally room + item. */
export const photos = pgTable(
  "photos",
  {
    id: text("id").primaryKey(),
    propertyId: text("property_id").notNull(),
    reportId: text("report_id"),
    roomId: text("room_id"),
    itemId: text("item_id"),
    /** Set when the photo belongs to a meter reading, a set of keys or an alarm check. */
    meterId: text("meter_id"),
    keyId: text("key_id"),
    alarmId: text("alarm_id"),
    /** S3 keys: full-size (compressed) and thumbnail. */
    storageKey: text("storage_key").notNull(),
    thumbKey: text("thumb_key"),
    contentType: text("content_type").default("image/jpeg").notNull(),
    width: integer("width"),
    height: integer("height"),
    size: integer("size"),
    caption: text("caption"),
    captureTime: text("capture_time"),
    /** Exact SHA-256 of stored evidence, plus optional original before device re-encoding. */
    contentHash: text("content_hash"),
    sourceHash: text("source_hash"),
    sortOrder: integer("sort_order").default(0).notNull(),
    /** Client-generated id so offline queues stay idempotent. */
    clientId: text("client_id"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [
    index("photos_report_idx").on(t.reportId),
    index("photos_room_idx").on(t.roomId),
    index("photos_item_idx").on(t.itemId),
    foreignKey({ name:"photos_property_guard_fk", columns:[t.propertyId], foreignColumns:[properties.id] }).onDelete("restrict"),
    index("photos_property_idx").on(t.propertyId),
  ],
);

/** Meter readings recorded at check-in / check-out. */
export const meterReadings = pgTable(
  "meter_readings",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id").notNull(),
    /** electricity | electricity_night | gas | water | oil | other */
    meterType: text("meter_type").notNull(),
    serialNumber: text("serial_number"),
    reading: text("reading"),
    location: text("location"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("meters_report_idx").on(t.reportId)],
);

/** Keys handed over / returned. */
export const keySets = pgTable(
  "key_sets",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id").notNull(),
    description: text("description").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("keys_report_idx").on(t.reportId)],
);

/** Smoke alarms, CO alarms and other safety equipment checked at the inspection. */
export const alarmChecks = pgTable(
  "alarm_checks",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id").notNull(),
    /** smoke | co | heat | gas | fire_blanket | fire_extinguisher | other */
    alarmType: text("alarm_type").notNull(),
    location: text("location"),
    /** working | not_working | missing | not_tested */
    status: text("status"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("alarms_report_idx").on(t.reportId)],
);

/** Digital signatures against a completed report. */
export const signatures = pgTable(
  "signatures",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id").notNull(),
    /** clerk | tenant | landlord | agent */
    signerRole: text("signer_role").notNull(),
    signerName: text("signer_name").notNull(),
    signerEmail: text("signer_email"),
    /** S3 key of the signature PNG. */
    storageKey: text("storage_key").notNull(),
    statement: text("statement"),
    ipAddress: text("ip_address"),
    signedAt: timestamp("signed_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("signatures_report_idx").on(t.reportId)],
);

/** Scheduled/upcoming inspections shown on the dashboard. */
export const scheduledInspections = pgTable(
  "scheduled_inspections",
  {
    id: text("id").primaryKey(),
    propertyId: text("property_id").notNull(),
    userId: text("user_id").notNull(),
    type: text("type").notNull(),
    scheduledFor: timestamp("scheduled_for", { mode: "date", precision: 3 }).notNull(),
    notes: text("notes"),
    /** scheduled | completed | cancelled */
    status: text("status").default("scheduled").notNull(),
    reportId: text("report_id"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [
    foreignKey({ name:"scheduled_property_guard_fk", columns:[t.propertyId], foreignColumns:[properties.id] }).onDelete("restrict"),
    index("scheduled_user_idx").on(t.userId), index("scheduled_date_idx").on(t.scheduledFor),
  ],
);

/** Subscription state — Stripe-ready, no pricing hard-coded. */
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().unique(),
    /** trial | monthly | annual */
    plan: text("plan").default("trial").notNull(),
    /** trialing | active | past_due | cancelled | expired */
    status: text("status").default("trialing").notNull(),
    /** unpaid | paid | failed | none */
    paymentStatus: text("payment_status").default("none").notNull(),
    seats: integer("seats").default(1).notNull(),
    priceAmount: real("price_amount"),
    currency: text("currency").default("GBP").notNull(),
    trialEndsAt: timestamp("trial_ends_at", { mode: "date", precision: 3 }),
    currentPeriodStart: timestamp("current_period_start", { mode: "date", precision: 3 }),
    currentPeriodEnd: timestamp("current_period_end", { mode: "date", precision: 3 }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    stripePriceId: text("stripe_price_id"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("subscriptions_user_idx").on(t.userId)],
);

/** Audit trail — who did what, needed for locked/signed reports. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    userId: text("user_id"),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(),
    detail: text("detail"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).defaultNow().notNull(),
  },
  (t) => [index("audit_entity_idx").on(t.entityType, t.entityId)],
);

/**
 * Public booking requests submitted from the landing page — a landlord or agent
 * asking for an inventory/inspection visit. No account required to submit.
 */
export const bookingRequests = pgTable(
  "booking_requests",
  {
    id: text("id").primaryKey(),
    reference: text("reference").notNull(),
    /** new | confirmed | declined | done */
    status: text("status").default("new").notNull(),
    /** Requested slot, as picked on the landing page. */
    requestedDate: text("requested_date").notNull(),
    requestedTime: text("requested_time").notNull(),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone").notNull(),
    propertyAddress: text("property_address").notNull(),
    /** GB | ES — null on older bookings means GB. */
    propertyCountry: text("property_country"),
    /** Structured Spanish address (JSON, see lib/spain-address.ts) — Spain is searched by street, not postcode. */
    propertyAddressEs: jsonb("property_address_es").$type<SpanishAddress>(),
    /** Size, as given by the requester. 0 bedrooms = studio; the top option ("6+", "5+", "4+") is stored as that number. */
    bedrooms: integer("bedrooms"),
    bathrooms: integer("bathrooms"),
    receptionRooms: integer("reception_rooms"),
    furnishing: text("furnishing"),
    inspectionType: text("inspection_type"),
    tenantName: text("tenant_name"),
    tenantEmail: text("tenant_email"),
    tenantPhone: text("tenant_phone"),
    accessNotes: text("access_notes"),
    internalNotes: text("internal_notes"),
    /** The slot the office actually booked in — usually the requested one. */
    confirmedDate: text("confirmed_date"),
    confirmedTime: text("confirmed_time"),
    /** When the requester was last emailed that the visit is booked in. */
    confirmationSentAt: timestamp("confirmation_sent_at", { mode: "date", precision: 3 }),
    /** Versions of the booking terms and privacy/retention notice the requester agreed to. */
    termsVersion: text("terms_version"),
    privacyNoticeVersion: text("privacy_notice_version"),
    termsAcceptedAt: timestamp("terms_accepted_at", { mode: "date", precision: 3 }),
    /** Language the booking form and terms were shown in: en | es. The English terms govern. */
    locale: text("locale"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [
    index("booking_status_idx").on(t.status),
    index("booking_date_idx").on(t.requestedDate),
    index("booking_updated_idx").on(t.updatedAt),
  ],
);

/** Private PDF reservations for guest check-out enquiries. Never exposed via PostgREST. */
export const bookingCheckInUploads = pgTable("booking_check_in_uploads", {
  id: text("id").primaryKey(),
  bookingId: text("booking_id").unique().references(() => bookingRequests.id, { onDelete: "set null" }),
  tokenHash: text("token_hash").notNull().unique(),
  contactHash: text("contact_hash").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  expiresAt: timestamp("expires_at", { mode: "date", precision: 3 }).notNull(),
  stagingCleanedAt: timestamp("staging_cleaned_at", { mode: "date", precision: 3 }),
}, (t) => [index("booking_check_in_expiry_idx").on(t.expiresAt)]);

/** Immutable public report snapshots. Only a SHA-256 digest of the bearer token is stored. */
export const tenantReports = pgTable("tenant_reports", {
  id: text("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  sourceReportId: text("source_report_id"),
  snapshot: text("snapshot").notNull(),
  snapshotHash: text("snapshot_hash").notNull(),
  response: text("response").notNull(),
  revision: integer("revision").notNull().default(0),
  declaration: text("declaration"),
  /** Who the link was emailed to, and when. */
  sentTo: text("sent_to"),
  sentAt: timestamp("sent_at", { mode: "date", precision: 3 }),
  reviewDueAt: timestamp("review_due_at", { mode: "date", precision: 3 }),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  submittedAt: timestamp("submitted_at", { mode: "date", precision: 3 }),
});

/** Reservations and verified tenant assets, scoped to exactly one share. */
export const tenantAssets = pgTable(
  "tenant_assets",
  {
    id: text("id").primaryKey(),
    shareId: text("share_id").notNull().references(() => tenantReports.id),
    kind: text("kind").notNull(),
    contentType: text("content_type").notNull(),
    storageKey: text("storage_key").notNull(),
    ready: boolean("ready").notNull().default(false),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("tenant_assets_share_idx").on(t.shareId)],
);

/** Persistent hourly limits, shared across API workers/restarts. No raw IP addresses stored. */
export const tenantRateLimits = pgTable("tenant_rate_limits", {
  key: text("key").primaryKey(),
  hits: integer("hits").notNull().default(1),
  expiresAt: timestamp("expires_at", { mode: "date", precision: 3 }).notNull(),
});

/**
 * Private "My bookings" links emailed to the person who booked. Anyone holding
 * the link sees the bookings made with that email address, so only a SHA-256
 * digest of the token is stored and every link expires.
 */
export const bookingAccessLinks = pgTable(
  "booking_access_links",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    email: text("email").notNull(),
    expiresAt: timestamp("expires_at", { mode: "date", precision: 3 }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("booking_access_email_idx").on(t.email), index("booking_access_expiry_idx").on(t.expiresAt)],
);

/** One line of an invoice: a job (report) or a free-form charge. */
export type InvoiceLine = {
  reportId?: string | null;
  description: string;
  rate: number;
  qty: number;
};

/**
 * Invoices issued by an admin to a client (agency, landlord or clerk account), either for a
 * whole month of completed jobs or for a single job. Lines are stored with the invoice so it
 * never changes after it has been issued, even if a report is edited later.
 */
export const invoices = pgTable(
  "invoices",
  {
    id: text("id").primaryKey(),
    /** Sequential, human-facing number, zero padded: 00006. */
    number: text("number").notNull().unique(),
    /** The account the jobs belong to (optional: an invoice can be free-form). */
    clientUserId: text("client_user_id"),
    clientName: text("client_name").notNull(),
    clientAddress: text("client_address"),
    issueDate: timestamp("issue_date", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
    /** month | job | custom */
    kind: text("kind").default("custom").notNull(),
    /** YYYY-MM for a monthly invoice. */
    periodMonth: text("period_month"),
    lines: jsonb("lines").$type<InvoiceLine[]>().notNull(),
    total: real("total").notNull(),
    currency: text("currency").default("GBP").notNull(),
    /** draft | sent | paid */
    status: text("status").default("draft").notNull(),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", precision: 3 }).$defaultFn(now).notNull(),
  },
  (t) => [index("invoices_client_idx").on(t.clientUserId), index("invoices_issue_idx").on(t.issueDate)],
);

/** Operator-owned consented training data; no customer reports are imported automatically. */
export const guruTrainingExamples = pgTable("guru_training_examples",{
 id:text("id").primaryKey(),ownerId:text("owner_id").notNull(),propertyGroup:text("property_group").notNull(),
 split:text("split").notNull(),room:text("room").notNull(),label:text("label").notNull(),description:text("description").notNull(),
 framing:text("framing").notNull(),imageJpeg:text("image_jpeg").notNull(),imageHash:text("image_hash").notNull(),
 createdAt:timestamp("created_at",{withTimezone:true,mode:"date"}).notNull().defaultNow(),
 baseline:text("baseline"),assisted:text("assisted"),model:text("model"),evaluatedAt:timestamp("evaluated_at",{withTimezone:true,mode:"date"}),referenceIds:jsonb("reference_ids").$type<string[]>(),
},t=>[index("guru_training_owner_idx").on(t.ownerId,t.createdAt)]);

export const guruCloudAttempts=pgTable("guru_cloud_attempts",{id:text("id").primaryKey(),ownerId:text("owner_id").notNull(),createdAt:timestamp("created_at",{withTimezone:true,mode:"date"}).notNull().defaultNow()},t=>[index("guru_cloud_attempts_date_idx").on(t.createdAt)]);

export const reportPhotoGalleries=pgTable("report_photo_galleries",{id:text("id").primaryKey(),reportId:text("report_id").notNull().references(()=>reports.id,{onDelete:"cascade"}),manifest:jsonb("manifest").notNull().$type<import("../lib/gallery-manifest").GalleryManifest>(),createdAt:timestamp("created_at",{withTimezone:true,mode:"date"}).defaultNow().notNull(),revokedAt:timestamp("revoked_at",{withTimezone:true,mode:"date"})},t=>[index("report_photo_galleries_report_idx").on(t.reportId)]);


// Private waitlist tables. Public access is through verified-email endpoints only.
export const founding50Waitlist = pgTable("founding50_waitlist", {
  email: text("email").primaryKey(),
  firstName: text("first_name").notNull(),
  role: text("role").notNull(),
  device: text("device"),
  practiceSession: boolean("practice_session").notNull().default(false),
  requestedAt: timestamp("requested_at", {withTimezone:true}).notNull().defaultNow(),
  ipKey: text("ip_key"),
  tokenHash: text("token_hash").unique(),
  verifiedAt: timestamp("verified_at", {withTimezone:true}),
  position: integer("position").unique(),
}, t=>[
  index("founding50_requested_idx").on(t.requestedAt).where(sql`${t.verifiedAt} is null`),
  check("founding50_waitlist_email_check",sql`length(${t.email}) between 3 and 254 and ${t.email} = lower(${t.email})`),
  check("founding50_waitlist_first_name_check",sql`length(${t.firstName}) between 1 and 80`),
  check("founding50_waitlist_role_check",sql`${t.role} in ('clerk','aspiring','landlord','agent','other')`),
  check("founding50_waitlist_device_check",sql`${t.device} in ('ios','android','both','web')`),
  check("founding50_waitlist_position_check",sql`${t.position} > 0`),
  check("founding50_waitlist_verified_position_check",sql`(${t.verifiedAt} is null) = (${t.position} is null)`),
  check("founding50_waitlist_verified_token_check",sql`${t.verifiedAt} is null or (${t.tokenHash} is null and ${t.ipKey} is null)`),
]).enableRLS();

export const founding50Counter = pgTable("founding50_counter", {
  singleton: boolean("singleton").primaryKey().default(true),
  lastPosition: integer("last_position").notNull().default(0),
}, t=>[
  check("founding50_counter_singleton_check",sql`${t.singleton}`),
  check("founding50_counter_last_position_check",sql`${t.lastPosition} >= 0`),
]).enableRLS();

export const founding50Attempts = pgTable("founding50_send_attempts", {
  ipKey: text("ip_key").notNull(),
  requestedAt: timestamp("requested_at",{withTimezone:true}).notNull().defaultNow(),
}, t=>[index("founding50_attempts_time_idx").on(t.requestedAt)]).enableRLS();

export * from "./tenancy-signing-schema";

export const accountDeletionRequests = pgTable("account_deletion_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").unique(),
  contactEmail: text("contact_email"),
  requestedAt: timestamp("requested_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
  appleRevocationStatus: text("apple_revocation_status").$type<"none"|"pending"|"revoked"|"manual_required">().default("none").notNull(),
});

/** Access restricted to the server; provider credentials are encrypted with an
 * independent application key. Never include in client-facing selections. */
export const appleAccountRevocationTokens = pgTable("apple_account_revocation_tokens", {
  userId: uuid("user_id").primaryKey(),
  appleSubject: text("apple_subject").notNull(),
  clientId: text("client_id").notNull(),
  encryptedToken: text("encrypted_token").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
});
