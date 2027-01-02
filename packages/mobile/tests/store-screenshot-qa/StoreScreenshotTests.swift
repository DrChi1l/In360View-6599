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
        let keyboardGone = NSPredicate(format: "exists == false")
        XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: keyboardGone, object: app.keyboards.firstMatch)], timeout: 15), .completed, "Never capture a credential keyboard.")
        XCTAssertEqual(app.alerts.count, 0, "Unexpected alert; no screenshot taken.")
        if signedIn {
            XCTAssertFalse(app.secureTextFields.firstMatch.exists, "Credential form still visible.")
            XCTAssertFalse(text("Welcome Back").exists, "Not yet signed in.")
        }
        return XCUIScreen.main.screenshot()
    }
    // React Navigation's accessibility label may have positional suffixes.
    // Only target visible matching tab elements in the bottom navigation band;
    // do not tap dashboard text, list rows or unknown coordinates.
    private func tab(_ label: String) -> XCUIElement? {
        let candidates = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@ OR label BEGINSWITH %@", label, label + ",")).allElementsBoundByIndex
        let frame = app.frame
        return candidates.first(where: { candidate in
            candidate.exists && candidate.isHittable && candidate.frame.midY > frame.minY + frame.height * 0.85
        })
    }
    private func openTab(_ label: String, fallback: String? = nil) {
        let deadline = Date().addingTimeInterval(25)
        while Date() < deadline {
            if let item = tab(label) { item.tap(); return }
            if let fallback = fallback {
                let shortcut = button(fallback)
                if shortcut.exists && shortcut.isHittable { shortcut.tap(); return }
                let title = text(fallback)
                if title.exists && title.isHittable { title.tap(); return }
            }
            Thread.sleep(forTimeInterval: 0.5)
        }
        XCTFail("Expected read-only workspace navigation was unavailable.")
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
        // Do not perform any screenshot operation on the first Dashboard.
        // First navigate directly to Properties and prove the fixture.
        checkpoint("14-properties-navigation-started")
        openTab("Properties", fallback: "Start an inspection")
        checkpoint("11-properties-opened")
        let fixtureRow = button("Open " + fixtureProperty)
        requireVisible(fixtureRow,reason:"Expected fictional property was not found.")
        XCTAssertTrue(app.buttons.matching(NSPredicate(format:"label BEGINSWITH %@", "Open ")).count == 1,
                      "Screenshot workspace must have exactly one fictional property.")
        XCTAssertTrue(text("1 properties").waitForExistence(timeout:15), "Screenshot workspace property count differs.")
        checkpoint("12-fixture-verified")
        take("03-properties",marker:fixtureRow,signedIn:true)
        checkpoint("15-properties-captured")

        openTab("Home")
        checkpoint("16-home-opened")
        take("02-dashboard",marker:workload,signedIn:true)
        checkpoint("17-dashboard-captured")

        openTab("Guru", fallback: "Guru assistant")
        checkpoint("18-guru-opened")
        let guruTools = text("How can Guru help?")
        take("05-guru",marker:guruTools,signedIn:true)
        checkpoint("13-images-captured")
    }
}
