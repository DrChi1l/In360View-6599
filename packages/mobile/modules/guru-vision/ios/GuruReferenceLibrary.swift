import Foundation
import Vision
import ImageIO
import CoreGraphics

// Private exemplar classifier: no raw photos are retained by the app after import.
// The separate property validation set is evaluated but never added to the index.
final class GuruReferenceLibrary {
  struct Entry: Decodable { let category: String; let group: String; let split: String; let jpeg: String }
  struct Pack: Decodable { let format: String; let entries: [Entry] }
  struct Sample: Codable { let category: String; let group: String; let full: [Float]; let centre: [Float] }
  struct Stats: Codable { var references: Int; var categories: Int; var validation: Int; var correct: Int; var accepted: Int; var acceptedCorrect: Int; var learned: Int }
  struct Index: Codable { let revision: Int; var samples: [Sample]; var stats: Stats }
  struct Hit { let category: String; let distance: Double; let groups: Int }
  private let lock = NSLock()
  private var cachedScope: String?
  private var cached: Index?
  private let categories: Set<String> = ["door","doorFrame","skirting","window","wall","ceiling","floor","lighting","electrics","heating","units","worktop","sink","oven","hob","extractor","fridge","washer","dishwasher","toilet","shower","bath","mirror","smoke","banister","overview"]
  private let revision = VNGenerateImageFeaturePrintRequest().revision
  private func err(_ text: String) -> NSError { NSError(domain: "GuruReferenceLibrary", code: 1, userInfo: [NSLocalizedDescriptionKey: text]) }
  private func path(_ scope: String) throws -> URL {
    guard let id = UUID(uuidString: scope) else { throw err("Sign in to use the private reference library.") }
    var dir = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("GuruPrivateReferences", isDirectory: true)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
    var values = URLResourceValues(); values.isExcludedFromBackup = true
    try dir.setResourceValues(values)
    return dir.appendingPathComponent(id.uuidString + ".plist")
  }
  private func read(_ scope: String) throws -> Index? {
    if cachedScope == scope { return cached }
    let url = try path(scope)
    guard FileManager.default.fileExists(atPath: url.path) else { cachedScope = scope; cached = nil; return nil }
    let index = try PropertyListDecoder().decode(Index.self, from: Data(contentsOf: url))
    guard index.revision == revision else { throw err("The visual engine changed. Reimport your reference library.") }
    cachedScope = scope; cached = index
    return index
  }
  private func save(_ index: Index, _ scope: String) throws {
    let encoder = PropertyListEncoder(); encoder.outputFormat = .binary
    try encoder.encode(index).write(to: path(scope), options: [.atomic, .completeFileProtection])
    cachedScope = scope; cached = index
  }
  private func decodeImage(_ data: Data) throws -> CGImage {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: 448
      ] as CFDictionary) else { throw err("Unable to read a reference photograph.") }
    return image
  }
  private func vector(_ image: CGImage) throws -> [Float] {
    let request = VNGenerateImageFeaturePrintRequest(); request.revision = revision
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    guard let observation = request.results?.first as? VNFeaturePrintObservation else { throw err("No image features found.") }
    let count = observation.elementCount
    let data = observation.data
    guard count > 0 && count <= 8192 else { throw err("Unsupported image feature size.") }
    var values: [Float] = []
    if data.count == count * MemoryLayout<Float>.size {
      values = data.withUnsafeBytes { bytes in (0..<count).map { bytes.loadUnaligned(fromByteOffset: $0 * MemoryLayout<Float>.size, as: Float.self) } }
    } else if data.count == count * MemoryLayout<Double>.size {
      values = data.withUnsafeBytes { bytes in (0..<count).map { Float(bytes.loadUnaligned(fromByteOffset: $0 * MemoryLayout<Double>.size, as: Double.self)) } }
    } else { throw err("Unsupported image feature type.") }
    guard values.allSatisfy({ $0.isFinite }) else { throw err("Invalid image features.") }
    let magnitude = sqrt(values.reduce(Float(0)) { $0 + $1 * $1 })
    guard magnitude.isFinite && magnitude > 0 else { throw err("Invalid feature magnitude.") }
    return values.map { $0 / magnitude }
  }
  private func features(_ data: Data, category: String, group: String) throws -> Sample {
    let image = try decodeImage(data)
    let width = CGFloat(image.width), height = CGFloat(image.height)
    let rect = CGRect(x: width * 0.20, y: height * 0.20, width: width * 0.60, height: height * 0.60).integral
    let centre = image.cropping(to: rect) ?? image
    return try Sample(category: category, group: group, full: vector(image), centre: vector(centre))
  }
  private func localData(_ uri: String, max: Int) throws -> Data {
    guard let url = URL(string: uri), url.isFileURL else { throw err("Choose a local file.") }
    let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
    guard size > 0 && size <= max else { throw err("The selected file is too large or empty.") }
    return try Data(contentsOf: url)
  }
  private func distance(_ a: [Float], _ b: [Float]) -> Double {
    guard a.count == b.count else { return 2 }
    var dot: Float = 0
    for i in a.indices { dot += a[i] * b[i] }
    return Double(min(2, max(0, 1 - dot)))
  }
  private func rank(_ target: Sample, _ samples: [Sample]) -> [Hit] {
    // Count independent source-property groups, not near-duplicate photographs.
    var grouped: [String: [String: Double]] = [:]
    for sample in samples {
      let d = 0.35 * distance(target.full, sample.full) + 0.65 * distance(target.centre, sample.centre)
      var groups = grouped[sample.category] ?? [:]
      groups[sample.group] = min(groups[sample.group] ?? 2, d)
      grouped[sample.category] = groups
    }
    return grouped.map { category, groups in
      let sorted = groups.values.sorted()
      let best = sorted[0]
      let second = sorted.count > 1 ? sorted[1] : best + 0.08
      return Hit(category: category, distance: 0.65 * best + 0.35 * second, groups: sorted.count)
    }.sorted { a,b in a.distance == b.distance ? a.category < b.category : a.distance < b.distance }
  }
  private func strong(_ hits: [Hit]) -> Bool {
    guard hits.count >= 2, let top = hits.first else { return false }
    // Fixed initial rejection criteria. These are not a calibrated probability.
    return top.groups >= 2 && top.distance <= 0.27 && hits[1].distance - top.distance >= 0.025
  }
  private func validated(_ stats: Stats) -> Bool {
    stats.validation >= 20 && stats.accepted >= 8 && Double(stats.acceptedCorrect) / Double(max(1,stats.accepted)) >= 0.85
  }
  private func info(_ stats: Stats) -> [String: Any] {
    ["references": stats.references, "categories": stats.categories, "validation": stats.validation, "correct": stats.correct, "accepted": stats.accepted, "acceptedCorrect": stats.acceptedCorrect, "learned": stats.learned, "autoEligible": validated(stats)]
  }
  func importPack(_ uri: String, _ scope: String) throws -> [String: Any] {
    lock.lock(); defer { lock.unlock() }
    _ = try path(scope)
    let pack = try JSONDecoder().decode(Pack.self, from: localData(uri,max: 20_000_000))
    guard pack.format == "in360view-guru-reference-v1", pack.entries.count >= 20, pack.entries.count <= 400 else { throw err("Invalid Guru reference library.") }
    let trainGroups = Set(pack.entries.filter { $0.split == "reference" }.map { $0.group })
    let validationGroups = Set(pack.entries.filter { $0.split == "validation" }.map { $0.group })
    guard trainGroups.isDisjoint(with: validationGroups) else { throw err("Reference and validation properties must be separate.") }
    var training: [Sample] = [], validation: [Sample] = []
    for entry in pack.entries {
      guard categories.contains(entry.category), entry.group.range(of: "^[a-zA-Z0-9_-]{1,32}$",options: .regularExpression) != nil,
        entry.group != "manual", ["reference","validation"].contains(entry.split),
        let data = Data(base64Encoded: entry.jpeg), data.count <= 512_000 else { throw err("Invalid reference sample.") }
      let sample = try autoreleasepool { try features(data, category: entry.category, group: entry.group) }
      if entry.split == "reference" { training.append(sample) } else { validation.append(sample) }
    }
    guard training.count >= 20 else { throw err("Not enough labelled reference photos.") }
    var stats = Stats(references: training.count,categories: Set(training.map { $0.category }).count,validation: validation.count,correct: 0,accepted: 0,acceptedCorrect: 0,learned: 0)
    for sample in validation {
      let hits = rank(sample,training)
      let correct = hits.first?.category == sample.category
      if correct { stats.correct += 1 }
      if strong(hits) { stats.accepted += 1; if correct { stats.acceptedCorrect += 1 } }
    }
    try save(Index(revision: revision,samples: training,stats: stats),scope)
    return info(stats)
  }
  func status(_ scope: String) throws -> [String: Any] {
    lock.lock(); defer { lock.unlock() }
    if let index = try read(scope) { return info(index.stats) }
    return info(Stats(references: 0,categories: 0,validation: 0,correct: 0,accepted: 0,acceptedCorrect: 0,learned: 0))
  }
  func classify(_ uri: String, _ scope: String) throws -> [[String: Any]] {
    lock.lock(); defer { lock.unlock() }
    guard let index = try read(scope), !index.samples.isEmpty else { return [] }
    let sample = try features(localData(uri,max: 30_000_000),category: "",group: "")
    let hits = rank(sample,index.samples)
    // Learned samples support review. Automatic eligibility remains grounded in the
    // separately validated reference pack; manual additions cannot manufacture precision.
    let originalHits = rank(sample,index.samples.filter { $0.group != "manual" })
    let allowed = validated(index.stats) && strong(originalHits) && hits.first?.category == originalHits.first?.category
    return hits.prefix(8).enumerated().map { offset, hit in
      ["category": hit.category, "distance": hit.distance, "groups": hit.groups, "eligible": offset == 0 && allowed] as [String: Any]
    }
  }
  func learn(_ uri: String, _ category: String, _ scope: String) throws -> [String: Any] {
    lock.lock(); defer { lock.unlock() }
    guard categories.contains(category) else { throw err("Choose a specific visual category.") }
    var index = try read(scope) ?? Index(revision: revision,samples: [],stats: Stats(references: 0,categories: 0,validation: 0,correct: 0,accepted: 0,acceptedCorrect: 0,learned: 0))
    let sample = try features(localData(uri,max: 30_000_000),category: category,group: "manual")
    if let same = index.samples.first(where: { $0.group == "manual" && distance($0.full,sample.full) < 0.00001 && distance($0.centre,sample.centre) < 0.00001 }) {
      if same.category == category { return info(index.stats) }
      index.samples.removeAll { $0.group == "manual" && distance($0.full,sample.full) < 0.00001 && distance($0.centre,sample.centre) < 0.00001 }
    }
    if index.samples.filter({ $0.group == "manual" }).count >= 100, let first = index.samples.firstIndex(where: { $0.group == "manual" }) { index.samples.remove(at: first) }
    index.samples.append(sample); index.stats.learned = index.samples.filter { $0.group == "manual" }.count
    index.stats.categories = Set(index.samples.map { $0.category }).count
    try save(index,scope); return info(index.stats)
  }
  func clear(_ scope: String) throws {
    lock.lock(); defer { lock.unlock() }
    let url = try path(scope)
    if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.removeItem(at: url) }
    if cachedScope == scope { cachedScope = nil; cached = nil }
  }
}
