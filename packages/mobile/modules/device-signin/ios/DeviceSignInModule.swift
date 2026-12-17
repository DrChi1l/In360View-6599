import ExpoModulesCore
import Foundation
import LocalAuthentication
import Security

private enum VaultError: Error {
  case unavailable, locked, storage
}

public class DeviceSignInModule: Module {
  // UserDefaults stores only an install marker, never the grant. A reinstall
  // must not offer a grant left behind in Keychain by a prior installation.
  private let marker = "in360view.device-signin.enrolled.v1"

  private var query: [String: Any] {
    [kSecClass as String: kSecClassGenericPassword,
     kSecAttrService as String: "uk.co.in360view.app.device-signin.v1",
     kSecAttrAccount as String: "refresh-grant",
     kSecAttrSynchronizable as String: false]
  }

  private func clear() throws {
    UserDefaults.standard.removeObject(forKey: marker)
    let status = SecItemDelete(query as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else {
      throw VaultError.storage
    }
  }

  public func definition() -> ModuleDefinition {
    Name("In360DeviceSignIn")

    AsyncFunction("canEnroll") { () -> Bool in
      LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
    }

    AsyncFunction("hasGrant") { () -> Bool in
      UserDefaults.standard.bool(forKey: self.marker)
    }

    AsyncFunction("remove") { () in
      try self.clear()
    }

    AsyncFunction("save") { (grant: String) in
      guard LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil),
            let control = SecAccessControlCreateWithFlags(
              nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .userPresence, nil)
      else { throw VaultError.unavailable }

      try self.clear()
      var item = self.query
      item[kSecValueData as String] = Data(grant.utf8)
      item[kSecAttrAccessControl as String] = control
      guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else {
        throw VaultError.storage
      }
      UserDefaults.standard.set(true, forKey: self.marker)
    }

    AsyncFunction("read") { () -> String? in
      guard UserDefaults.standard.bool(forKey: self.marker) else { return nil }
      let context = LAContext()
      context.localizedReason = "Sign in to your In360View workspace"
      context.localizedFallbackTitle = "Use iPhone Passcode"
      defer { context.invalidate() }
      var item = self.query
      item[kSecUseAuthenticationContext as String] = context
      item[kSecMatchLimit as String] = kSecMatchLimitOne
      item[kSecReturnData as String] = true
      var value: CFTypeRef?
      let status = SecItemCopyMatching(item as CFDictionary, &value)
      if status == errSecItemNotFound {
        UserDefaults.standard.removeObject(forKey: self.marker)
        return nil
      }
      guard status == errSecSuccess, let data = value as? Data,
            let grant = String(data: data, encoding: .utf8) else { throw VaultError.locked }
      return grant
    }
  }
}
