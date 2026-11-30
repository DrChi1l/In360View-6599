# In360View native mobile foundation
Development branch; no app published or native build verified. The existing Expo project now targets the In360View website rather than Runable. One codebase for Android and iOS. Intended app identifiers are uk.co.in360view.app; confirm availability/any previously registered app identifiers before first store upload.
## Test safely
1. From repository root run bun install. Then cd packages/mobile.
2. Copy .env.template to .env.local. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to the same PUBLIC project URL and publishable/anon client key used by the website. Never use a service-role key, private database URL or server secrets.
3. Run bunx expo start. SDK 54 requires compatible Expo Go or a development build; use an Android device or emulator first.
4. Use a test account. Verify email sign-in, account scoping, dashboard, properties, reports and sign-out. No write features, token persistence, camera or offline storage in this milestone. Session expires without automatic refresh; user signs in again. API reads use the live website; do not test with confidential data until the app is reviewed.
5. For internal builds, log into your own Expo account, link/configure EAS (npx eas-cli@latest init), then npx eas-cli@latest build --platform android --profile preview. iOS internal builds require Apple signing/provisioning; confirm identifiers and current store SDK requirements first.
## Next milestones
- Standard Supabase SDK secure session persistence/refresh, OAuth, account role navigation, native device verification.
- Inspection hub, room/item forms, check-in/out/mid-term, online writes and permission testing.
- Offline encrypted local storage, durable outbox, idempotency and conflict protection, camera queue with recoverable uploads.
- Meters, keys, alarms, signature capture, PDF view/download and existing tenant review flow.
- Guru integration only when the independent hosted inference service is evaluated. Store privacy disclosures, data retention, deletion, current SDK upgrades and release testing before launch.

## Offline workspace (native development build only)
SQLCipher is enabled for both platforms. Expo Go is not suitable. Use EAS internal APK/ad hoc iOS build with biometrics enrolled. Sign in as a clerk/admin; on Reports choose Prepare offline for an existing unsigned draft, enable the device vault, then download. Turn off Wi-Fi/mobile data, open offline workspace, edit room and item ratings/notes and tap Save on device. Close/reopen the app, select Unlock offline inspections and authenticate with biometrics. The seven-day local grant is not a server session; deliberate sign-out revokes the local grant but preserves the encrypted draft. One account per device vault. Do not uninstall, clear storage, change biometrics or reset keys with unsynced data. No automatic upload is enabled: existing saveRoomBatch lacks atomic version checks, so sending stale edits could overwrite newer server evidence. Implement versioned sync with transactional locking, retries and conflict UI before release. Camera, new draft creation, meter/key/alarm edits, signatures, and attachments are future milestones. Native builds and device tests are outstanding.
