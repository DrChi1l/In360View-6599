import Foundation
import StoreKit

/// Shared native policy, compiled into the Expo module and unsigned local QA
/// test target. Local Xcode transactions can never satisfy the live gate.
@available(iOS 16.0, *)
enum StoreKitSoloPolicy {
  static let productId = "uk.co.in360view.app.solo.monthly"
  static let error = NSError(domain: "In360View.StoreKit", code: 1)

  static func monthlyProduct(_ products: [Product]) throws -> Product {
    guard products.count == 1, let product = products.first, product.id == productId,
          product.type == .autoRenewable,
          let subscription = product.subscription,
          subscription.subscriptionPeriod.unit == .month, subscription.subscriptionPeriod.value == 1 else { throw error }
    return product
  }

  static func displayedPrices(_ product: Product) async throws -> (monthly: String, introductory: String?) {
    var intro: String? = nil
    if let subscription = product.subscription, await subscription.isEligibleForIntroOffer,
       let offer = subscription.introductoryOffer {
      guard offer.period.unit == .month, offer.period.value == 1, offer.periodCount == 1,
            offer.paymentMode == .payAsYouGo || offer.paymentMode == .payUpFront else { throw error }
      intro = offer.displayPrice
    }
    return (product.displayPrice, intro)
  }

  static func matchesIdentity(_ transaction: StoreKit.Transaction, owner: UUID) -> Bool {
    transaction.productID == productId && transaction.appAccountToken == owner
      && transaction.ownershipType == .purchased && transaction.purchasedQuantity == 1
  }

  static func matches(_ transaction: StoreKit.Transaction, owner: UUID, environment: String) -> Bool {
    (environment == "Sandbox" && transaction.environment == .sandbox || environment == "Production" && transaction.environment == .production)
      && matchesIdentity(transaction, owner: owner)
  }
}
