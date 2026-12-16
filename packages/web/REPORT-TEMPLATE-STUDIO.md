# In360View report template studio — staged rollout

No production deployment or data migration is part of this handoff.

## What it changes
- Clerks and workspace owners create reusable cover presets, adjust title font, accent, title and image framing, and preview a fictional PDF rendered by the real export engine. Uses the existing account/report logo. The renderer keeps headings, entries, photo evidence, notices and signatures in the established body flow.
- An In360View JSON settings file imports as editable settings. PDF and DOCX are private blank design references and are never interpreted into layout, executed or copied into exports. Limit: 2 MiB; one per template; 12 active templates per account.
- Apply a matching cover per draft before completion, signing or tenant review. A snapshot isolates the applied copy from later edits or archiving. No automatic changes to other drafts and no stored issued PDF rewrite. The authoring path is web-only; a synced report with an applied template uses the existing shared PDF export.
- Current application uses per-account ownership. Does not add template sharing, automatic workspace defaults or arbitrary uploaded fonts.

## Staging steps, not production
1. Apply `drizzle/0030_report_template_studio.sql` to an isolated project. The tables are inaccessible to anonymous and authenticated Supabase client roles; the app verifies identity and ownership server-side.
2. Provision a dedicated **private**, unlisted object bucket with 2 MiB maximum and PDF/DOCX MIME types, scoped service credentials, and no client access policies. Set `REPORT_TEMPLATE_REFERENCE_BUCKET`; it must differ from the existing photo bucket. Verify attachment content-disposition, short-link expiry, removal after replacement/archive and only owner access. Attachment replacements and archive queue automatic retries on subsequent template storage actions; account deletion queues orphaned references too. The introductory storage cap is 16 MiB across the beta and 8 MiB per account, inclusive of cleanup reservations. Check the cleanup queue during beta operations. Do not share keys with real tenant evidence.
3. Set `REPORT_TEMPLATE_STORAGE_READY=1` for schema-enabled exports, `REPORT_TEMPLATE_STUDIO=1` for server authoring, and `VITE_REPORT_TEMPLATE_STUDIO=1` for web controls. All default off. After adoption, keep storage-ready on if temporarily disabling authoring, so previously applied covers can still render.
4. Exercise two isolated accounts, signed and invited reports, and offline sync/export with fictional records. Test the implemented outcomes with `bun test tests/report-template-studio.test.ts` in a separate Bun test invocation (real RPC and isolated PostgreSQL, mocked object storage). For the standalone local design review, build the web app with the Vite flag and run `node build-tools/report-template-review.mjs /tmp/in360view-template-review.html`.

Public enablement requires an explicit new approval after review.
