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
          try self.save(uri: uri, albumKeyName: album, title: nil, filename: filename)
          promise.resolve(true)
        } catch {
          promise.reject("ERR_REPORT_GALLERY_WRITE", "Photos did not save the report copy.")
        }
      }
    }

    AsyncFunction("saveNamed") { (uri: String, albumKeyName: String, title: String, filename: String, promise: Promise) in
      self.writes.async {
        do {
          try self.save(uri: uri, albumKeyName: albumKeyName, title: title, filename: filename)
          promise.resolve(true)
        } catch {
          promise.reject("ERR_REPORT_GALLERY_WRITE", "Photos did not save the report copy.")
        }
      }
    }
  }

  private func save(uri: String, albumKeyName: String, title: String?, filename: String) throws {
    let failure = NSError(domain: "ReportGallery", code: 1)
    let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    let home = URL(fileURLWithPath: NSHomeDirectory(), isDirectory: true).resolvingSymlinksInPath().path + "/"
    guard status == .authorized || status == .limited,
          albumKeyName.range(of: "^In360View [A-Za-z0-9_-]{1,80}$", options: .regularExpression) != nil,
          filename.range(of: "^[a-zA-Z0-9-]{1,80}\\.jpg$", options: .regularExpression) != nil,
          let url = URL(string: uri), url.isFileURL,
          url.resolvingSymlinksInPath().path.hasPrefix(home) else { throw failure }

    if let title = title {
      guard !title.isEmpty, title.unicodeScalars.count <= 160,
            title.rangeOfCharacter(from: .controlCharacters) == nil else { throw failure }
    }
    let genericTitle = "In360View inspection"
    let albumKey = "report-gallery.album." + albumKeyName
    let managedTitleKey = albumKey + ".title"
    let album = defaults.string(forKey: albumKey).flatMap { identifier in
      PHAssetCollection.fetchAssetCollections(withLocalIdentifiers: [identifier], options: nil).firstObject
    }

    // Look up by the old, stable ID so identical addresses never merge
    // inspections. Rename only a name previously managed by this app.
    let previousManagedTitle = defaults.string(forKey: managedTitleKey) ?? albumKeyName
    let rename = title != nil && title != genericTitle && title != previousManagedTitle
      && album?.localizedTitle == previousManagedTitle
    var exists = false
    if let album = album {
      let photos = PHAsset.fetchAssets(in: album, options: nil)
      photos.enumerateObjects { asset, _, stop in
        if PHAssetResource.assetResources(for: asset).contains(where: { $0.originalFilename == filename }) {
          exists = true
          stop.pointee = true
        }
      }
      if exists && !rename { return }
    }

    var createdAlbumID: String?
    var completeRequest = false
    try PHPhotoLibrary.shared().performChangesAndWait {
      let request: PHAssetCollectionChangeRequest
      if let album = album {
        guard let existing = PHAssetCollectionChangeRequest(for: album) else { return }
        request = existing
        if rename, let title = title { request.title = title }
      } else {
        request = PHAssetCollectionChangeRequest.creationRequestForAssetCollection(withTitle: title ?? albumKeyName)
        let placeholder: PHObjectPlaceholder? = request.placeholderForCreatedAssetCollection
        createdAlbumID = placeholder?.localIdentifier
      }
      if exists {
        completeRequest = true
        return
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
    if let createdAlbumID = createdAlbumID {
      defaults.set(createdAlbumID, forKey: albumKey)
      defaults.set(title ?? albumKeyName, forKey: managedTitleKey)
    } else if rename, let title = title {
      defaults.set(title, forKey: managedTitleKey)
    }
  }
}
