# Genuine signed-in App Store screenshot QA (candidate)

The prior signed-out screenshot workflow compiled the ordinary Expo iOS app.
This independent, unsigned simulator UI-test candidate adds a **test-only**
XCUITest bundle to the generated project after CocoaPods installation. It
uses the real app's native email/password form and read-only navigation.
Nothing is archived, signed for distribution, uploaded to Apple or released.

## Fixture and job setup (operator approval before running)

- Keep this workflow on the trusted `qa/app-store-simulator-screenshots`
  branch, with branch protection and a dedicated GitHub Actions environment
  `app-store-screenshot-fixture` configured to allow only that branch, with a
  required reviewer. The workflow has no pull request trigger. The push
  trigger is branch and path limited; manual dispatch depends on registration
  on GitHub. Do not merge merely to run this task.
- Supply environment secrets `SCREENSHOT_DEMO_EMAIL` and
  `SCREENSHOT_DEMO_PASSWORD` for a **different disposable, dedicated, ordinary
  non-admin fictional clerk account**, not real customer or owner's credentials
  and not the Apple reviewer account. Email must end in reserved `.test` and
  not include "review"; use a unique randomly generated printable ASCII
  password at least 12 characters. This candidate neither creates nor reads
  these secrets. Revoke/rotate the fixture credentials after the screenshot job.
- That account must have exactly one explicitly fictional active property
  named **Flat 2, Example Court (fictional)**, one pre-seeded fictional Check-in
  report with rooms, no actual evidence, addresses, contacts or customer data,
  and no live appointments. Verify scoping, role and fixture contents before
  using the secrets. The test verifies the one property name and count on the
  genuine screen and does not attach any signed-in screenshot before that check.
- Run only on a standard GitHub-hosted macOS runner with the existing project's
  Xcode 26.2 and CI Bun version. No paid remote device provider, signing
  credentials, release workflow, App Store secret, mail or production data edit
  is involved. Public repository Actions artifacts may be accessible to others;
  only synthetic screenshots are allowed.

## What gets captured

1. Virgin, credential-free sign-in screen.
2. Actual signed-in Dashboard.
3. Properties list with the verified fictional property.
4. Existing fictional inspection overview (read only, no new report).
5. Actual Guru tools screen (no prompt sent or import performed).

Run for discovered large native iPad and iPhone simulator models. An existing
compatible device is preferred, otherwise a disposable device is created from
CoreSimulator's available type/runtime inventory. Boot/install/launch are
preflighted independently so one failed device doesn't hide the other.
The test captures authentic native screen PNGs using XCTest, not a web mockup.

The workflow withholds every raw XCTest log and xcresult because these
could include typed credentials and automated credential-field failure
screenshots. Password is never command-line text or part of the repo. The
build step contains no secrets; the test step passes them through Xcode's
documented TEST_RUNNER_ environment mechanism. The exporter strips arbitrary
text metadata without touching the original PNG image data, allows only our
exact named screenshots and recognized native dimensions, and rejects
duplicate, missing or failure-associated files. Failed devices may yield a
safe partial set; a signed-in partial requires the fixture-verified Dashboard
attachment. The workflow remains failed unless all ten PNGs exist.

Only those PNG candidates are uploaded (three-day retention); private logs,
results, raw attachments and disposable simulator contents are removed.
The workflow does **not** submit screenshots to Apple. Inspect every actual
capture visually; reject any unexpected alert, keyboard, customer/credential
data, blank screenshot, cropping or stale UI. Verify App Store dimensions
against Apple's current published screenshot specifications before use.

## Validation and limits

Linux can validate the workflow YAML, shell syntax, screenshot-export parser
and discovery logic. Native Xcode target generation, simulator-only test runner
installation, actual UIKit accessibility navigation, credential entry and
result-manifest behavior must be verified by a Mac run with the protected
fixture. No claim that the signed-in test compiled or ran on this Linux host.
If XCTest cannot install the unsigned test runner, investigate simulator-only
ad hoc signing separately; never use an app-distribution certificate or secret.

Apple sources:
- https://developer.apple.com/documentation/xcode-release-notes/xcode-13-release-notes
  (TEST_RUNNER_ environment variables)
- https://developer.apple.com/documentation/xcode-release-notes/xcode-16_3-release-notes
  (xcresulttool export attachments)
- https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/
