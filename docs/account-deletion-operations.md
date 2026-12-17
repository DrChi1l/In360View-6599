# Account deletion operations

The public request URL is `https://www.in360view.co.uk/delete-account`. It accepts an authenticated
request without requiring reinstall, a support email, or a call. On iPhone and Android use Account →
Delete account. Users see a request reference immediately. The request is **not** a deletion or a
subscription cancellation. Don't advertise public store availability based on an internal test.

## Release gate

1. Apply the additive `0031_account_deletion_requests.sql` migration to the correct project on approval.
   Check that the queue has RLS enabled and no direct browser role grants. The API uses the trusted
   database connection; verify it can check the relevant Auth identity in `auth.users`.
2. Confirm the named company operator has a verified sign-in email in `ADMIN_EMAILS` and
   `NOTIFY_EMAIL` routes to the monitored business inbox. Ordinary workspace admins are not operators.
   Verify supplier email configuration and that completion messages are accepted. If mail is unavailable,
   the private queue is authoritative; monitor it directly. Never test on a real customer account.
3. Set server-only `ACCOUNT_DELETION_ENABLED=1` on the intended environment after these checks.
   Deploy the website/backend before shipping native builds. Submit the public URL with Play Data safety.
4. Assign an operator to check the queue every working day and respond within the published time. If
   additional time is needed, notify the requester promptly with the reason and expected completion.
   Rehearse on a fictional account end to end (including email receipt, no access via old sessions,
   and a second workspace unaffected) before accepting public requests.

## Fulfil an actual request

- Only process a verified request in **Account → Delete account → Review deletion requests**.
  Match the exact account ID and request reference. Do not process an unverified address, delete
  any other person's account, or act on a report merely because the requester can see it.
- Confirm the scope and distinguish the account's own records from data held for another controller.
  Review billing and active subscriptions separately. Identify any lawful retention requirement and
  its duration before acting; tell the requester what will be kept and why. Neither a signature nor
  a label of “archive” alone makes every report exempt from deletion.
- Prepare a scoped inventory with a second check before any irreversible operation. Review the login
  profile, contact and preference records; owned workspaces and dependent reports, rooms, photos,
  documents, drafts and publishing/tenant links; templates and uploads; Guru data and local/offline
  files; bookings, subscriptions and invoices; and processors and applicable backups. Follow the
  applicable deletion/retention procedures for each store. Remove only authorised records and object
  keys; avoid touching another organisation's records. Revoke affected access/share links. Handle
  device-resident copies separately: the service cannot erase files saved to another phone's camera roll.
- Remove the matching Auth user as the final account-removal step, after required data has been
  erased or lawfully retained. Revoke sessions and verify the old account can no longer access service
  data. Do not use “disable”, sign-out, or an Auth-only deletion as a substitute for the full process.
- Confirm in the private queue only once deletion, third-party work and retention notices are complete.
  The endpoint refuses to complete while the Auth user still exists and leaves the request open if
  email delivery cannot be handed to the provider. After acceptance it clears the queue's contact
  email and account ID, retaining only the random reference and timing. Track any subsequent bounce
  in the mail provider. Review non-identifying receipts under your normal retention policy.

The queue has no bulk delete or automatic purge. Do not enable it unless the operator owns this
process. If sales introduce app-store billing or Sign in with Apple, review cancellation and
token-revocation requirements before submitting those changes.
