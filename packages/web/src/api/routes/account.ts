import { ORPCError } from "@orpc/server";
import { PROFILE_PHOTO_LIMIT, readProfilePhoto, writeProfilePhoto, removeProfilePhoto } from "../lib/profile-photo";
import { cleanLogoPng } from "../lib/logo-upload";
import { presignGet, putObject } from "../lib/s3";
import { newId } from "../lib/ids";
import { assertEditable, loadReport } from "./reports";
import { tenantReviewRecord } from "../lib/tenant-review";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { SELF_ASSIGNABLE_ROLES, canSelfChangeRole } from "../lib/domain";
import { authed, withUser } from "../middleware/auth";

export const account = {
  profilePhoto: authed.handler(async ({ context }) => ({
    userId: context.user.id, png: await readProfilePhoto(context.user.id),
  })),
  saveProfilePhoto: authed.input(z.strictObject({ png: z.string().max(PROFILE_PHOTO_LIMIT) })).handler(async ({ input, context }) => ({
    userId: context.user.id, png: await writeProfilePhoto(context.user.id, input.png),
  })),
  removeProfilePhoto: authed.handler(async ({ context }) => {
    await removeProfilePhoto(context.user.id);
    return { userId: context.user.id, png: null };
  }),
  saveLogo: authed.input(z.object({ reportId: z.string().optional(), png: z.string().max(2_400_000) })).handler(async ({ input, context }) => {
    const report = input.reportId ? await loadReport(input.reportId, context.user.id, context.user.role) : null;
    if (report) {
      assertEditable(report);
      if (report.type !== "mid_term") throw new ORPCError("BAD_REQUEST");
      const review=await tenantReviewRecord(report.id);
      const signed=await db.select({id:schema.signatures.id}).from(schema.signatures).where(eq(schema.signatures.reportId,report.id));
      if(review||signed.length)throw new ORPCError("CONFLICT",{message:"Report branding is protected after a signature or tenant review."});
    }
    const bytes = cleanLogoPng(input.png);
    const key = `branding/${report?.userId ?? context.user.id}/${newId("logo")}.png`;
    await putObject(key, bytes, "image/png");
    await db.transaction(async tx => {
      if (report) {
        const changed = await tx.update(schema.reports).set({ reportLogo: key, pdfKey: null, pdfGeneratedAt: null, updatedAt: new Date() })
          .where(and(eq(schema.reports.id, report.id), eq(schema.reports.updatedAt,report.updatedAt), isNull(schema.reports.lockedAt))).returning({ id: schema.reports.id });
        if (!changed.length) throw new ORPCError("CONFLICT", { message: "This report has changed or is locked. Refresh before trying again." });
      }
      if (!report) {
        await tx.update(schema.profiles).set({ reportLogo: key }).where(eq(schema.profiles.id, context.user.id));
      }
    });
    return { url: await presignGet(key) };
  }),
  /** The signed-in user, or null — used to gate the UI. */
  me: withUser.handler(async ({ context }) => {
    if (!context.user) return null;
    const [row] = await db.select().from(schema.profiles).where(eq(schema.profiles.id, context.user.id));
    if (!row) return null;
    const [subscription] = await db
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, row.id));
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      image: null,
      logoUrl: row.reportLogo ? await presignGet(row.reportLogo) : null,
      // The operator list (ADMIN_EMAILS) can grant admin without a database change.
      role: context.user.role ?? row.role ?? "clerk",
      companyName: row.companyName,
      phone: row.phone,
      disabled: row.disabled,
      subscription: subscription ?? null,
    };
  }),

  updateProfile: authed
    .input(
      z.object({
        name: z.string().min(1).max(160).optional(),
        companyName: z.string().max(160).optional().nullable(),
        phone: z.string().max(40).optional().nullable(),
        // "admin" is deliberately not selectable: it would let anyone read every account's data.
        role: z.enum(SELF_ASSIGNABLE_ROLES).optional(),
      }),
    )
    .handler(async ({ input, context }) => {
      if (input.role && !canSelfChangeRole(context.user.role, input.role)) {
        throw new ORPCError("FORBIDDEN", { message: "Contact the administrator to change to an inventory clerk account." });
      }
      const [row] = await db
        .update(schema.profiles)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(schema.profiles.id, context.user.id))
        .returning();
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        role: context.user.role === "admin" ? "admin" : row.role,
        companyName: row.companyName,
        phone: row.phone,
      };
    }),
};
