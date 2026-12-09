import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { profiles } from "./auth-schema";
import type { AgreementSnapshot } from "../../shared/tenancy-signing";
const time = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const tenancyAgreements = pgTable("tenancy_agreements", {
  id: uuid("id").primaryKey(),
  ownerId: uuid("owner_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
  propertyLabel: text("property_label").notNull(),
  snapshot: jsonb("snapshot").$type<AgreementSnapshot>().notNull(),
  hash: text("snapshot_hash").notNull(),
  createdAt: time("created_at").notNull(),
  cancelledAt: time("cancelled_at"),
  completedAt: time("completed_at"),
  ownerSignature: text("owner_signature"),
}, t => [index("tenancy_agreements_owner_created_idx").on(t.ownerId, t.createdAt)]);

export const tenancyAgreementSigners = pgTable("tenancy_agreement_signers", {
  id: uuid("id").primaryKey(),
  agreementId: uuid("agreement_id").notNull().references(() => tenancyAgreements.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  tokenHash: text("token_hash").unique(),
  codeHash: text("code_hash"),
  expiresAt: time("expires_at"),
  openedAt: time("opened_at"),
  signedAt: time("signed_at"),
  signature: text("signature"),
}, t => [index("tenancy_agreement_signers_agreement_idx").on(t.agreementId, t.id)]);
