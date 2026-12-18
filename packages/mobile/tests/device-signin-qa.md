# Native sign-in acceptance checks — 1.0.62
Use fictional accounts and an actual physical iPhone/Android device. Upgrade in place, and do not uninstall if there are unsynchronised reports or photos.

## Password AutoFill and normal login
- On iPhone, select a credential saved in Apple Passwords from the email field and separately from the password field. Tap Log in and test keyboard Go. Both live native fields must submit without manual retyping, even if UIKit filled the inactive field. Try manual entry, wrong credentials, and two rapid taps. A wrong password must never open a workspace.
- Android and web keep normal keyboard/AutoFill inputs; exercise both on Android. Toggle the password eye and check it preserves the credential. Check sign-up, Google/Apple and guest enquiry remain functional.
- Login has two adjacent buttons on mobile: Log in and Face ID / passcode or Biometrics / passcode. No enable checkbox. Quick access is unavailable until after a verified full password sign-in.

## Account-specific local passcode
- After correct full password sign-in, verify a separate passcode setup screen appears; enter and confirm a six-digit code, verify mismatch and predictable-code rejection. Skipping must not enrol quick access or store an account password. A device without secure screen lock must still allow full login.
- Close/reopen the app and verify an automatic biometric prompt when available; choose passcode instead and verify the separate app PIN works. No system device passcode is requested for workspace unlock. Cancel a biometric prompt and verify the locked login stays visible with the app passcode option.
- Wait five minutes idle while foregrounded and repeat after actual backgrounding. One prompt should appear, not a loop. After cancellation, the user must intentionally tap quick access to retry.
- Change the biometric enrollment on the device. Existing biometric-bound access must fail safely; the app passcode or full sign-in is available.
- Incorrect PIN attempts must not call the refresh endpoint, must count across app restarts, and after five failures must require the full password. No local PIN/password should be logged or synced.
- Use two fictional accounts. A successful full login for account B must discard the old quick-access grant for A; B's new PIN and biometric can only restore B. A cross-account server response must be rejected. An explicit Sign out or Forget quick access removes the grant.
- The fixed 30-day window starts at full verification, not PIN enrollment or token refresh. An expired grant must require full credentials. Existing 1.0.59–1.0.61 device-passcode grants are not migrated to an app PIN: first full sign-in after upgrade is required.
- Enter airplane mode after idle lock and attempt unlock. Network failure must preserve the eligible grant and offline drafts; reconnect and retry. Offline inspections remain under the existing separate encrypted-vault policy.

## Performance and visual checks
- Verify startup dashboard, Properties, Diary and Account are preloaded; only admin booking endpoints run after verified admin role. The branded cover must exit immediately when the core pages are ready, with recovery on network stalls. No photo transfers or offline sync block initial entry.
- Test all screens in light/dark mode, small phone sizes, keyboard navigation, VoiceOver/TalkBack, and font scaling. Both login actions must remain usable.
