import ExpoModulesCore
import Foundation
import StoreKit

public class StoreKitSoloModule: Module {
  private let solo = "uk.co.in360view.app.solo.monthly"
  @MainActor private var busy = false
  private let error = NSError(domain: "In360View.StoreKit", code: 1)

  public func definition() -> ModuleDefinition {
    Name("In360StoreKitSolo")
    AsyncFunction("product") { (environment: String, promise: Promise) in
      Task { @MainActor in
        guard #available(iOS 16.0, *) else { promise.resolve(nil); return }
        do {
          let product = try await self.lookup(environment)
          let prices = try await StoreKitSoloPolicy.displayedPrices(product)
          var result: [String: Any] = ["id": product.id, "price": prices.monthly]
          if let introPrice = prices.introductory { result["introPrice"] = introPrice }
          promise.resolve(result)
        } catch { promise.resolve(nil) }
      }
    }
    AsyncFunction("purchase") { (owner: String, environment: String, expectedPrice: String, expectedIntroPrice: String?, promise: Promise) in
      Task { @MainActor in
        guard #available(iOS 16.0, *), let accountToken = UUID(uuidString: owner) else {
          promise.reject("ERR_STOREKIT_UNAVAILABLE", "StoreKit is unavailable."); return
        }
        guard !self.busy else { promise.reject("ERR_STOREKIT_BUSY", "A purchase is already being checked."); return }
        self.busy = true
        defer { self.busy = false }
        do {
          let product = try await self.lookup(environment)
          let prices = try await StoreKitSoloPolicy.displayedPrices(product)
          guard prices.monthly == expectedPrice, prices.introductory == expectedIntroPrice else { throw self.error }
          // Only an explicit UI button can invoke purchase. No automatic trial
          // activation or charge. StoreKit displays Apple's confirmation sheet.
          let result = try await product.purchase(options: [.appAccountToken(accountToken)])
          switch result {
          case .success(let verification):
            guard case .verified(let transaction) = verification,
              self.matches(transaction, accountToken, environment) else { throw self.error }
            promise.resolve(["status": "verified", "id": String(transaction.id), "proof": verification.jwsRepresentation])
          case .pending: promise.resolve(["status": "pending"])
          case .userCancelled: promise.resolve(["status": "cancelled"])
          @unknown default: throw self.error
          }
          // Do not finish here: server verification / idempotent recording
          // must succeed first. Interrupted verification can be restored.
        } catch { promise.reject("ERR_STOREKIT_CHECK", "Apple could not complete the purchase check.") }
      }
    }
    AsyncFunction("restore") { (owner: String, environment: String, promise: Promise) in
      Task { @MainActor in
        guard #available(iOS 16.0, *), let accountToken = UUID(uuidString: owner) else {
          promise.reject("ERR_STOREKIT_UNAVAILABLE", "StoreKit is unavailable."); return
        }
        guard !self.busy else { promise.reject("ERR_STOREKIT_BUSY", "A purchase is already being checked."); return }
        self.busy = true
        defer { self.busy = false }
        do {
          try await self.requireEnvironment(environment)
          // May prompt for App Store authentication; only on Restore button.
          try await AppStore.sync()
          var results: [[String: String]] = []
          var seen: Set<UInt64> = []
          for await verification in StoreKit.Transaction.unfinished {
            if case .verified(let transaction)=verification, self.matches(transaction,accountToken,environment),
              seen.insert(transaction.id).inserted {
              results.append(["id": String(transaction.id), "proof": verification.jwsRepresentation])
            }
          }
          for await verification in StoreKit.Transaction.currentEntitlements {
            if case .verified(let transaction)=verification, self.matches(transaction,accountToken,environment),
              seen.insert(transaction.id).inserted {
              results.append(["id": String(transaction.id), "proof": verification.jwsRepresentation])
            }
          }
          promise.resolve(results)
        } catch { promise.reject("ERR_STOREKIT_RESTORE", "Apple could not restore purchases.") }
      }
    }
    AsyncFunction("finish") { (owner: String, transactionId: String, environment: String, promise: Promise) in
      Task { @MainActor in
        guard #available(iOS 16.0, *), let accountToken=UUID(uuidString:owner),
              let id=UInt64(transactionId) else { promise.resolve(false); return }
        do {
          try await self.requireEnvironment(environment)
          for await verification in StoreKit.Transaction.unfinished {
            if case .verified(let transaction)=verification, transaction.id==id,
              self.matches(transaction,accountToken,environment) { await transaction.finish(); break }
          }
          // A previously finished current entitlement is safe to restore too.
          promise.resolve(true)
        } catch { promise.resolve(false) }
      }
    }
  }

  @available(iOS 16.0, *)
  @MainActor private func requireEnvironment(_ environment: String) async throws {
    // Do not mix Sandbox and Production app acquisition. Apple verifies
    // environment and current UK storefront before any native purchase.
    guard case .verified(let app) = try await AppTransaction.shared,
          (environment == "Sandbox" && app.environment == .sandbox || environment == "Production" && app.environment == .production),
          let storefront = await Storefront.current, storefront.countryCode == "GBR" else {
      throw error
    }
  }

  @available(iOS 16.0, *)
  @MainActor private func lookup(_ environment: String) async throws -> Product {
    try await requireEnvironment(environment)
    let products = try await Product.products(for:[solo])
    return try StoreKitSoloPolicy.monthlyProduct(products)
  }

  @available(iOS 16.0, *)
  private func matches(_ transaction: StoreKit.Transaction, _ owner: UUID, _ environment: String) -> Bool {
    return StoreKitSoloPolicy.matches(transaction, owner: owner, environment: environment)
  }
}
