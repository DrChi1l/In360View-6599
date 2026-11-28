import { ORPCError } from "@orpc/server";
import type { Context } from "hono";
import { z } from "zod";
import { CLEANLINESS, CONDITIONS, describe, fix, rate } from "../guru/engine";
import { loadGuru } from "../guru/load";
import type { GuruModel } from "../guru/model";
import { tenantLimit } from "../lib/tenant-store";
import { authed, currentUser } from "../middleware/auth";

/** GURU runs inside this server (see ../guru/): our own model, no third-party service. */
async function withModel<T>(job: (model: GuruModel) => T): Promise<T> {
  let model: GuruModel;
  try {
    model = await loadGuru();
  } catch (e) {
    console.error("GURU model could not be loaded", e);
    throw new ORPCError("SERVICE_UNAVAILABLE", { message: "GURU is not available: its model file has not been uploaded." });
  }
  return job(model);
}

const fixIn = z.object({ text: z.string().min(1).max(2000) });
const rateIn = z.object({ text: z.string().min(1).max(600) });
const describeIn = z.object({
  item: z.string().min(1).max(80),
  finish: z.string().max(80).optional().default(""),
  condition: z.enum(CONDITIONS),
  cleanliness: z.enum(CLEANLINESS),
  notes: z.string().max(400).optional().default(""),
});

export const guru = {
  fix: authed.input(fixIn).handler(({ input }) => withModel((m) => fix(m, input.text))),
  rate: authed.input(rateIn).handler(({ input }) => withModel((m) => rate(m, input.text))),
  describe: authed.input(describeIn).handler(({ input }) => withModel((m) => describe(m, input))),
};

/** POST /api/app/guru/:action (fix | rate | describe) for the inspector app (Supabase bearer token). */
export async function appGuru(c: Context) {
  c.header("Cache-Control", "no-store");
  const user = await currentUser(c.req.raw.headers);
  if (!user || user.disabled) return c.json({ error: "Sign in to continue." }, 401);
  try {
    await tenantLimit(c.req.raw.headers, "app-guru", 600, user.id);
  } catch {
    return c.json({ error: "Too many GURU requests this hour." }, 429);
  }
  const action = c.req.param("action") ?? "";
  const body: unknown = await c.req.json().catch(() => null);
  const invalid = () => c.json({ error: "Invalid request." }, 400);
  try {
    if (action === "fix") {
      const p = fixIn.safeParse(body);
      return p.success ? c.json(await withModel((m) => fix(m, p.data.text))) : invalid();
    }
    if (action === "rate") {
      const p = rateIn.safeParse(body);
      return p.success ? c.json(await withModel((m) => rate(m, p.data.text))) : invalid();
    }
    if (action === "describe") {
      const p = describeIn.safeParse(body);
      return p.success ? c.json(await withModel((m) => describe(m, p.data))) : invalid();
    }
    return c.json({ error: "Not found." }, 404);
  } catch (e) {
    return c.json({ error: e instanceof ORPCError ? e.message : "GURU is unavailable." }, 503);
  }
}
