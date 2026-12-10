import ExpoModulesCore
import Foundation
import Photos

public class ReportGalleryModule: Module {
  private let writes = DispatchQueue(label: "uk.co.in360view.report-gallery")
  private let defaults = UserDefaults.standard

  public func definition() -> ModuleDefinition {
    Name("ReportGallery")

    AsyncFunction("enable") { (promise: Promise) in
      let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
      if status == .notDetermined {
        PHPhotoLibrary.requestAuthorization(for: .readWrite) { selected in
          promise.resolve(selected == .authorized || selected == .limited)
        }
      } else {
        promise.resolve(status == .authorized || status == .limited)
      }
    }

    AsyncFunction("save") { (uri: String, album: String, filename: String, promise: Promise) in
      self.writes.async {
        do {
          try self.save(uri: uri, title: album, filename: filename)
          promise.resolve(true)
        } catch {
          promise.reject("ERR_REPORT_GALLERY_WRITE", "Photos did not save the report copy.")
        }
      }
    }
  }

  private func save(uri: String, title: String, filename: String) throws {
    let failure = NSError(domain: "ReportGallery", code: 1)
    let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    let home = URL(fileURLWithPath: NSHomeDirectory(), isDirectory: true).resolvingSymlinksInPath().path + "/"
    guard status == .authorized || status == .limited,
          title.range(of: "^In360View [A-Za-z0-9_-]{1,80}$", options: .regularExpression) != nil,
          filename.range(of: "^[a-zA-Z0-9-]{1,80}\\.jpg$", options: .regularExpression) != nil,
          let url = URL(string: uri), url.isFileURL,
          url.resolvingSymlinksInPath().path.hasPrefix(home) else { throw failure }

    let albumKey = "report-gallery.album." + title
    let album = defaults.string(forKey: albumKey).flatMap { identifier in
      PHAssetCollection.fetchAssetCollections(withLocalIdentifiers: [identifier], options: nil).firstObject
    }

    // Reuse our own album by identifier even if its title was edited in Photos.
    // Stable filenames also make retries idempotent.
    if let album = album {
      let photos = PHAsset.fetchAssets(in: album, options: nil)
      var exists = false
      photos.enumerateObjects { asset, _, stop in
        if PHAssetResource.assetResources(for: asset).contains(where: { $0.originalFilename == filename }) {
          exists = true
          stop.pointee = true
        }
      }
      if exists { return }
    }

    var createdAlbumID: String?
    var completeRequest = false
    try PHPhotoLibrary.shared().performChangesAndWait {
      let request: PHAssetCollectionChangeRequest
      if let album = album {
        guard let existing = PHAssetCollectionChangeRequest(for: album) else { return }
        request = existing
      } else {
        request = PHAssetCollectionChangeRequest.creationRequestForAssetCollection(withTitle: title)
        let placeholder: PHObjectPlaceholder? = request.placeholderForCreatedAssetCollection
        createdAlbumID = placeholder?.localIdentifier
      }
      let change = PHAssetCreationRequest.forAsset()
      let options = PHAssetResourceCreationOptions()
      options.originalFilename = filename
      change.addResource(with: .photo, fileURL: url, options: options)
      guard let placeholder = change.placeholderForCreatedAsset else { return }
      request.addAssets([placeholder] as NSArray)
      completeRequest = true
    }
    guard completeRequest else { throw failure }
    if let createdAlbumID = createdAlbumID { defaults.set(createdAlbumID, forKey: albumKey) }
  }
}
