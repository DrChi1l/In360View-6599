import ExpoModulesCore
import Foundation
import QuickLook
import UIKit

private final class ReportPreviewSession: NSObject, QLPreviewControllerDataSource, QLPreviewControllerDelegate {
  let file: URL
  let onDismiss: () -> Void

  init(file: URL, onDismiss: @escaping () -> Void) {
    self.file = file
    self.onDismiss = onDismiss
  }

  func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }

  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
    return file as NSURL
  }

  func previewControllerDidDismiss(_ controller: QLPreviewController) { onDismiss() }
}

public class ReportPreviewModule: Module {
  private var active: ReportPreviewSession?

  public func definition() -> ModuleDefinition {
    Name("In360ReportPreview")
    AsyncFunction("openLocalPdf") { (uri: String, promise: Promise) in
      guard self.active == nil,
            let url = URL(string: uri), url.isFileURL,
            let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else {
        promise.reject("ERR_REPORT_PREVIEW", "The PDF preview is already open or the file is unavailable.")
        return
      }
      let file = url.resolvingSymlinksInPath()
      let prefix = cache.resolvingSymlinksInPath().path + "/"
      guard file.path.hasPrefix(prefix), file.pathExtension.lowercased() == "pdf",
            file.lastPathComponent.hasPrefix("In360View-preview-"),
            self.isPdf(file), QLPreviewController.canPreview(file as NSURL) else {
        promise.reject("ERR_REPORT_PREVIEW_FILE", "The downloaded file is not a readable PDF.")
        return
      }
      guard let presenter = self.appContext?.utilities?.currentViewController(),
            presenter.viewIfLoaded?.window != nil, !presenter.isBeingDismissed,
            presenter.presentedViewController == nil else {
        promise.reject("ERR_REPORT_PREVIEW_WINDOW", "The PDF could not open on this screen. You can still use Download / share PDF.")
        return
      }
      let session = ReportPreviewSession(file: file) { [weak self] in
        self?.active = nil
        promise.resolve(true)
      }
      self.active = session
      let preview = QLPreviewController()
      preview.dataSource = session
      preview.delegate = session
      preview.modalPresentationStyle = .fullScreen
      presenter.present(preview, animated: true)
    }.runOnQueue(.main)
  }

  private func isPdf(_ file: URL) -> Bool {
    guard let handle = try? FileHandle(forReadingFrom: file) else { return false }
    defer { try? handle.close() }
    return (try? handle.read(upToCount: 5)) == Data("%PDF-".utf8)
  }
}
