import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { chooseReportLogo, DEFAULT_REPORT_LOGO } from "../src/api/lib/domain";

test("default report logo and owner-bound custom logo are accepted by the migrated database", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`CREATE TABLE public.reports (id text PRIMARY KEY, user_id text NOT NULL, report_logo text,
      CONSTRAINT reports_check CHECK (report_logo ~ ('^branding/' || user_id || '/logo_[a-z0-9]+[.]png$')))`);
    const insert = (id: string, logo: string | null) => pg.query("INSERT INTO public.reports VALUES ($1, $2, $3)", [id, "owner1", logo]);
    await insert("existing-null", null);
    await insert("existing-custom", "branding/owner1/logo_abc.png");
    assert.equal(chooseReportLogo("saved", null), DEFAULT_REPORT_LOGO);
    await assert.rejects(insert("old-failure", DEFAULT_REPORT_LOGO), /check constraint/);
    await pg.exec(await readFile(new URL("../drizzle/0034_allow_default_report_logo.sql", import.meta.url), "utf8"));
    await insert("new-default", DEFAULT_REPORT_LOGO);
    await insert("new-custom", "branding/owner1/logo_a123.png");
    await insert("new-null", null);
    for (const bad of ["branding/owner2/logo_a123.png", "https://example.com/logo.png", "", "branding/owner1/../logo_ab.png", "in360view:other"]) {
      await assert.rejects(insert("rejected", bad), /check constraint/);
    }
    const rows = await pg.query<{ count: number }>("SELECT count(*)::int AS count FROM public.reports");
    assert.equal(rows.rows[0].count, 5);
  } finally {
    await pg.close();
  }
}, 30_000);
