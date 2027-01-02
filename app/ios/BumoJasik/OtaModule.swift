import Foundation

/// 자체 호스팅 OTA 번들 로더 iOS JS 브리지 모듈(외부 3P 의존성 0, 무음 백그라운드 전용).
/// [C-2] 공개키·허용 호스트·빌드 채널은 네이티브(OtaBundleManager/Info.plist)에 핀닝되며 JS 인자로 받지 않는다.
@objc(GahwaOtaModule)
final class OtaModule: NSObject {
  private let queue = DispatchQueue(label: "com.bumojasik.app.ota", qos: .utility)

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }

  @objc(getBootStatus:rejecter:)
  func getBootStatus(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    queue.async {
      let status = OtaBundleManager.shared.getBootStatus()
      resolve(self.statusDictionary(status))
    }
  }

  @objc(confirmOtaBoot:rejecter:)
  func confirmOtaBoot(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    queue.async {
      let status = OtaBundleManager.shared.confirmBoot()
      resolve(self.statusDictionary(status))
    }
  }

  @objc(stageSignedBundle:resolver:rejecter:)
  func stageSignedBundle(
    _ params: NSDictionary,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    queue.async {
      let req = OtaStageRequest(
        releaseId: (params["releaseId"] as? String) ?? "",
        manifestSeq: (params["manifestSeq"] as? NSNumber)?.int64Value ?? 0,
        publishedAt: (params["publishedAt"] as? String) ?? "",
        channel: (params["channel"] as? String) ?? "",
        runtimeVersion: (params["runtimeVersion"] as? String) ?? "",
        minRuntimeVersion: (params["minRuntimeVersion"] as? String) ?? "",
        bundleUrl: (params["bundleUrl"] as? String) ?? "",
        bundlePath: (params["bundlePath"] as? String) ?? "",
        sha256: (params["sha256"] as? String) ?? "",
        bundleSize: (params["bundleSize"] as? NSNumber)?.int64Value ?? 0,
        signatureBase64: (params["signature"] as? String) ?? ""
      )
      OtaBundleManager.shared.stageSignedBundle(req) { result in
        switch result {
        case .success(let releaseId):
          resolve([
            "staged": true,
            "releaseId": releaseId,
          ])
        case .failure(let error):
          reject("ota_stage_failed", error.localizedDescription, error)
        }
      }
    }
  }

  @objc(applySignedRollback:resolver:rejecter:)
  func applySignedRollback(
    _ params: NSDictionary,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    queue.async {
      let req = OtaRollbackRequest(
        releaseId: (params["releaseId"] as? String) ?? "",
        manifestSeq: (params["manifestSeq"] as? NSNumber)?.int64Value ?? 0,
        publishedAt: (params["publishedAt"] as? String) ?? "",
        channel: (params["channel"] as? String) ?? "",
        runtimeVersion: (params["runtimeVersion"] as? String) ?? "",
        minRuntimeVersion: (params["minRuntimeVersion"] as? String) ?? "",
        signatureBase64: (params["signature"] as? String) ?? ""
      )
      do {
        let applied = try OtaBundleManager.shared.applySignedRollback(req)
        resolve(["applied": applied])
      } catch {
        reject("ota_rollback_failed", error.localizedDescription, error)
      }
    }
  }

  private func statusDictionary(_ status: OtaBootStatus) -> [String: Any] {
    [
      "activeReleaseId": status.activeReleaseId ?? NSNull(),
      "activeState": status.activeState,
      "runtimeVersion": status.runtimeVersion,
      "channel": status.channel ?? NSNull(),
      "allowedHost": status.allowedHost,
      "otaConfigured": status.otaConfigured,
      "highestManifestSeq": NSNumber(value: status.highestManifestSeq),
      "quarantinedReleaseIds": status.quarantinedReleaseIds,
      "rolledBack": status.rolledBack,
    ]
  }
}
