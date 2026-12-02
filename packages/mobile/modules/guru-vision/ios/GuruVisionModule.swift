import ExpoModulesCore
import Foundation
import Vision

public class GuruVisionModule: Module {
  private let referenceLibrary = GuruReferenceLibrary()
  public func definition() -> ModuleDefinition {
    Name("GuruVision")
    AsyncFunction("importReferencePack") { (uri: String, scope: String) -> [String: Any] in try self.referenceLibrary.importPack(uri,scope) }
    AsyncFunction("referenceStatus") { (scope: String) -> [String: Any] in try self.referenceLibrary.status(scope) }
    AsyncFunction("rankReferences") { (uri: String, scope: String) -> [[String: Any]] in try self.referenceLibrary.classify(uri,scope) }
    AsyncFunction("learnReference") { (uri: String, category: String, scope: String) -> [String: Any] in try self.referenceLibrary.learn(uri,category,scope) }
    AsyncFunction("clearReferences") { (scope: String) in try self.referenceLibrary.clear(scope) }
    AsyncFunction("compare") { (uri: String, references: [String]) -> [Double] in
      func printFor(_ value: String) throws -> VNFeaturePrintObservation {
        guard let url = URL(string: value), url.isFileURL else {
          throw NSError(domain: "GuruVision", code: 2, userInfo: [NSLocalizedDescriptionKey: "Local photographs required."])
        }
        let request = VNGenerateImageFeaturePrintRequest()
        try VNImageRequestHandler(url: url, options: [:]).perform([request])
        guard let observation = request.results?.first as? VNFeaturePrintObservation else {
          throw NSError(domain: "GuruVision", code: 3, userInfo: [NSLocalizedDescriptionKey: "No image features found."])
        }
        return observation
      }
      let target = try printFor(uri)
      return references.prefix(12).map { reference in
        do {
          let sample = try printFor(reference)
          var distance: Float = 0
          try target.computeDistance(&distance, to: sample)
          return Double(distance)
        } catch { return -1 }
      }
    }
    AsyncFunction("classify") { (uri: String) -> [[String: Any]] in
      guard let url = URL(string: uri), url.isFileURL else {
        throw NSError(domain: "GuruVision", code: 1, userInfo: [NSLocalizedDescriptionKey: "Only local photographs can be analysed."])
      }
      let request = VNClassifyImageRequest()
      try VNImageRequestHandler(url: url, options: [:]).perform([request])
      let observations = request.results ?? []
      return observations.prefix(30).map {
        ["label": $0.identifier, "confidence": Double($0.confidence)]
      }
    }
  }
}
