import ExpoModulesCore
import Foundation
import LocalAuthentication
import Security
import CommonCrypto
import UIKit

private enum VaultError: Error {
  case unavailable, invalidPin, storage, missing
}

// The refresh grant stays in this app's device-only Keychain. The PIN itself
// is never saved: PBKDF2 with a random salt creates the verifier. Five failures
// durably remove quick access; the user's actual password is then required.
private struct PINRecord: Codable {
  var grant: String
  let salt: Data
  let verifier: Data
  let binding: String
  var failures: Int
}

public class DeviceSignInModule: Module {
  private let marker = "in360view.device-signin.enrolled.v2"
  private let biometricMarker = "in360view.device-signin.biometric.v2"
  private let deadline = "in360view.device-signin.deadline.v2"
  private let legacyMarker = "in360view.device-signin.enrolled.v1"
  // Keychain authentication is synchronous and can wait for system UI.
  // Expo otherwise shares one serial AsyncFunctionQueue across modules.
  // Keep it isolated so splash, storage and other native features can continue.
  private let signInQueue = DispatchQueue(label: "uk.co.in360view.device-signin", qos: .userInitiated)
  private let mutex = NSLock()
  private var authenticatedBinding: String?

  private func query(_ service: String) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword,
     kSecAttrService as String: "uk.co.in360view.app.device-signin." + service,
     kSecAttrAccount as String: "refresh-grant",
     kSecAttrSynchronizable as String: false]
  }

  private var pinQuery: [String: Any] { query("pin.v2") }
  private var bioQuery: [String: Any] { query("biometry.v2") }

  private func locked<T>(_ work: () throws -> T) rethrows -> T {
    mutex.lock()
    defer { mutex.unlock() }
    return try work()
  }

  private func clearLocked() {
    // Remove install markers first: storage failure must not allow an old
    // account to unlock. A reinstall must also require full sign-in.
    let defaults = UserDefaults.standard
    for key in [marker, biometricMarker, deadline, legacyMarker] {
      defaults.removeObject(forKey: key)
    }
    authenticatedBinding = nil
    for item in [pinQuery, bioQuery, query("v1")] {
      _ = SecItemDelete(item as CFDictionary)
    }
  }

  private func hasGrantLocked() -> Bool {
    let defaults = UserDefaults.standard
    guard defaults.bool(forKey: marker) else { return false }
    let until = defaults.double(forKey: deadline)
    guard until > Date().timeIntervalSince1970 * 1000 else {
      if until > 0 { suspendLocked() }
      return false
    }
    return true
  }

  private func recordLocked() throws -> PINRecord {
    var attributes = pinQuery
    attributes[kSecReturnData as String] = true
    attributes[kSecMatchLimit as String] = kSecMatchLimitOne
    var value: CFTypeRef?
    let status = SecItemCopyMatching(attributes as CFDictionary, &value)
    if status == errSecItemNotFound { throw VaultError.missing }
    guard status == errSecSuccess,
          let data = value as? Data,
          let record = try? JSONDecoder().decode(PINRecord.self, from: data)
    else { throw VaultError.storage }
    return record
  }

  private func writeLocked(_ record: PINRecord, creating: Bool = false) throws {
    let data = try JSONEncoder().encode(record)
    if creating {
      var attributes = pinQuery
      attributes[kSecValueData as String] = data
      attributes[kSecAttrAccessible as String] = kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly
      guard SecItemAdd(attributes as CFDictionary, nil) == errSecSuccess else {
        throw VaultError.storage
      }
    } else {
      let change = [kSecValueData as String: data]
      guard SecItemUpdate(pinQuery as CFDictionary, change as CFDictionary) == errSecSuccess else {
        throw VaultError.storage
      }
    }
  }

  private func pinVerifier(_ pin: String, _ salt: Data) throws -> Data {
    guard pin.utf8.count == 6, pin.utf8.allSatisfy({ $0 >= 48 && $0 <= 57 }) else {
      throw VaultError.invalidPin
    }
    let bytes = Data(pin.utf8)
    let length = 32
    var output = Data(count: length)
    let status = output.withUnsafeMutableBytes { dest in
      bytes.withUnsafeBytes { source in
        salt.withUnsafeBytes { saltBytes in
          CCKeyDerivationPBKDF(
            CCPBKDFAlgorithm(kCCPBKDF2),
            source.baseAddress!.assumingMemoryBound(to: CChar.self), bytes.count,
            saltBytes.baseAddress!.assumingMemoryBound(to: UInt8.self), salt.count,
            CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), 150_000,
            dest.baseAddress!.assumingMemoryBound(to: UInt8.self), length)
        }
      }
    }
    guard status == 0 else { throw VaultError.storage }
    return output
  }

  private func randomSalt() throws -> Data {
    var salt = Data(count: 32)
    let status = salt.withUnsafeMutableBytes { bytes in
      SecRandomCopyBytes(kSecRandomDefault, 32, bytes.baseAddress!)
    }
    guard status == errSecSuccess else { throw VaultError.storage }
    return salt
  }

  private func matches(_ first: Data, _ second: Data) -> Bool {
    guard first.count == second.count else { return false }
    var difference: UInt8 = 0
    for (a,b) in zip(first,second) { difference |= a ^ b }
    return difference == 0
  }

  // Invalidate quick access immediately, but keep the existing device-only PIN verifier.
  // The protected record carries the original owner even after the token expires.
  private func ownerIdentity(_ grant: String) throws -> String {
    guard let obj = try JSONSerialization.jsonObject(with: Data(grant.utf8)) as? [String: Any],
          let owner = obj["userId"] as? String, !owner.isEmpty
    else { throw VaultError.unavailable }
    return owner
  }

  private func suspendLocked() {
    let defaults = UserDefaults.standard
    guard defaults.bool(forKey: marker) else { return }
    defaults.set(0.0, forKey: deadline)
    authenticatedBinding = nil
    // The cleared deadline blocks all PIN/biometry reads even if Keychain is temporarily unavailable.
    if var record = try? recordLocked(), let owner = try? ownerIdentity(record.grant),
       let data = try? JSONSerialization.data(withJSONObject: ["userId": owner, "until": 0] as [String: Any]),
       let suspended = String(data: data, encoding: .utf8) {
      record.grant = suspended
      try? writeLocked(record)
    }
  }

  private func grantIdentity(_ grant: String) throws -> (String, Double) {
    guard let obj = try JSONSerialization.jsonObject(with: Data(grant.utf8)) as? [String: Any],
          let owner = obj["userId"] as? String, !owner.isEmpty,
          let until = obj["until"] as? Double, until.isFinite,
          until > Date().timeIntervalSince1970 * 1000
    else { throw VaultError.unavailable }
    return (owner, until)
  }

  private func enableBiometricsLocked(_ binding: String) {
    guard LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil),
          let control = SecAccessControlCreateWithFlags(
            nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .biometryCurrentSet, nil)
    else { return }
    var item = bioQuery
    item[kSecValueData as String] = Data(binding.utf8)
    item[kSecAttrAccessControl as String] = control
    if SecItemAdd(item as CFDictionary, nil) == errSecSuccess {
      UserDefaults.standard.set(true, forKey: biometricMarker)
    }
  }

  public func definition() -> ModuleDefinition {
    Name("In360DeviceSignIn")

    AsyncFunction("canEnroll") { () -> Bool in
      LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
    }.runOnQueue(signInQueue)

    AsyncFunction("hasBiometrics") { () -> Bool in
      self.locked {
        self.hasGrantLocked() && UserDefaults.standard.bool(forKey: self.biometricMarker)
          && LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
      }
    }.runOnQueue(signInQueue)

    AsyncFunction("hasGrant") { () -> Bool in
      self.locked { self.hasGrantLocked() }
    }.runOnQueue(signInQueue)

    AsyncFunction("hasEnrollment") { () -> Bool in
      self.locked { UserDefaults.standard.bool(forKey: self.marker) }
    }.runOnQueue(signInQueue)

    AsyncFunction("remove") { () in
      self.locked { self.clearLocked() }
    }.runOnQueue(signInQueue)

    AsyncFunction("suspend") { () in
      self.locked { self.suspendLocked() }
    }.runOnQueue(signInQueue)

    // Called only after the app's server-verified full email/password sign-in.
    // Ordinary PIN/biometry refresh uses rotate, which cannot extend the deadline.
    AsyncFunction("renewAfterPassword") { (grant: String) -> Bool in
      try self.locked {
        self.authenticatedBinding = nil
        guard UserDefaults.standard.bool(forKey: self.marker),
              LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        else { return false }
        var record: PINRecord
        do { record = try self.recordLocked() }
        catch VaultError.missing { return false }
        let (owner, until) = try self.grantIdentity(grant)
        guard try self.ownerIdentity(record.grant) == owner else { return false }
        record.grant = grant
        record.failures = 0
        try self.writeLocked(record)
        UserDefaults.standard.set(until, forKey: self.deadline)
        return true
      }
    }.runOnQueue(signInQueue)

    AsyncFunction("saveWithPIN") { (grant: String, pin: String) in
      try self.locked {
        guard LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        else { throw VaultError.unavailable }
        let (_, until) = try self.grantIdentity(grant)
        let salt = try self.randomSalt()
        let verifier = try self.pinVerifier(pin, salt)
        let record = PINRecord(grant: grant, salt: salt, verifier: verifier,
                               binding: UUID().uuidString, failures: 0)
        self.clearLocked()
        do {
          try self.writeLocked(record, creating: true)
          self.enableBiometricsLocked(record.binding)
          UserDefaults.standard.set(until, forKey: self.deadline)
          UserDefaults.standard.set(true, forKey: self.marker)
        } catch {
          self.clearLocked()
          throw error
        }
      }
    }.runOnQueue(signInQueue)

    AsyncFunction("readWithPIN") { (pin: String) -> [String: Any] in
      self.locked {
        self.authenticatedBinding = nil
        guard self.hasGrantLocked() else { return ["status": "expired"] }
        do {
          var record = try self.recordLocked()
          let candidate = try self.pinVerifier(pin, record.salt)
          guard self.matches(candidate, record.verifier) else {
            record.failures += 1
            if record.failures >= 5 {
              self.clearLocked()
              return ["status": "locked"]
            }
            try self.writeLocked(record)
            return ["status": "incorrect", "remaining": 5 - record.failures]
          }
          record.failures = 0
          try self.writeLocked(record)
          self.authenticatedBinding = record.binding
          return ["status": "ok", "grant": record.grant]
        } catch VaultError.invalidPin {
          return ["status": "invalid"]
        } catch VaultError.missing {
          self.clearLocked()
          return ["status": "expired"]
        } catch {
          self.suspendLocked()
          return ["status": "expired"]
        }
      }
    }.runOnQueue(signInQueue)

    AsyncFunction("readWithBiometrics") { () -> [String: Any] in
      let eligible = self.locked {
        self.authenticatedBinding = nil
        return self.hasGrantLocked() && UserDefaults.standard.bool(forKey: self.biometricMarker)
      }
      guard eligible else { return ["status": "unavailable"] }
      let context = LAContext()
      context.localizedReason = "Unlock your In360View workspace"
      context.localizedFallbackTitle = ""
      // A real background transition cancels any in-progress authentication.
      // Face ID itself may briefly make the app inactive; do not cancel that.
      let background = NotificationCenter.default.addObserver(
        forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: nil
      ) { _ in context.invalidate() }
      defer {
        NotificationCenter.default.removeObserver(background)
        context.invalidate()
      }
      var item = self.bioQuery
      item[kSecUseAuthenticationContext as String] = context
      item[kSecMatchLimit as String] = kSecMatchLimitOne
      item[kSecReturnData as String] = true
      var value: CFTypeRef?
      let status = SecItemCopyMatching(item as CFDictionary, &value)
      guard status == errSecSuccess, let data = value as? Data,
            let binding = String(data: data, encoding: .utf8)
      else {
        if status == errSecItemNotFound { UserDefaults.standard.removeObject(forKey: self.biometricMarker) }
        return ["status": "unavailable"]
      }
      return self.locked {
        guard self.hasGrantLocked(), var record = try? self.recordLocked(),
              record.binding == binding else { return ["status": "expired"] }
        do {
          record.failures = 0
          try self.writeLocked(record)
          self.authenticatedBinding = record.binding
          return ["status": "ok", "grant": record.grant]
        } catch {
          self.suspendLocked()
          return ["status": "expired"]
        }
      }
    }.runOnQueue(signInQueue)

    AsyncFunction("rotate") { (grant: String) in
      try self.locked {
        defer { self.authenticatedBinding = nil }
        guard self.hasGrantLocked(), var record = try? self.recordLocked(),
              self.authenticatedBinding == record.binding,
              let old = try? self.grantIdentity(record.grant),
              let new = try? self.grantIdentity(grant),
              old.0 == new.0, old.1 == new.1
        else { throw VaultError.unavailable }
        record.grant = grant
        try self.writeLocked(record)
      }
    }.runOnQueue(signInQueue)
  }
}

