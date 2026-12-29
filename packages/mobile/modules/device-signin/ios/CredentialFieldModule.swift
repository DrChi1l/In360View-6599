import ExpoModulesCore
import UIKit
import AuthenticationServices

// One native form owns both genuine UIKit text inputs. Password AutoFill can
// inspect both fields together, even when React updates unrelated UI state.
// The fields remain uncontrolled; only a guarded submit reads their values.
final class CredentialFormView: ExpoView, UITextFieldDelegate, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
  private let email = UITextField()
  private let password = UITextField()
  private let emailLabel = UILabel()
  private let passwordLabel = UILabel()
  private let emailRow = UIStackView()
  private let passwordRow = UIStackView()
  private let emailIcon = UIImageView(image: UIImage(systemName: "envelope"))
  private let passwordIcon = UIImageView(image: UIImage(systemName: "lock"))
  private let eye = UIButton(type: .system)
  private let stack = UIStackView()
  let onReturn = EventDispatcher()
  let onFieldFocus = EventDispatcher()
  private var registration = false
  private var assistAttempted = false
  private var inlineController: ASAuthorizationController?
  private weak var inlineAnchor: UIWindow?
  var showLabel = "Show password"
  var hideLabel = "Hide password"
  private var revealed = false
  private var muted = UIColor.placeholderText
  private var border = UIColor.separator

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isAccessibilityElement = false
    for label in [emailLabel, passwordLabel] {
      label.font = UIFontMetrics(forTextStyle: .caption1).scaledFont(for: UIFont.systemFont(ofSize: 13, weight: .semibold))
      label.adjustsFontForContentSizeCategory = true
      label.setContentHuggingPriority(.required, for: .vertical)
      label.setContentCompressionResistancePriority(.required, for: .vertical)
    }
    for field in [email, password] {
      field.delegate = self
      field.autocapitalizationType = .none
      field.autocorrectionType = .no
      field.spellCheckingType = .no
      field.font = UIFont.preferredFont(forTextStyle: .body)
      field.adjustsFontForContentSizeCategory = true
      field.borderStyle = .none
      field.clearButtonMode = .never
      field.clearsOnBeginEditing = false
      field.setContentHuggingPriority(.defaultLow, for: .horizontal)
      field.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    }
    email.textContentType = .username
    email.keyboardType = .emailAddress
    email.returnKeyType = .next
    password.textContentType = .password
    password.isSecureTextEntry = true
    password.returnKeyType = .go
    emailLabel.text = "Email address"
    passwordLabel.text = "Password"
    email.accessibilityLabel = emailLabel.text
    password.accessibilityLabel = passwordLabel.text
    email.placeholder = "name@example.com"
    password.placeholder = "Enter password"
    for (row, icon, field) in [(emailRow, emailIcon, email), (passwordRow, passwordIcon, password)] {
      row.axis = .horizontal
      row.alignment = .center
      row.spacing = 8
      row.isLayoutMarginsRelativeArrangement = true
      row.directionalLayoutMargins = NSDirectionalEdgeInsets(top: 0, leading: 12, bottom: 0, trailing: 12)
      row.layer.cornerRadius = 10
      row.layer.borderWidth = 1
      row.layer.borderColor = border.cgColor
      icon.contentMode = .scaleAspectFit
      icon.isAccessibilityElement = false
      icon.widthAnchor.constraint(equalToConstant: 20).isActive = true
      icon.heightAnchor.constraint(equalToConstant: 20).isActive = true
      row.addArrangedSubview(icon)
      row.addArrangedSubview(field)
      field.heightAnchor.constraint(equalTo: row.heightAnchor).isActive = true
      row.heightAnchor.constraint(greaterThanOrEqualToConstant: 48).isActive = true
    }
    eye.widthAnchor.constraint(equalToConstant: 28).isActive = true
    eye.heightAnchor.constraint(equalToConstant: 44).isActive = true
    eye.addTarget(self, action: #selector(togglePassword), for: .touchUpInside)
    passwordRow.addArrangedSubview(eye)
    updateEye()
    stack.axis = .vertical
    stack.spacing = 8
    stack.alignment = .fill
    [emailLabel, emailRow, passwordLabel, passwordRow].forEach { stack.addArrangedSubview($0) }
    stack.setCustomSpacing(12, after: emailRow)
    stack.translatesAutoresizingMaskIntoConstraints = false
    addSubview(stack)
    NSLayoutConstraint.activate([
      stack.topAnchor.constraint(equalTo: topAnchor, constant: 4),
      stack.leadingAnchor.constraint(equalTo: leadingAnchor),
      stack.trailingAnchor.constraint(equalTo: trailingAnchor),
      stack.bottomAnchor.constraint(equalTo: bottomAnchor),
      emailRow.heightAnchor.constraint(equalTo: passwordRow.heightAnchor)
    ])
  }

  func setLabels(emailTitle: String? = nil, passwordTitle: String? = nil) {
    if let title = emailTitle { emailLabel.text = title; email.accessibilityLabel = title }
    if let title = passwordTitle { passwordLabel.text = title; password.accessibilityLabel = title }
  }
  func setTextColor(_ color: UIColor) {
    email.textColor = color; password.textColor = color
    emailLabel.textColor = color; passwordLabel.textColor = color
  }
  func setMutedColor(_ color: UIColor) {
    guard muted != color || emailIcon.tintColor == nil else { return }
    muted = color; emailIcon.tintColor = color; passwordIcon.tintColor = color; eye.tintColor = color
    setEmailPlaceholder(email.placeholder ?? "name@example.com")
    setPasswordPlaceholder(password.placeholder ?? "Enter password")
  }
  func setBorderColor(_ color: UIColor) { border = color; emailRow.layer.borderColor = color.cgColor; passwordRow.layer.borderColor = color.cgColor }
  func setCardColor(_ color: UIColor) { emailRow.backgroundColor = color; passwordRow.backgroundColor = color }
  func setDarkKeyboard(_ dark: Bool) {
    let appearance: UIKeyboardAppearance = dark ? .dark : .light
    if email.keyboardAppearance != appearance { email.keyboardAppearance = appearance }
    if password.keyboardAppearance != appearance { password.keyboardAppearance = appearance }
  }
  func setEmailPlaceholder(_ value: String) { email.attributedPlaceholder = NSAttributedString(string: value, attributes: [.foregroundColor: muted]) }
  func setPasswordPlaceholder(_ value: String) { password.attributedPlaceholder = NSAttributedString(string: value, attributes: [.foregroundColor: muted]) }
  func setRegister(_ value: Bool) {
    guard value != registration else { return }
    cancelAssist(); assistAttempted = false
    registration = value
    password.text = ""; password.textContentType = value ? .newPassword : .password
    setRevealed(false)
    if !value { queueAssist() }
  }
  private func updateEye() {
    eye.setImage(UIImage(systemName: revealed ? "eye.slash" : "eye"), for: .normal)
    eye.accessibilityLabel = revealed ? hideLabel : showLabel
  }
  func updateEyeLabels(show: String? = nil, hide: String? = nil) {
    if let show = show { showLabel = show }; if let hide = hide { hideLabel = hide }; updateEye()
  }
  private func setRevealed(_ value: Bool) {
    guard revealed != value else { return }
    let text = password.text
    revealed = value; password.isSecureTextEntry = !value; password.text = text
    updateEye()
  }
  @objc private func togglePassword() { setRevealed(!revealed) }
  func clearPassword() { cancelAssist(); password.text = ""; setRevealed(false); assistAttempted = false }
  func clearAll() { clearPassword(); email.text = "" }
  func dismissFields() { cancelAssist(); _ = email.resignFirstResponder(); _ = password.resignFirstResponder(); assistAttempted = false }
  func snapshot() -> [String: String] { ["email": email.text ?? "", "password": password.text ?? ""] }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil { cancelAssist(); assistAttempted = false }
    else { queueAssist() }
  }
  private func queueAssist() { DispatchQueue.main.async { [weak self] in self?.beginAssist() } }
  private func beginAssist() {
    // Apple's inline authorization UI is attached to the same username and
    // password fields. No modal, no separate button, and no automatic login.
    // Normal UIKit AutoFill remains enabled if inline requests are unavailable.
    guard #available(iOS 16.0, *), !registration, !assistAttempted, let anchor = window else { return }
    assistAttempted = true
    let controller = ASAuthorizationController(authorizationRequests: [ASAuthorizationPasswordProvider().createRequest()])
    inlineController = controller; inlineAnchor = anchor
    controller.delegate = self; controller.presentationContextProvider = self
    controller.performAutoFillAssistedRequests()
  }
  private func cancelAssist() {
    let current = inlineController; inlineController = nil; inlineAnchor = nil
    if #available(iOS 16.0, *) { current?.cancel() }
  }
  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    window ?? inlineAnchor ?? ASPresentationAnchor()
  }
  func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
    guard inlineController === controller, window != nil, !registration else { return }
    inlineController = nil; inlineAnchor = nil
    guard let credential = authorization.credential as? ASPasswordCredential else { return }
    // The OS authenticated the user's selection. Populate only the original
    // live fields, so the user can review/edit and explicitly submit later.
    email.text = credential.user
    password.text = credential.password
    setRevealed(false)
  }
  func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
    if inlineController === controller { inlineController = nil; inlineAnchor = nil }
    // Standard keyboard Password AutoFill and manual typing still work.
  }
  func textFieldDidBeginEditing(_ textField: UITextField) { onFieldFocus([:]); beginAssist() }
  func textFieldShouldReturn(_ textField: UITextField) -> Bool {
    if textField === email { _ = password.becomeFirstResponder() }
    else { onReturn([:]) }
    return false
  }
}

