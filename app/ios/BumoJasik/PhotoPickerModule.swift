import Foundation
import PhotosUI
import UIKit

/// B안 Phase B3-2: iOS PHPickerViewController 경량 브릿지($0, 사진첩 전체 권한 0).
/// - 1장 선택 → 긴 변 최대 1080px 축소 + UIGraphicsImageRenderer 재렌더(EXIF/GPS/기기 메타데이터 0바이트 완전 스트립).
/// - JPEG 80% 목표 <= 300KB, 하드캡 <= 512KB → NSTemporaryDirectory()/family-media-cache/ 저장.
@objc(PhotoPickerModule)
final class PhotoPickerModule: NSObject, PHPickerViewControllerDelegate {
  private static let maxLongEdge: CGFloat = 1080
  private static let fallbackLongEdge: CGFloat = 800
  private static let targetMaxBytes = 307_200 // 300KB
  private static let hardMaxBytes = 524_288 // 512KB
  private static let mimeType = "image/jpeg"

  private var pendingResolve: RCTPromiseResolveBlock?
  private var pendingReject: RCTPromiseRejectBlock?

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return true
  }

  @objc(pickPhoto:rejecter:)
  func pickPhoto(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      if self.pendingResolve != nil {
        reject("picker_busy", "Photo picker already open", nil)
        return
      }
      guard let presenter = self.topViewController() else {
        reject("no_view_controller", "No active view controller", nil)
        return
      }
      var config = PHPickerConfiguration()
      config.selectionLimit = 1
      config.filter = .images

      let picker = PHPickerViewController(configuration: config)
      picker.delegate = self
      self.pendingResolve = resolve
      self.pendingReject = reject
      presenter.present(picker, animated: true, completion: nil)
    }
  }

  @objc(deleteLocalFile:resolver:rejecter:)
  func deleteLocalFile(
    _ uri: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.global(qos: .utility).async {
      guard FamilyMediaCache.resolveScopedFile(uri: uri) != nil else {
        reject("invalid_path", "Refused to delete path outside family-media-cache", nil)
        return
      }
      do {
        let deleted = try FamilyMediaCache.deleteScopedFile(uri: uri)
        resolve(deleted)
      } catch {
        reject("delete_failed", error.localizedDescription, error)
      }
    }
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true, completion: nil)
    guard let resolve = pendingResolve, let reject = pendingReject else { return }
    pendingResolve = nil
    pendingReject = nil

    guard let provider = results.first?.itemProvider, provider.canLoadObject(ofClass: UIImage.self) else {
      resolve(nil)
      return
    }
    provider.loadObject(ofClass: UIImage.self) { object, error in
      if let error = error {
        reject("photo_load_failed", error.localizedDescription, error)
        return
      }
      guard let image = object as? UIImage else {
        reject("photo_load_failed", "Selected item is not a UIImage", nil)
        return
      }
      DispatchQueue.global(qos: .userInitiated).async {
        guard let encoded = self.encodeStrippedJpeg(image: image) else {
          reject("image_too_large", "Image exceeds 512KB limit after compression", nil)
          return
        }
        do {
          let dir = try FamilyMediaCache.cacheDirectory()
          let outUrl = dir.appendingPathComponent("photo_\(UUID().uuidString).jpg")
          try encoded.data.write(to: outUrl, options: .atomic)
          resolve([
            "uri": outUrl.absoluteString,
            "width": encoded.width,
            "height": encoded.height,
            "sizeBytes": encoded.data.count,
            "mimeType": PhotoPickerModule.mimeType,
          ])
        } catch {
          reject("photo_save_failed", error.localizedDescription, error)
        }
      }
    }
  }

  private func encodeStrippedJpeg(image: UIImage) -> (data: Data, width: Int, height: Int)? {
    let qualities: [CGFloat] = [0.80, 0.72, 0.64, 0.56, 0.48]
    let edges: [CGFloat] = [PhotoPickerModule.maxLongEdge, PhotoPickerModule.fallbackLongEdge]

    for maxEdge in edges {
      let rendered = renderStripped(image: image, maxLongEdge: maxEdge)
      var underHardCap: Data?
      for q in qualities {
        guard let data = rendered.jpegData(compressionQuality: q) else { continue }
        if data.count <= PhotoPickerModule.targetMaxBytes {
          return (data, Int(rendered.size.width.rounded()), Int(rendered.size.height.rounded()))
        }
        if data.count <= PhotoPickerModule.hardMaxBytes && underHardCap == nil {
          underHardCap = data
        }
      }
      if let best = underHardCap {
        return (best, Int(rendered.size.width.rounded()), Int(rendered.size.height.rounded()))
      }
    }
    return nil
  }

  /// UIGraphicsImageRenderer 로 새 비트맵을 그려 방향을 정규화하고 EXIF/GPS 메타데이터를 0바이트로 스트립한다.
  private func renderStripped(image: UIImage, maxLongEdge: CGFloat) -> UIImage {
    let srcW = image.size.width * image.scale
    let srcH = image.size.height * image.scale
    let longEdge = max(srcW, srcH)
    let ratio = longEdge > maxLongEdge ? (maxLongEdge / longEdge) : 1.0
    let dstSize = CGSize(
      width: max(1, (srcW * ratio).rounded()),
      height: max(1, (srcH * ratio).rounded())
    )
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1.0
    format.opaque = true
    let renderer = UIGraphicsImageRenderer(size: dstSize, format: format)
    return renderer.image { _ in
      image.draw(in: CGRect(origin: .zero, size: dstSize))
    }
  }

  private func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let root = scenes.flatMap { $0.windows }.first(where: { $0.isKeyWindow })?.rootViewController
    var top = root
    while let presented = top?.presentedViewController {
      top = presented
    }
    return top
  }
}
