import ExpoModulesCore
import Foundation
import Vision

public class GuruVisionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GuruVision")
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
