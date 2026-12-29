import ExpoModulesCore
import UIKit
import AuthenticationServices

// UIKit owns the actual credential text. Password AutoFill may update the
// inactive username field without a React Native change event. Read the live
// text on submit, never from a JS mirror and never from storage or logs.
final class CredentialFieldView: ExpoView, UITextFieldDelegate {
  let field = UITextField()
  let onReturn = EventDispatcher()
  let onFieldFocus = EventDispatcher()
  var placeholderColor = UIColor.placeholderText {
    didSet { updatePlaceholder() }
  }
  var placeholder = "" {
    didSet { updatePlaceholder() }
  }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    field.delegate = self
    field.autocapitalizationType = .none
    field.autocorrectionType = .no
    field.spellCheckingType = .no
    field.font = UIFont.preferredFont(forTextStyle: .body)
    field.adjustsFontForContentSizeCategory = true
    field.borderStyle = .none
    field.clearButtonMode = .never
    addSubview(field)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    field.frame = bounds
  }

  private func updatePlaceholder() {
    field.attributedPlaceholder = NSAttributedString(
      string: placeholder, attributes: [.foregroundColor: placeholderColor])
  }

  private var configuredKind: String?

  func configure(_ kind: String) {
    // React can reapply props on an AppState transition; resetting these
    // traits during system authentication can invalidate the AutoFill target.
    guard configuredKind != kind else { return }
    configuredKind = kind
    switch kind {
    case "email":
      field.textContentType = .username
      field.keyboardType = .emailAddress
      field.returnKeyType = .next
    case "newPassword":
      field.textContentType = .newPassword
      field.keyboardType = .default
      field.returnKeyType = .go
    default:
      field.textContentType = .password
      field.keyboardType = .default
      field.returnKeyType = .go
    }
  }

  func secure(_ enabled: Bool) {
    // Toggling the eye should neither erase nor retype an autofilled password.
    guard field.isSecureTextEntry != enabled else { return }
    let value = field.text
    field.isSecureTextEntry = enabled
    field.text = value
  }

  func textFieldDidBeginEditing(_ textField: UITextField) {
    onFieldFocus([:])
  }

  func textFieldShouldReturn(_ textField: UITextField) -> Bool {
    onReturn([:])
    return false
  }
}

// The explicit system picker is a fallback independent of keyboard AutoFill.
// Only an account the user selects in Apple's UI is returned. No credentials
// are persisted or logged, and cancellation never attempts authentication.
private final class SavedPasswordRequest: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
  private let anchor: ASPresentationAnchor
  private let finish: ([String: String]) -> Void
  private var controller: ASAuthorizationController?
  private var finished = false

  init(anchor: ASPresentationAnchor, finish: @escaping ([String: String]) -> Void) {
    self.anchor = anchor
    self.finish = finish
  }

  func start() {
    let request = ASAuthorizationPasswordProvider().createRequest()
    let controller = ASAuthorizationController(authorizationRequests: [request])
    self.controller = controller
    controller.delegate = self
    controller.presentationContextProvider = self
    controller.performRequests()
  }

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { anchor }

  private func complete(_ result: [String: String]) {
    guard !finished else { return }
    finished = true
    controller = nil
    finish(result)
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
    guard let credential = authorization.credential as? ASPasswordCredential else {
      complete(["status": "unavailable"]); return
    }
    complete(["status": "ok", "email": credential.user, "password": credential.password])
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
    complete(["status": (error as? ASAuthorizationError)?.code == .canceled ? "cancelled" : "unavailable"])
  }
}

public class CredentialFieldModule: Module {
  private var activePasswordRequest: SavedPasswordRequest?

  public func definition() -> ModuleDefinition {
    Name("In360CredentialField")
    AsyncFunction("requestSavedPassword") { (promise: Promise) in
      guard self.activePasswordRequest == nil else {
        promise.resolve(["status": "unavailable"]); return
      }
      guard let anchor = UIApplication.shared.connectedScenes
        .compactMap({ $0 as? UIWindowScene })
        .filter({ $0.activationState == .foregroundActive })
        .flatMap({ $0.windows })
        .first(where: { $0.isKeyWindow }) else {
        promise.resolve(["status": "unavailable"]); return
      }
      let request = SavedPasswordRequest(anchor: anchor) { [weak self] result in
        self?.activePasswordRequest = nil
        promise.resolve(result)
      }
      self.activePasswordRequest = request
      request.start()
    }.runOnQueue(.main)
    View(CredentialFieldView.self) {
      Events("onReturn", "onFieldFocus")
      Prop("kind") { (view: CredentialFieldView, value: String) in
        view.configure(value)
      }
      Prop("fieldLabel") { (view: CredentialFieldView, value: String) in
        view.field.accessibilityLabel = value
      }
      Prop("placeholder") { (view: CredentialFieldView, value: String) in
        view.placeholder = value
      }
      Prop("placeholderColor") { (view: CredentialFieldView, value: UIColor) in
        view.placeholderColor = value
      }
      Prop("textColor") { (view: CredentialFieldView, value: UIColor) in
        view.field.textColor = value
      }
      Prop("darkKeyboard") { (view: CredentialFieldView, value: Bool) in
        view.field.keyboardAppearance = value ? .dark : .light
      }
      Prop("secure") { (view: CredentialFieldView, value: Bool) in
        view.secure(value)
      }
      // Expo view functions are dispatched to UIKit's main queue.
      AsyncFunction("readText") { (view: CredentialFieldView) -> String in
        view.field.text ?? ""
      }
      AsyncFunction("focus") { (view: CredentialFieldView) in
        _ = view.field.becomeFirstResponder()
      }
      AsyncFunction("blur") { (view: CredentialFieldView) in
        _ = view.field.resignFirstResponder()
      }
    }
  }
}
