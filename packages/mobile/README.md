# In360View mobile app

One Expo codebase for Android and iOS. Both platforms use the application ID `uk.co.in360view.app`. The app signs in with Supabase Auth and uses the authenticated In360View website API for online work. The mobile app remains in beta.

## Development and release checks

1. From the repository root, run `bun install --frozen-lockfile`, then go to `packages/mobile`.
2. Use a native development or beta build for full testing. Expo Go does not include the encrypted offline storage and native photo-recognition modules used by this app.
3. Use a test account and synthetic reports. Confirm that sign-in, sign-out, account isolation, and report delivery work on both phones before using the build with live inspections.
4. The repository's GitHub Actions workflows build the Android APK and the iOS TestFlight beta. A successful JS bundle does not verify signing, native installation, TestFlight availability, or device behavior.

## Offline inspections and photos

Sign in as a clerk or administrator. While online, open an unsigned draft, choose **Prepare offline**, enable the device vault, and download the draft. On site, unlock the vault with device biometrics. Room ratings and notes can be saved on-device but do not upload. Photos remain encrypted on-device until you reconnect, sign in to the same account, and tap **Sync photos**. Check the remaining queue before finalizing the online report.

The seven-day local grant is not a server session. Signing out revokes the grant but preserves the encrypted drafts. Do not uninstall, clear storage, change biometrics, or reset keys while photos or drafts are still needed. New reports, signatures and PDF delivery need an internet connection.
