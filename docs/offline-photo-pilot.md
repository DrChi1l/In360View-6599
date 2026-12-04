# In360View offline photo pilot

Scope: a clerk/admin downloads an existing unsigned draft while online. Capture or import evidence for the report overview, a room or a specific item in **Account → Offline workspace**. Choose **Sync photos** when connected and signed in to the same account. Returning online alone does not upload anything. Photos are stored as JPEG evidence and thumbnails in the existing biometric SQLCipher vault. Failed, blocked and not-yet-confirmed photos stay in the queue; no app reset or uninstall while anything is pending. The offline grant expires after seven days and can be renewed online. Offline notes, new reports, signatures, report covers and PDF delivery are not synced by this feature.

## Release gates on both a real iPhone and Android phone

Use a fabricated report, not a client record. Keep the current builds until the new beta is verified.

1. Sign in, enable the vault, and download a draft from **Prepare for offline use** under Evidence.
2. Turn on airplane mode, capture five photos and import five more (include a large portrait and an iPhone HEIC if supported by the device's picker). Place them across report, room and item destinations; preview and remove a deliberate extra. Count must match.
3. Force-close, relaunch in airplane mode, unlock with biometrics, and verify every pending photo and its destination. A different account must not be able to unlock/sync this vault. An expired grant should require online renewal without losing the queue.
4. Reconnect without tapping Sync. Confirm the website has no new photos. Tap **Sync photos**, interrupt the connection partway through, and retry. Reopen the app and confirm the correct room/item destinations and exactly one report photo per capture. Repeat with a deleted destination and a signed report; unconfirmed evidence must stay on-device. Use a dummy mailbox for the PDF/email test.
5. Run representative 20- and 80-photo batches on Wi-Fi and weak mobile data. Record device, connection, down/up speeds where possible, time from shutter to saved, time to first registration, total foreground sync duration, full and thumbnail bytes, retries and missing/duplicate evidence. Treat photo loss or incorrect placement as a fail, regardless of speed. Do not use a stopwatch driven by mocked transfers to claim a real-device upload speed.
6. Open the synced report on the web and each phone; check photo orientation/legibility, preview and generate its PDF, email the PDF to a test inbox, and verify signatures for the intended report type. Confirm a signed inspection stays read-only.
