import XCTest

/// Real native app, isolated synthetic clerk. This suite never creates a
/// property, edits an inspection, invokes a send/email action or shares data.
/// Never dump the accessibility tree, credentials or test-runner environment.
final class StoreScreenshotTests: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "uk.co.in360view.app")

    override func setUp() {
        super.setUp()
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
    }

    private func requireVisible(_ element: XCUIElement, reason: String, timeout: TimeInterval = 30) {
        XCTAssertTrue(element.waitForExistence(timeout: timeout), reason)
        let ready = NSPredicate(format: "exists == true AND hittable == true")
        XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: ready, object: element)],
                                      timeout: 10), .completed, reason)
    }

    private func reveal(_ element:XCUIElement, reason:String) {
        XCTAssertTrue(element.waitForExistence(timeout:30),reason)
        for _ in 0..<4 {
            if element.isHittable { break }
            app.swipeUp()
        }
        requireVisible(element,reason:reason)
    }

    private func text(_ label: String) -> XCUIElement {
        app.staticTexts.matching(NSPredicate(format:"label == %@",label)).firstMatch
    }

    private func button(_ label: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format:"label == %@",label)).firstMatch
    }

    private func capture(marker: XCUIElement, signedIn: Bool) -> XCUIScreenshot {
        requireVisible(marker, reason: "Expected screenshot screen did not finish loading.")
        XCTAssertEqual(app.state, .runningForeground, "App must be foregrounded.")
        XCTAssertEqual(app.keyboards.count, 0, "Never capture a credential keyboard.")
        XCTAssertEqual(app.alerts.count, 0, "Unexpected alert; no screenshot taken.")
        if signedIn {
            XCTAssertFalse(app.secureTextFields.firstMatch.exists, "Credential form still visible.")
            XCTAssertFalse(text("Welcome Back").exists, "Not yet signed in.")
        }
        // Explicit attachment name; export only these names after the entire
        // fixture test succeeds. Never upload raw XCTest logs or xcresult.
        return XCUIScreen.main.screenshot()
    }

    private func attach(_ screenshot: XCUIScreenshot, name: String) {
        let attachment = XCTAttachment(screenshot: screenshot)
        attachment.name = "in360view-" + name + ".png"
        attachment.lifetime = .keepAlways
        add(attachment)
    }
    private func checkpoint(_ name: String) {
        let attachment = XCTAttachment(string: "QA checkpoint reached")
        attachment.name = "in360view-checkpoint-" + name + ".txt"
        attachment.lifetime = .keepAlways
        add(attachment)
    }
    private func take(_ name: String, marker: XCUIElement, signedIn: Bool) {
        attach(capture(marker:marker,signedIn:signedIn),name:name)
    }

    func testCaptureStoreScreens() {
        let env = ProcessInfo.processInfo.environment
        guard let email = env["IN360VIEW_SCREENSHOT_EMAIL"],
              let password = env["IN360VIEW_SCREENSHOT_PASSWORD"],
              let fixtureProperty = env["IN360VIEW_SCREENSHOT_PROPERTY"],
              email.hasSuffix(".test"), password.utf8.count >= 12,
              fixtureProperty.lowercased().contains("(fictional)") else {
            XCTFail("Dedicated fictional screenshot account configuration is missing.")
            return
        }

        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_GB"]
        app.launch()
        let welcome = text("Welcome Back")
        requireVisible(welcome, reason:"Sign-in screen did not load.")
        let emailField = app.textFields["Email address"]
        let passwordField = app.secureTextFields["Password"]
        requireVisible(emailField, reason:"Email field unavailable.")
        requireVisible(passwordField, reason:"Secure password field unavailable.")
        // Virgin simulator must not have saved credentials. XCUITest may
        // expose an empty field as its placeholder rather than an empty string.
        let emailPlaceholder = emailField.value as? String ?? ""
        let passwordPlaceholder = passwordField.value as? String ?? ""
        XCTAssertTrue(emailPlaceholder.isEmpty || emailPlaceholder == "name@example.com",
                      "Sign-in screen was not clean.")
        XCTAssertTrue(passwordPlaceholder.isEmpty || passwordPlaceholder == "Enter password",
                      "Secure field was not clean.")
        checkpoint("01-clean-sign-in")

        // Use the real password form. The hosted workflow suppresses all
        // raw XCTest logs; the secure field is never included in later shots.
        checkpoint("02-email-focus")
        emailField.tap()
        emailField.typeText(email)
        XCTAssertTrue((emailField.value as? String) == email, "Email did not populate; no value recorded.")
        checkpoint("03-email-entered")
        passwordField.tap()
        checkpoint("04-password-focus")
        passwordField.typeText(password)
        let maskedValue = passwordField.value as? String ?? ""
        XCTAssertTrue(!maskedValue.isEmpty && maskedValue != "Enter password", "Password field did not populate; no value recorded.")
        checkpoint("05-password-entered")
        let login = button("Log in")
        // Prefer the native secure field's Go action (onReturn invokes the same
        // real submit flow). Do not submit a second time on a slow response.
        let go = app.keyboards.buttons.matching(NSPredicate(format:"label ==[c] %@", "Go")).firstMatch
        if go.exists && go.isHittable {
            go.tap()
        } else {
            reveal(login,reason:"Password submit button unavailable.")
            XCTAssertTrue(login.isEnabled,"Password submit button disabled.")
            login.tap()
        }
        checkpoint("06-auth-submitted")
        let workload = text("Your workload")
        let skip = button("Not now")
        let deadline = Date().addingTimeInterval(65)
        while Date() < deadline && !workload.exists {
            if app.alerts.firstMatch.exists {
                // No alert text: it can contain sensitive account details.
                checkpoint("07-auth-alert")
                XCTFail("Native login displayed an alert.")
                return
            }
            if skip.exists && skip.isHittable {
                skip.tap()
                checkpoint("08-passcode-skipped")
            } else { Thread.sleep(forTimeInterval:0.4) }
        }
        if !workload.exists { checkpoint("09-dashboard-not-reached") }
        requireVisible(workload,reason:"Dedicated fictional workspace did not finish loading.")
        checkpoint("10-dashboard-reached")
        // Retain in memory only until the account's exact fictional property
        // and property count prove the fixture. Never export an unverified
        // signed-in screenshot, even if later navigation fails.
        let dashboard = capture(marker:workload,signedIn:true)

        // "Start an inspection" navigates to the existing properties list;
        // it does not start/create the report until later actions, not used here.
        let propertiesShortcut = button("Start an inspection")
        requireVisible(propertiesShortcut,reason:"Properties navigation unavailable.")
        propertiesShortcut.tap()
        checkpoint("11-properties-opened")
        let fixtureRow = button("Open " + fixtureProperty)
        requireVisible(fixtureRow,reason:"Expected fictional property was not found.")
        XCTAssertTrue(app.buttons.matching(NSPredicate(format:"label BEGINSWITH %@", "Open ")).count == 1,
                      "Screenshot workspace must have exactly one fictional property.")
        XCTAssertTrue(text("1 properties").waitForExistence(timeout:15), "Screenshot workspace property count differs.")
        checkpoint("12-fixture-verified")
        attach(dashboard,name:"02-dashboard")
        take("03-properties",marker:fixtureRow,signedIn:true)

        checkpoint("13-images-captured")
    }
}
