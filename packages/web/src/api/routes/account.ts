import { ORPCError } from "@orpc/server";
import { PNG } from "pngjs";
import { presignGet, putObject } from "../lib/s3";
import { newId } from "../lib/ids";
import { assertEditable, loadReport } from "./reports";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import * as schema from "../database/schema";
import { SELF_ASSIGNABLE_ROLES } from "../lib/domain";
import { authed, withUser } from "../middleware/auth";

export const account = {
  saveLogo: authed.input(z.object({ reportId: z.string().optional(), png: z.string().max(2_400_000) })).handler(async ({ input, context }) => {
    const report = input.reportId ? await loadReport(input.reportId, context.user.id, context.user.role) : null;
    if (report) {
      assertEditable(report);
      if (report.type !== "mid_term") throw new ORPCError("BAD_REQUEST");
    }
    const bytes = Buffer.from(input.png, "base64");
    if (bytes.length < 33 || !bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
        bytes.readUInt32BE(16) > 640 || bytes.readUInt32BE(20) > 640) {
      throw new ORPCError("BAD_REQUEST", { message: "Choose a valid logo image." });
    }
    const image = PNG.sync.read(bytes);
    const key = `branding/${report?.userId ?? context.user.id}/${newId("logo")}.png`;
    await putObject(key, PNG.sync.write(image), "image/png");
    await db.transaction(async tx => {
      if (report) {
        const changed = await tx.update(schema.reports).set({ reportLogo: key, pdfKey: null, pdfGeneratedAt: null, updatedAt: new Date() })
          .where(and(eq(schema.reports.id, report.id), isNull(schema.reports.lockedAt))).returning({ id: schema.reports.id });
        if (!changed.length) throw new ORPCError("CONFLICT", { message: "This report is locked." });
      }
      if (!report || report.userId === context.user.id) {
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
