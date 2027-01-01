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
        take("01-sign-in", marker:welcome, signedIn:false)

        // Use the real password form. The hosted workflow suppresses all
        // raw XCTest logs; the secure field is never included in later shots.
        emailField.tap()
        emailField.typeText(email)
        passwordField.tap()
        passwordField.typeText(password)
        let login = button("Log in")
        XCTAssertTrue(login.waitForExistence(timeout:8),"Password submit button unavailable.")
        if login.isHittable {
            login.tap()
        } else {
            // The real native secure field has returnKeyType=.go and invokes
            // its existing paired credential submission. Use this keyboard
            // action if the small simulator viewport hides the login button.
            let go = app.keyboards.buttons["Go"]
            if go.exists && go.isHittable { go.tap() }
            else { reveal(login,reason:"Password submit button unavailable."); login.tap() }
        }

        // Device-passcode enrollment is optional. Skip it rather than creating
        // or persisting a device credential on this disposable simulator.
        let workload = text("Your workload")
        let skip = button("Not now")
        let deadline = Date().addingTimeInterval(45)
        while Date() < deadline && !workload.exists {
            if skip.exists && skip.isHittable { skip.tap() }
            else { Thread.sleep(forTimeInterval:0.4) }
        }
        requireVisible(workload,reason:"Dedicated fictional workspace did not finish loading.")
        // Retain in memory only until the account's exact fictional property
        // and property count prove the fixture. Never export an unverified
        // signed-in screenshot, even if later navigation fails.
        let dashboard = capture(marker:workload,signedIn:true)

        // "Start an inspection" navigates to the existing properties list;
        // it does not start/create the report until later actions, not used here.
        let propertiesShortcut = button("Start an inspection")
        requireVisible(propertiesShortcut,reason:"Properties navigation unavailable.")
        propertiesShortcut.tap()
        let fixtureRow = button("Open " + fixtureProperty)
        requireVisible(fixtureRow,reason:"Expected fictional property was not found.")
        XCTAssertTrue(app.buttons.matching(NSPredicate(format:"label BEGINSWITH %@", "Open ")).count == 1,
                      "Screenshot workspace must have exactly one fictional property.")
        XCTAssertTrue(text("1 properties").exists, "Screenshot workspace property count differs.")
        attach(dashboard,name:"02-dashboard")
        take("03-properties",marker:fixtureRow,signedIn:true)

        // Only open the one pre-seeded fictional check-in; no mutation.
        fixtureRow.tap()
        let checkIn = button("Check-in")
        reveal(checkIn,reason:"Expected fictional check-in report not found.")
        checkIn.tap()
        let rooms = text("Rooms & spaces")
        reveal(rooms,reason:"Inspection overview unavailable.")
        take("04-inspection",marker:rooms,signedIn:true)
        let backProperty = button("Back to property")
        for _ in 0..<4 { if backProperty.isHittable { break }; app.swipeDown() }
        requireVisible(backProperty,reason:"Inspection back navigation unavailable.")
        backProperty.tap()
        let backProperties = button("Back to properties")
        requireVisible(backProperties,reason:"Property back navigation unavailable.")
        backProperties.tap()

        // Open Guru's existing tools, without issuing a prompt or importing data.
        let guruTab = app.descendants(matching:.any).matching(
            NSPredicate(format:"label == %@ OR label BEGINSWITH %@","Guru","Guru, tab")).firstMatch
        requireVisible(guruTab,reason:"Guru tab unavailable.")
        guruTab.tap()
        let guruTools = text("How can Guru help?")
        requireVisible(guruTools,reason:"Guru tools did not load.")
        take("05-guru",marker:guruTools,signedIn:true)
    }
}
