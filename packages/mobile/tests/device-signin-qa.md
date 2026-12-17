# iPhone sign-in acceptance checks
Use a physical iPhone and a fictional account with a draft. Verify the TestFlight version before testing. Do not uninstall to upgrade.
- With a password saved in Apple Passwords, use AutoFill from each field and submit with both the button and keyboard. Dashboard should open. Also type credentials manually and check that a wrong password shows the ordinary error.
- With a passcode configured, check "Enable Face ID or iPhone passcode" before completing password sign-in. Let the workspace idle five minutes. Verify that the Dashboard is hidden and its data is inaccessible until you tap the quick sign-in button and authenticate. Repeat after a cold start.
- Cancel the system prompt and verify the workspace stays closed. Try system passcode fallback (without Face ID, or when iOS offers it after Face ID fails). The app must never render a custom passcode field.
- Enter airplane mode and try quick sign-in. It must fail without losing the grant or modifying any offline drafts. Reconnect and try again.
- Sign out from Account. Verify the quick sign-in option is gone and opening with the old account requires the password. Sign in with another fictional account and check that there is no way to open the previous account.
- Sign in without opting in. Five minutes idle must require sign-in as before, with no new quick sign-in button. Check the offline vault separately; its existing biometric policy must not change.

## Returning account UX and 30-day revalidation
- Enable quick sign-in after a successful full password sign-in, kill/reopen the app and verify the system prompt appears immediately after startup. Cancel once; the returning-user screen should remain, without another automatic prompt.
- Lock workspace in Account; the returning-user card should appear without repeated prompts. After backgrounding for over five minutes, return to the app and verify one unlock prompt. Normal iOS inactive events from a Face ID dialog must not re-arm it.
- Choose Use email & password / switch account and verify both credential fields are initially empty. Successful full sign-in with a second account and opt-in replaces the first account's quick sign-in grant. Explicit Sign out removes the remembered grant. Previously enrolled 1.0.59 grants retain their existing seven-day deadline; enrol again for the new 30-day deadline.
- The 30-day deadline is counted from full sign-in, not refreshed every biometric use. Test an expired grant with fictional data; normal password sign-in must be offered.
