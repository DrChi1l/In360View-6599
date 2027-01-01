# Sign in with Apple account deletion (candidate; not deployed)

The existing deletion process accepts authenticated, account-scoped requests
and expects an operator to review user data, storage, legal-retention and billing,
then delete the sign-in account and send a completion email. No change here
automatically deletes user data, disables accounts, or bypasses this process.

Apple requires revoking credentials where available. For a user whose Apple
tokens cannot be retrieved, Apple TN3194 still requires deletion plus manual
revocation directions. See:
- https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/
- https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple
- https://support.apple.com/en-gb/102571
- https://supabase.com/docs/guides/auth/social-sign-in#provider-tokens

## Deployment prerequisites

Do not deploy/claim automatic revocation before verifying all of these:

1. Apply the reviewed additive migration `0035_apple_account_revocation.sql`
   to a staging workspace first. It adds a private, RLS-protected encrypted-token
   table and a revocation status to existing deletion receipts. It does not
   remove user data. Confirm the actual Supabase schema has
   `auth.identities.provider_id`, `user_id` and `provider`.
2. Configure only **server-side** environment values:
   - `APPLE_REVOCATION_CLIENT_ID`: exact Apple OAuth Services ID used by Supabase's
     Sign in with Apple web flow (not the APNs topic, not the ASC API key ID).
   - `APPLE_REVOCATION_CLIENT_SECRET`: a current Apple Sign in with Apple OAuth
     client-secret JWT for that Services ID and team; rotate before expiry.
     Do not copy any APNs/App Store Connect signing secret.
   - `APPLE_REVOCATION_ENCRYPTION_KEY`: independent cryptographically random
     32-byte AES-256 key encoded as 64 hex characters. Keep in a trusted encrypted
     server secret store; backup and rotation policy needed. Rotating without
     migrating existing ciphertext will make old grants unavailable.
   Do not put these into Expo/public config, a mobile binary, repository,
   screenshots, request logging, analytics or support messages.
3. Publish the privacy notice updated to explain Apple credential retention;
   revise provider-data descriptions if the deployment's practices differ.
4. Deploy staged server and native candidate build so both components agree.
   The old 1.0.81 binary does not hand off provider refresh tokens. Existing
   Apple users who have no retrievable Apple token take the manual route.
5. Verify on a dedicated fictional Apple test login that the PKCE response does
   include a provider refresh token, Apple's own refresh response includes a
   signed ID token for this exact Services ID, and the linked Apple identity is
   the ID-token subject. If any verification is unavailable, no credential is
   stored and normal login remains available. A genuine Apple identity is
   required to verify this; never use a customer's account or borrow a credential.
6. Verify actual revocation against Apple with that dedicated fixture,
   then complete the real account deletion workflow on the fixture only.
   Verify scoped platform data and storage cleanup and delivery/receipt.
   Production email acceptance is not proof of receipt, particularly for Apple
   Hide My Email addresses, where relay may cease after provider revocation.
   Establish an alternative verified completion channel if necessary.

## Operator workflow

Only the named operator and only on an explicit pending deletion request:
- Review data/billing and warn the user to sync/export work.
- If Apple status is pending, attempt Apple access revocation before auth-account
  removal. The endpoint requires a matching encrypted credential, exact linked
  subject and Services ID. It only marks revoked when Apple's revoke endpoint
  returns HTTP success. No credential is returned to the app, operator or logs.
- If no usable credential/configuration exists, or Apple revocation fails, status
  becomes manual_required. Retry if practical. Do not refuse deletion; completion
  email includes Apple manual revocation instructions. Previously deleted accounts
  with missing identity history also receive conditional Apple directions.
- Follow the existing scoped data/retention checklist; remove only the correct
  auth account. The encrypted token is removed when auth.users is deleted.
- Confirm completion. The receipt clears account and contact identifiers after
  the email provider accepts the completion message.
- An intervening Apple sign-in can supply a fresh verified token and return the
  status to pending. Recheck revocation before final removal.

## Remaining limitations

- Source code and tests do not prove Apple has enabled this OAuth provider or
  that live provider credentials originate from the expected Services ID.
- Browser-based Apple OAuth currently uses Supabase; Supabase's docs state it
  does not store provider refresh tokens or support Apple server-to-server
  notification endpoints. Apple credential-revoked notifications and session
  invalidation across all existing devices need a separate verified integration
  design before claiming full notification coverage. The existing native session
  cannot continue to fetch platform data after its account row is deleted.
- Consider per-account capture request throttling before production rollout
  (endpoint is authenticated, bounded and validates Apple ownership, but requests
  can be repeated). Do not enable request-body logging.
- New Apple revocation storage captures only a verified provider refresh token;
  it is never a general-purpose Apple access token store, and never keeps
  plaintext at rest or uses tokens for other purposes.
