# Guru Beta: acceptance checklist

Use a test account and synthetic property information in the preview. Do not add real tenant data or modify live reports. A preview may share the production backend: confirm isolation first.

## Browser checks
- Public homepage and price page: open/close Guru on desktop and mobile, ask a known question in English and Spanish, ask an unknown question, follow prices and booking links.
- Clerk report: create a new synthetic check-in; select ratings, inspect category-specific comments, confirm that no defects are preselected, apply a draft, save and reopen. Confirm existing notes are retained and rejected if the 4,000-character limit would be exceeded.
- Compare: create a linked check-out, record changed ratings, review the comparison, explicitly add it to notes. Confirm no inference for missing or N/A values.
- Review: confirm incomplete rooms and missing notes/photos appear; check that a fully assessed report is not described as legally compliant.
- Locked reports: verify that Guru editing actions are unavailable after signing a synthetic report and that API-level authorisation still rejects edits.
- Admin: open Account > Guru Management. Verify a non-admin cannot view the page. This is a read-only overview; it is not a global settings or usage system.
- Check existing PDF, signature, booking and tenant-link workflows for regressions.

## Automated tests
From the repository root, with dependencies installed:
- bun test packages/web/tests/guru.test.ts packages/web/tests/guru-faq.test.ts
- node --test tools/guru-local/guru.test.mjs
- cd packages/web && bun run build

These commands do not require customer data for the isolated Guru tests. The local model tests use mocked responses, not live inference. Do not use a production database for other integration tests.

## Customer launch gates
1. Test preview and confirm its backend isolation.
2. Confirm permissions and signed-report handling.
3. Invite 5–10 pilot clerks, measure time saved and corrections per report.
4. Publish only implemented features. Do not advertise photo analysis as available until evaluated and connected.
5. Keep the rule-based fallback independent from any future model service.


## Local intelligence experiment
- Start Studio on loopback; verify it is unreachable from another device and that non-local origins are refused.
- Test synthetic rewrite and photo cases, unsupported image formats, and unavailable Ollama.
- In an isolated Vite development instance, paste a valid draft package into an unsigned item, review verification prompts, and confirm explicit approval is necessary. Check that invalid packages and oversized notes cannot be applied.
- Confirm the importer is not present in a Vercel preview or signed report.
- Test the live model against labelled evidence before promoting anything to production.

## Public demo and model evaluation
- Open /guru-demo without signing in. Test selection, approval, comparison and reset. Confirm no reports, data submissions or AI API calls occur.
- Run the synthetic text evaluation and record human review results. See EVALUATION.md for photo evaluation and proposed quality gates.