public class CredentialFieldModule: Module {
  public func definition() -> ModuleDefinition {
    Name("In360CredentialField")
    View(CredentialFormView.self) {
      Events("onReturn", "onFieldFocus")
      Prop("register") { (view: CredentialFormView, value: Bool) in view.setRegister(value) }
      Prop("emailLabel") { (view: CredentialFormView, value: String) in view.setLabels(emailTitle: value) }
      Prop("passwordLabel") { (view: CredentialFormView, value: String) in view.setLabels(passwordTitle: value) }
      Prop("emailPlaceholder") { (view: CredentialFormView, value: String) in view.setEmailPlaceholder(value) }
      Prop("passwordPlaceholder") { (view: CredentialFormView, value: String) in view.setPasswordPlaceholder(value) }
      Prop("textColor") { (view: CredentialFormView, value: UIColor) in view.setTextColor(value) }
      Prop("mutedColor") { (view: CredentialFormView, value: UIColor) in view.setMutedColor(value) }
      Prop("borderColor") { (view: CredentialFormView, value: UIColor) in view.setBorderColor(value) }
      Prop("cardColor") { (view: CredentialFormView, value: UIColor) in view.setCardColor(value) }
      Prop("darkKeyboard") { (view: CredentialFormView, value: Bool) in view.setDarkKeyboard(value) }
      Prop("showPasswordLabel") { (view: CredentialFormView, value: String) in view.updateEyeLabels(show: value) }
      Prop("hidePasswordLabel") { (view: CredentialFormView, value: String) in view.updateEyeLabels(hide: value) }
      AsyncFunction("readCredentials") { (view: CredentialFormView) -> [String: String] in view.snapshot() }
      AsyncFunction("blur") { (view: CredentialFormView) in view.dismissFields() }
      AsyncFunction("clearPassword") { (view: CredentialFormView) in view.clearPassword() }
      AsyncFunction("clearAll") { (view: CredentialFormView) in view.clearAll() }
    }
  }
}
