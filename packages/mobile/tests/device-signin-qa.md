# Native sign-in acceptance checks — 1.0.63
Use fictional accounts and an actual physical iPhone/Android device. Upgrade in place, and do not uninstall if there are unsynchronised reports or photos.

## Password AutoFill and normal login
- On the signed-out iOS login screen with an actual saved password, verify selecting QuickType credentials after Face ID populates both fields, including from each field and when the app briefly becomes inactive. Confirm background and authenticated/offline views retain their privacy cover.
- No separate Apple Passwords button. Both UIKit fields are siblings in the same native form; choose a credential using the keyboard suggestion or key icon, confirm the email and masked password visibly populate, then tap Log in to verify. Selecting a credential or cancelling never triggers a sign-in itself. First/second account selection, manual editing after fill, keyboard Go and wrong saved password must work normally. Verify the existing passcode enrollment and 30-day deadline behave identically to ordinary sign-in.

- On iPhone, select a credential saved in Apple Passwords from the email field and separately from the password field. Tap Log in and test keyboard Go. If either field is unfilled, the app must show a field-specific error, never silently send a partial credential or retry a rejected password. Both live native fields must submit without manual retyping, even if UIKit filled the inactive field. Try manual entry, wrong credentials, and two rapid taps. A wrong password must never open a workspace.
- Android and web keep normal keyboard/AutoFill inputs; exercise both on Android. Toggle the password eye and check it preserves the credential. Check sign-up, Google/Apple and guest enquiry remain functional.
- Login has two adjacent buttons on mobile: Log in and Face ID / passcode or Biometrics / passcode. No enable checkbox. Quick access is unavailable until after a verified full password sign-in.

## Account-specific local passcode
- On the first full password sign-in on a new device, verify a separate passcode setup screen appears; enter and confirm a six-digit code, verify mismatch and predictable-code rejection. Skipping must not enrol quick access or store an account password. A device without secure screen lock must still allow full login.
- Close/reopen the app and verify an automatic biometric prompt when available; choose passcode instead and verify the separate app PIN works. No system device passcode is requested for workspace unlock. Cancel a biometric prompt and verify the locked login stays visible with the app passcode option.
- Wait five minutes idle while foregrounded and repeat after actual backgrounding. One prompt should appear, not a loop. After cancellation, the user must intentionally tap quick access to retry.
- Change the biometric enrollment on the device. Existing biometric-bound access must fail safely; the app passcode or full sign-in is available.
- Incorrect PIN attempts must not call the refresh endpoint, must count across app restarts, and after five failures must require the full password. No local PIN/password should be logged or synced.
- Use two fictional accounts. A successful full login for account B must discard the old quick-access grant for A; B's new PIN and biometric can only restore B. A cross-account server response must be rejected. An explicit Sign out or Forget quick access removes the grant.
- The fixed 30-day window starts at full verification, not PIN enrollment or token refresh. An expired or server-rejected grant must require full credentials; for the same account on the same phone, a new verified password renews the grant without asking to create a PIN again. A previously deleted enrollment (explicit Sign out, Forget quick access, five failures or reinstall) requires fresh setup. Existing 1.0.59–1.0.61 device-passcode grants are not migrated to an app PIN: first full sign-in after upgrade is required.
- Enter airplane mode after idle lock and attempt unlock. Network failure must preserve the eligible grant and offline drafts; reconnect and retry. Offline inspections remain under the existing separate encrypted-vault policy.

## Performance and visual checks
- Verify startup dashboard, Properties, Diary and Account are preloaded; only admin booking endpoints run after verified admin role. The branded cover must exit immediately when the core pages are ready, with recovery on network stalls. No photo transfers or offline sync block initial entry.
- Test all screens in light/dark mode, small phone sizes, keyboard navigation, VoiceOver/TalkBack, and font scaling. Both login actions must remain usable.


## Resume and screenshot regression
- On a signed-in actual iPhone, take a screenshot on Dashboard and on a property, then dismiss the screenshot preview. Repeat during the initial branded loading screen. The app must remain responsive and preserve the same route, report edits and session.
- Go to Home or switch apps for 10–30 seconds. Reopen from the app switcher; no new login, loading cover or network reload should be required for an already-revealed workspace.
- Repeat while the branded cover is fading and while core requests are in flight. Recovery actions should appear by the eight-second opening deadline if the connection stalls; the cover must never wait for an animation completion or logo-image callback.
- Force close and reopen with quick access configured; verify automatic Face ID or app PIN, then the dashboard. Repeat with Face ID canceled, a screenshot, and a background duration longer than five minutes. The device lock must still protect the workspace and no report data should appear in the background snapshot.

### 1.0.79 keyboard-only diagnostic
Use the saved password QuickType suggestion, or the keyboard's system key icon. Both fields must populate before explicit Log in. If neither fills after Face ID, long-press the In360View logo and capture the diagnostic alert, which reports only whether each field contains text, which is focused, and app lifecycle events. No actual credential, lengths, or values are recorded, transmitted, or persisted. Confirm actual background still covers the form and authenticated screens still lock; confirm manual sign-in and account creation work.
