import ExpoModulesCore
import UIKit

// One native form owns both genuine UIKit text inputs. Password AutoFill can
// inspect both fields together, even when React updates unrelated UI state.
// The fields remain uncontrolled; only a guarded submit reads their values.
final class CredentialFormView: ExpoView, UITextFieldDelegate {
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
  private var diagnostics: [String] = []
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
      field.addTarget(self, action: #selector(fieldChanged(_:)), for: .editingChanged)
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
    NotificationCenter.default.addObserver(self, selector: #selector(willResignActive(_:)), name: UIApplication.willResignActiveNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(didBecomeActive(_:)), name: UIApplication.didBecomeActiveNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(didEnterBackground(_:)), name: UIApplication.didEnterBackgroundNotification, object: nil)
    record("created")
  }

  deinit { NotificationCenter.default.removeObserver(self) }

  // Local, bounded diagnostic trail. Never retain or print a credential,
  // its length, a keypress, an account identifier, or an error payload.
  private func record(_ event: String) {
    guard !registration else { return }
    let focus = email.isFirstResponder ? "email" : (password.isFirstResponder ? "password" : "none")
    let flags = "email=" + (email.hasText ? "yes" : "no") + " password=" + (password.hasText ? "yes" : "no")
    let entry = event + " / " + focus + " / " + flags
    guard diagnostics.last != entry else { return }
    diagnostics.append(entry)
    if diagnostics.count > 16 { diagnostics.removeFirst(diagnostics.count - 16) }
  }
  func fillDiagnostics() -> String {
    record("read")
    return diagnostics.joined(separator: "\n")
  }
  @objc private func fieldChanged(_ field: UITextField) {
    record(field === email ? "email changed" : "password changed")
  }
  @objc private func willResignActive(_ notification: Notification) { record("inactive") }
  @objc private func didEnterBackground(_ notification: Notification) { record("background") }
  @objc private func didBecomeActive(_ notification: Notification) {
    record("active")
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in self?.record("settled") }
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
    registration = value
    diagnostics.removeAll()
    password.text = ""; password.textContentType = value ? .newPassword : .password
    setRevealed(false)
    if !value { record("sign-in") }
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
  func clearPassword() { password.text = ""; setRevealed(false); record("clear password") }
  func clearAll() { clearPassword(); email.text = ""; record("clear both") }
  func dismissFields() { _ = email.resignFirstResponder(); _ = password.resignFirstResponder(); record("dismiss") }
  func snapshot() -> [String: String] {
    record("submit")
    return ["email": email.text ?? "", "password": password.text ?? ""]
  }

  // The OS owns Password AutoFill suggestions for standard UIKit fields.
  // Do not create a second, competing inline ASAuthorization request.
  override func didMoveToWindow() {
    super.didMoveToWindow()
    record(window == nil ? "detached" : "attached")
  }
  func textFieldDidBeginEditing(_ textField: UITextField) {
    record(textField === email ? "focus email" : "focus password")
    onFieldFocus([:])
  }
  func textFieldDidEndEditing(_ textField: UITextField) {
    record(textField === email ? "blur email" : "blur password")
  }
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
      AsyncFunction("readFillDiagnostics") { (view: CredentialFormView) -> String in view.fillDiagnostics() }
      AsyncFunction("blur") { (view: CredentialFormView) in view.dismissFields() }
      AsyncFunction("clearPassword") { (view: CredentialFormView) in view.clearPassword() }
      AsyncFunction("clearAll") { (view: CredentialFormView) in view.clearAll() }
    }
  }
}
