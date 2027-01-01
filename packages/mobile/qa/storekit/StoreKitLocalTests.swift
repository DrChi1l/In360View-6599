import Foundation
import StoreKit
import StoreKitTest
import XCTest

@available(iOS 17.0, *)
@MainActor
final class StoreKitLocalTests: XCTestCase {
    private let owner = UUID(uuidString: "00000000-0000-4000-8000-000000000001")!
    private let other = UUID(uuidString: "00000000-0000-4000-8000-000000000002")!

    /// Absolutely no real receipts or StoreKit server: unique host, explicit
    /// local fixture, simulator-only build, local Xcode env verification before
    /// invoking even a simulated purchase.
    private func withSession(_ run: (SKTestSession, Product) async throws -> Void) async throws {
        #if targetEnvironment(simulator)
        let url = try XCTUnwrap(Bundle(for: StoreKitLocalTests.self).url(forResource: "SoloLocalQA", withExtension: "storekit"))
        let session = try SKTestSession(contentsOf: url)
        session.resetToDefaultState()
        session.clearTransactions()
        session.disableDialogs = true
        session.storefront = "GBR"
        defer { session.clearTransactions(); session.resetToDefaultState() }
        guard case .verified(let app) = try await AppTransaction.shared, app.environment == .xcode else {
            XCTFail("Local Xcode StoreKit session was not established; refusing purchase")
            return
        }
        let product = try StoreKitSoloPolicy.monthlyProduct(try await Product.products(for: [StoreKitSoloPolicy.productId]))
        try await run(session, product)
        #else
        throw XCTSkip("Local StoreKit QA runs only in the iOS simulator.")
        #endif
    }

    private func current() async -> [StoreKit.Transaction] {
        var result: [StoreKit.Transaction] = []
        for await verification in StoreKit.Transaction.currentEntitlements {
            if case .verified(let transaction) = verification, transaction.productID == StoreKitSoloPolicy.productId {
                result.append(transaction)
            }
        }
        return result
    }

    func testIntroductoryPriceThenExplicitPurchaseAndRestore() async throws {
        try await withSession { _, product in
            let pricing = try await StoreKitSoloPolicy.displayedPrices(product)
            XCTAssertEqual(product.price, Decimal(string: "29.99"))
            XCTAssertEqual(product.subscription?.introductoryOffer?.price, Decimal(string: "19.99"))
            XCTAssertFalse(pricing.monthly.isEmpty)
            XCTAssertNotNil(pricing.introductory)
            let before = await current()
            XCTAssertTrue(before.isEmpty, "Looking up a price alone must not purchase")

            // Test the same StoreKit 2 purchase call as the actual module. Local
            // session disables dialogs; no network receipt or live payment.
            let result = try await product.purchase(options: [.appAccountToken(owner)])
            guard case .success(.verified(let transaction)) = result else {
                XCTFail("Expected verified local purchase"); return
            }
            XCTAssertEqual(transaction.environment, .xcode)
            XCTAssertTrue(StoreKitSoloPolicy.matchesIdentity(transaction, owner: owner))
            XCTAssertFalse(StoreKitSoloPolicy.matchesIdentity(transaction, owner: other))
            XCTAssertFalse(StoreKitSoloPolicy.matches(transaction, owner: owner, environment: "Production"))
            XCTAssertFalse(StoreKitSoloPolicy.matches(transaction, owner: owner, environment: "Sandbox"))
            XCTAssertFalse(StoreKitSoloPolicy.matches(transaction, owner: owner, environment: "Xcode"))
            await transaction.finish()
            // Explicit restore; enumerating current verified local entitlements
            // must not create a second purchase. This is not a server grant.
            try await AppStore.sync()
            let restored = await current()
            XCTAssertEqual(restored.count, 1)
            XCTAssertEqual(restored.first?.originalID, transaction.originalID)
            XCTAssertEqual(restored.first?.appAccountToken, owner)
            let after = try await StoreKitSoloPolicy.displayedPrices(product)
            XCTAssertNil(after.introductory, "One introductory offer per group after purchase")
        }
    }

    func testRenewalThenExpiry() async throws {
        try await withSession { session, product in
            session.timeRate = .oneRenewalEveryTenSeconds
            let result = try await product.purchase(options: [.appAccountToken(owner)])
            guard case .success(.verified(let first)) = result else { XCTFail("Expected local purchase"); return }
            await first.finish()
            var renewed: StoreKit.Transaction?
            for _ in 0..<30 {
                let values = await current()
                if let value = values.first(where: { $0.originalID == first.originalID && $0.id != first.id }) {
                    renewed = value
                    break
                }
                try await Task.sleep(nanoseconds: 1_000_000_000)
            }
            let renewal = try XCTUnwrap(renewed, "Expected an accelerated StoreKit renewal")
            XCTAssertTrue(StoreKitSoloPolicy.matchesIdentity(renewal, owner: owner))
            XCTAssertEqual(renewal.environment, .xcode)
            await renewal.finish()
            try session.expireSubscription(productIdentifier: StoreKitSoloPolicy.productId)
            var remaining = await current()
            for _ in 0..<10 where !remaining.isEmpty {
                try await Task.sleep(nanoseconds: 1_000_000_000)
                remaining = await current()
            }
            XCTAssertTrue(remaining.isEmpty, "Expired local entitlement must not remain active")
        }
    }
}
