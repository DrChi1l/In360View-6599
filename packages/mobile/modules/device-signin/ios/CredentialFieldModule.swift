import ExpoModulesCore
import UIKit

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

  func configure(_ kind: String) {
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

public class CredentialFieldModule: Module {
  public func definition() -> ModuleDefinition {
    Name("In360CredentialField")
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
