import CryptoKit
import Foundation

/// HTTPS 리다이렉트 차단 · HTTP 200 엄격 검증 · 25MB 용량 상한을 강제하는 OTA 번들 다운로드 델리게이트.
private final class OtaBundleDownloadDelegate: NSObject, URLSessionDownloadDelegate, URLSessionTaskDelegate {
  private let maxBytes: Int64
  private let stagingDir: URL
  private let lock = NSLock()
  private var finished = false
  private let completion: (Result<URL, Error>) -> Void

  init(maxBytes: Int64, stagingDir: URL, completion: @escaping (Result<URL, Error>) -> Void) {
    self.maxBytes = maxBytes
    self.stagingDir = stagingDir
    self.completion = completion
    super.init()
  }

  private func settle(_ result: Result<URL, Error>) {
    lock.lock()
    defer { lock.unlock() }
    guard !finished else { return }
    finished = true
    completion(result)
  }

  func urlSession(
    _ session: URLSession,
    task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    // 서명된 단일 OTA URL 외 모든 HTTP 리다이렉트 추적 차단
    completionHandler(nil)
  }

  func urlSession(
    _ session: URLSession,
    downloadTask: URLSessionDownloadTask,
    didWriteData bytesWritten: Int64,
    totalBytesWritten: Int64,
    totalBytesExpectedToWrite: Int64
  ) {
    if totalBytesWritten > maxBytes ||
      (totalBytesExpectedToWrite != NSURLSessionTransferSizeUnknown && totalBytesExpectedToWrite > maxBytes)
    {
      downloadTask.cancel()
      settle(.failure(OtaError.bundleTooLarge))
    }
  }

  func urlSession(
    _ session: URLSession,
    downloadTask: URLSessionDownloadTask,
    didFinishDownloadingTo location: URL
  ) {
    // [M-1] HTTPURLResponse 캐스팅 실패(비-HTTP 응답) 시에도 Fail-Closed 거부
    guard let http = downloadTask.response as? HTTPURLResponse, http.statusCode == 200 else {
      let code = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? -1
      settle(.failure(OtaError.httpError(code)))
      return
    }
    do {
      try FileManager.default.createDirectory(at: stagingDir, withIntermediateDirectories: true)
      let tempCopy = stagingDir.appendingPathComponent("gahwa_ota_\(UUID().uuidString).bundle.tmp")
      try FileManager.default.moveItem(at: location, to: tempCopy)
      settle(.success(tempCopy))
    } catch {
      settle(.failure(error))
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    if let error = error {
      settle(.failure(error))
    } else {
      settle(.failure(OtaError.emptyDownload))
    }
  }
}

enum OtaError: LocalizedError {
  case otaNotConfigured
  case channelMismatch
  case invalidReleaseId
  case invalidManifestSeq
  case invalidPublishedAt
  case invalidSha256
  case invalidBundleSize
  case runtimeVersionMismatch
  case invalidBundleUrl
  case releaseQuarantined
  case releaseAlreadyActive
  case stagingInProgress
  case stateChangedDuringDownload
  case downgradeReplayBlocked
  case invalidSignature
  case bundleTooLarge
  case httpError(Int)
  case emptyDownload
  case sha256Mismatch
  case sizeMismatch
  case statePersistFailed

  var errorDescription: String? {
    switch self {
    case .otaNotConfigured: return "OTA trust anchors are not configured"
    case .channelMismatch: return "Channel does not match native build channel"
    case .invalidReleaseId: return "Invalid releaseId"
    case .invalidManifestSeq: return "Invalid manifestSeq"
    case .invalidPublishedAt: return "Invalid publishedAt"
    case .invalidSha256: return "Invalid sha256"
    case .invalidBundleSize: return "Invalid bundleSize"
    case .runtimeVersionMismatch: return "Runtime version mismatch"
    case .invalidBundleUrl: return "Invalid or unpinned bundle URL"
    case .releaseQuarantined: return "Release is quarantined"
    case .releaseAlreadyActive: return "Release is already active"
    case .stagingInProgress: return "OTA staging already in progress"
    case .stateChangedDuringDownload: return "OTA state changed during download"
    case .downgradeReplayBlocked: return "Manifest sequence downgrade blocked"
    case .invalidSignature: return "Invalid ECDSA P-256 manifest signature"
    case .bundleTooLarge: return "Bundle exceeds maximum allowed size"
    case .httpError(let code): return "Unexpected HTTP status: \(code)"
    case .emptyDownload: return "Empty OTA bundle download"
    case .sha256Mismatch: return "SHA-256 digest mismatch"
    case .sizeMismatch: return "Downloaded bundle size mismatch"
    case .statePersistFailed: return "Failed to persist OTA state"
    }
  }
}

struct OtaState: Codable {
  var binaryFingerprint: String
  var runtimeVersion: String
  var activeReleaseId: String?
  var activeState: String // "embedded" | "pending" | "confirmed"
  var pendingBootCount: Int
  var lastConfirmedReleaseId: String?
  var highestManifestSeq: Int64
  var quarantinedReleaseIds: [String]
}

struct OtaStageRequest {
  let releaseId: String
  let manifestSeq: Int64
  let publishedAt: String
  let channel: String
  let runtimeVersion: String
  let minRuntimeVersion: String
  let bundleUrl: String
  let bundlePath: String
  let sha256: String
  let bundleSize: Int64
  let signatureBase64: String
}

struct OtaRollbackRequest {
  let releaseId: String
  let manifestSeq: Int64
  let publishedAt: String
  let channel: String
  let runtimeVersion: String
  let minRuntimeVersion: String
  let signatureBase64: String
}

struct OtaBootStatus {
  let activeReleaseId: String?
  let activeState: String
  let runtimeVersion: String
  let channel: String?
  let allowedHost: String
  let otaConfigured: Bool
  let highestManifestSeq: Int64
  let quarantinedReleaseIds: [String]
  let rolledBack: Bool
}

/// Bare RN 0.88.1 iOS 자체 호스팅 경량 네이티브 서명 OTA 번들 로더 (CryptoKit 사용, 외부 Pod 0).
/// Round 2 적대적 리뷰 C-1..L-2 전량 반영.
final class OtaBundleManager {
  static let shared = OtaBundleManager()

  private static let otaDirName = "gahwa-ota"
  private static let releasesDirName = "releases"
  private static let stagingDirName = "staging"
  private static let stateFileName = "state.json"
  private static let bundleFileName = "main.jsbundle"
  private static let canonicalPrefix = "gahwa-ota-v1"
  private static let maxPendingBoots = 1
  private static let maxQuarantineEntries = 20
  private static let maxBundleBytes: Int64 = 25 * 1024 * 1024
  private static let allowedChannels: Set<String> = ["staging", "production"]

  // [C-2 / P1.5b] 네이티브 바이너리 컴파일 타임/Info.plist 고정 트러스트 앵커 (JS 브리지 인자 절대 불신; 미설정 시 Fail-Closed)
  // - production: 오직 ota.gahwamansasung.kr 고정 (.workers.dev 혼입 시 즉시 Fail-Closed 거부)
  // - staging: Info.plist(GahwaOtaChannel=="staging", GahwaOtaAllowedHost) 또는 컴파일 타임 상수로 핀닝된 workers.dev만 허용
  static let productionAllowedHost: String = "ota.gahwamansasung.kr"
  private static let stagingAllowedHostPattern =
    "^(?:gahwa-ota-worker(?:-[a-z0-9-]+)?\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.workers\\.dev|(?:ota-staging|staging-ota)\\.gahwamansasung\\.kr)$"
  static let pinnedPublicKeyPem: String = ""
  static let pinnedStagingAllowedHost: String = "gahwa-ota-worker.piousangel.workers.dev"
  static let pinnedStagingPublicKeyPem: String = """
-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEhaje/PcNPkacgzc/Tb8KBYewgzme
RnnzC1+CVlEoWDeIRbV8iukQvt4m0AAp92V78K7qtQdvXVgBdXp3mg/ZuQ==
-----END PUBLIC KEY-----
"""

  private let lock = NSLock()
  private var bootResolved = false
  private var cachedBootBundleURL: URL?
  private var bootedReleaseId: String?
  private var lastBootRolledBack = false
  private var isStaging = false
  private var stateGeneration: Int64 = 0

  private init() {}

  func pinnedChannel() -> String? {
    let otaChannel = (Bundle.main.object(forInfoDictionaryKey: "GahwaOtaChannel") as? String)?
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .lowercased() ?? ""
    let appEnv = (Bundle.main.object(forInfoDictionaryKey: "GahwaAppEnv") as? String)?
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .lowercased() ?? ""
    if !otaChannel.isEmpty && !appEnv.isEmpty && otaChannel != appEnv {
      return nil
    }
    let resolved = !otaChannel.isEmpty ? otaChannel : appEnv
    return Self.allowedChannels.contains(resolved) ? resolved : nil
  }

  /// [P1.5b] 채널별 호스트 핀닝 Fail-Closed 검증.
  func resolvePinnedAllowedHost(channel: String?, rawConfiguredHost: String?) -> String? {
    guard let normalizedChannel = channel?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
          Self.allowedChannels.contains(normalizedChannel)
    else {
      return nil
    }
    let candidate = rawConfiguredHost?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() ?? ""
    guard !candidate.isEmpty else { return nil }
    if candidate.contains("://") ||
      candidate.contains("/") ||
      candidate.contains(":") ||
      candidate.contains("@") ||
      candidate.contains("*") ||
      candidate.rangeOfCharacter(from: .whitespacesAndNewlines) != nil
    {
      return nil
    }
    if normalizedChannel == "production" {
      if candidate == Self.productionAllowedHost && !candidate.hasSuffix(".workers.dev") {
        return Self.productionAllowedHost
      }
      return nil
    }
    if normalizedChannel == "staging" {
      return candidate.range(of: Self.stagingAllowedHostPattern, options: .regularExpression) != nil
        ? candidate
        : nil
    }
    return nil
  }

  func pinnedAllowedHost() -> String {
    guard let channel = pinnedChannel() else { return "" }
    let plistHost = Bundle.main.object(forInfoDictionaryKey: "GahwaOtaAllowedHost") as? String
    if channel == "production" {
      let configured = plistHost ?? Self.productionAllowedHost
      return resolvePinnedAllowedHost(channel: channel, rawConfiguredHost: configured) ?? ""
    }
    let compileSlot = Self.pinnedStagingAllowedHost.trimmingCharacters(in: .whitespacesAndNewlines)
    let plistStagingHost = (Bundle.main.object(forInfoDictionaryKey: "GahwaOtaStagingAllowedHost") as? String)?
      .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    let configured = !compileSlot.isEmpty ? compileSlot : (!plistStagingHost.isEmpty ? plistStagingHost : (plistHost ?? ""))
    return resolvePinnedAllowedHost(channel: channel, rawConfiguredHost: configured) ?? ""
  }

  func pinnedPublicKeyPemValue() -> String {
    guard let channel = pinnedChannel() else { return "" }
    let raw: String
    if channel == "staging" {
      let compileSlot = Self.pinnedStagingPublicKeyPem.trimmingCharacters(in: .whitespacesAndNewlines)
      let plistStagingSlot = (Bundle.main.object(forInfoDictionaryKey: "GahwaOtaStagingPublicKeyPem") as? String)?
        .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      let plistSlot = (Bundle.main.object(forInfoDictionaryKey: "GahwaOtaPublicKeyPem") as? String)?
        .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      raw = !compileSlot.isEmpty ? compileSlot : (!plistStagingSlot.isEmpty ? plistStagingSlot : plistSlot)
    } else {
      let compileSlot = Self.pinnedPublicKeyPem.trimmingCharacters(in: .whitespacesAndNewlines)
      let plistSlot = (Bundle.main.object(forInfoDictionaryKey: "GahwaOtaPublicKeyPem") as? String)?
        .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      raw = !compileSlot.isEmpty ? compileSlot : plistSlot
    }
    let normalized = raw.replacingOccurrences(of: "\\n", with: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    if normalized.contains("PRIVATE KEY") {
      return ""
    }
    return normalized
  }

  func isOtaConfigured() -> Bool {
    let pubKey = pinnedPublicKeyPemValue()
    let host = pinnedAllowedHost()
    return pubKey.contains("BEGIN PUBLIC KEY") &&
      !pubKey.contains("PRIVATE KEY") &&
      !host.isEmpty &&
      pinnedChannel() != nil
  }

  // [H-2] 2자리 SemVer ('1.0') 및 '-staging' 접미사 일관 정규화
  func normalizeRuntimeVersion(_ raw: String) -> String {
    let core = raw.split(separator: "-", maxSplits: 1).first
      .map(String.init)?
      .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    guard !core.isEmpty else { return "1.0.0" }
    let parts = core.split(separator: ".").map(String.init)
    let allNumeric: ([String]) -> Bool = { arr in
      arr.allSatisfy { !$0.isEmpty && $0.allSatisfy { $0.isNumber } }
    }
    if parts.count == 1 && allNumeric(parts) {
      return "\(parts[0]).0.0"
    }
    if parts.count == 2 && allNumeric(parts) {
      return "\(parts[0]).\(parts[1]).0"
    }
    if parts.count >= 3 && allNumeric(Array(parts.prefix(3))) {
      return "\(parts[0]).\(parts[1]).\(parts[2])"
    }
    return core
  }

  func currentRuntimeVersion() -> String {
    let raw = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "1.0.0"
    return normalizeRuntimeVersion(raw)
  }

  func currentBinaryFingerprint() -> String {
    let shortVer = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "1.0.0"
    let buildVer = (Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String) ?? "1"
    return "\(shortVer):\(buildVer)"
  }

  func buildCanonicalPayload(
    releaseId: String,
    manifestSeq: Int64,
    publishedAt: String,
    platform: String,
    channel: String,
    runtimeVersion: String,
    minRuntimeVersion: String,
    rollbackToEmbedded: Bool,
    sha256: String,
    bundleSize: Int64,
    bundlePath: String
  ) -> String {
    [
      Self.canonicalPrefix,
      "releaseId=\(releaseId)",
      "manifestSeq=\(manifestSeq)",
      "publishedAt=\(publishedAt)",
      "platform=\(platform)",
      "channel=\(channel)",
      "runtimeVersion=\(normalizeRuntimeVersion(runtimeVersion))",
      "minRuntimeVersion=\(normalizeRuntimeVersion(minRuntimeVersion))",
      "rollbackToEmbedded=\(rollbackToEmbedded ? "true" : "false")",
      "sha256=\(sha256)",
      "bundleSize=\(bundleSize)",
      "bundlePath=\(bundlePath)",
    ].joined(separator: "\n")
  }

  /// SceneDelegate.bundleURL() 에서 호출한다.
  /// [H-3] 프로세스 수명주기당 정확히 1회만 부팅 판정(pendingBootCount 증가)을 수행하고 메모이즈한다.
  func resolveBundleURL() -> URL? {
    #if DEBUG
    return nil
    #else
    lock.lock()
    defer { lock.unlock() }

    if bootResolved {
      return cachedBootBundleURL
    }

    let resolved = resolveBootLocked()
    cachedBootBundleURL = resolved
    bootResolved = true
    return resolved
    #endif
  }

  private func resolveBootLocked() -> URL? {
    lastBootRolledBack = false
    bootedReleaseId = nil
    let fingerprint = currentBinaryFingerprint()
    let runtimeVersion = currentRuntimeVersion()
    guard let state = loadStateLocked() else {
      return nil
    }

    // [M-3] App Store 네이티브 업그레이드 또는 runtimeVersion 불일치 시 구 OTA 자동 무효화
    if state.binaryFingerprint != fingerprint || normalizeRuntimeVersion(state.runtimeVersion) != runtimeVersion {
      clearAllReleasesLocked()
      _ = saveStateLocked(emptyState(fingerprint: fingerprint, runtimeVersion: runtimeVersion))
      return nil
    }

    guard state.activeState != "embedded", let activeId = state.activeReleaseId else {
      return nil
    }

    if !isValidReleaseId(activeId) || state.quarantinedReleaseIds.contains(activeId) {
      return rollbackToFallbackLocked(state: state, badReleaseId: activeId)
    }

    guard let bundleUrl = safeReleaseBundleURL(releaseId: activeId), fileExistsAndNonEmpty(bundleUrl) else {
      return rollbackToFallbackLocked(state: state, badReleaseId: activeId)
    }

    if state.activeState == "pending" {
      if state.pendingBootCount >= Self.maxPendingBoots {
        return rollbackToFallbackLocked(state: state, badReleaseId: activeId)
      }
      var next = state
      next.pendingBootCount += 1
      // [H-3] pendingBootCount 영속 저장 실패 시 pending 번들 로드 금지(내장 번들로 Fail-Closed)
      guard saveStateLocked(next) else {
        return nil
      }
      bootedReleaseId = activeId
      return bundleUrl
    }

    bootedReleaseId = activeId
    return bundleUrl
  }

  func getBootStatus() -> OtaBootStatus {
    lock.lock()
    defer { lock.unlock() }
    let state = loadStateLocked() ?? emptyState(fingerprint: currentBinaryFingerprint(), runtimeVersion: currentRuntimeVersion())
    return OtaBootStatus(
      activeReleaseId: state.activeReleaseId,
      activeState: state.activeState,
      runtimeVersion: currentRuntimeVersion(),
      channel: pinnedChannel(),
      allowedHost: pinnedAllowedHost(),
      otaConfigured: isOtaConfigured(),
      highestManifestSeq: state.highestManifestSeq,
      quarantinedReleaseIds: state.quarantinedReleaseIds,
      rolledBack: lastBootRolledBack
    )
  }

  /// [C-1] 현재 프로세스가 실제로 해당 pending 번들로 부팅한 경우(pendingBootCount >= 1 && bootedReleaseId == activeReleaseId)에만 승격.
  func confirmBoot() -> OtaBootStatus {
    lock.lock()
    defer { lock.unlock() }
    let fingerprint = currentBinaryFingerprint()
    let runtimeVersion = currentRuntimeVersion()
    var state = loadStateLocked() ?? emptyState(fingerprint: fingerprint, runtimeVersion: runtimeVersion)
    if state.activeState == "pending",
       let activeId = state.activeReleaseId,
       state.pendingBootCount >= 1,
       activeId == bootedReleaseId
    {
      var promoted = state
      promoted.activeState = "confirmed"
      promoted.lastConfirmedReleaseId = activeId
      promoted.pendingBootCount = 0
      if saveStateLocked(promoted) {
        state = promoted
        pruneOldReleasesLocked(keep: Set([activeId]))
      }
    }
    return OtaBootStatus(
      activeReleaseId: state.activeReleaseId,
      activeState: state.activeState,
      runtimeVersion: runtimeVersion,
      channel: pinnedChannel(),
      allowedHost: pinnedAllowedHost(),
      otaConfigured: isOtaConfigured(),
      highestManifestSeq: state.highestManifestSeq,
      quarantinedReleaseIds: state.quarantinedReleaseIds,
      rolledBack: lastBootRolledBack
    )
  }

  func stageSignedBundle(_ req: OtaStageRequest, completion: @escaping (Result<String, Error>) -> Void) {
    guard isOtaConfigured(), let expectedChannel = pinnedChannel() else {
      completion(.failure(OtaError.otaNotConfigured))
      return
    }
    guard req.channel == expectedChannel else {
      completion(.failure(OtaError.channelMismatch))
      return
    }
    guard isValidReleaseId(req.releaseId) else {
      completion(.failure(OtaError.invalidReleaseId))
      return
    }
    guard req.manifestSeq > 0 else {
      completion(.failure(OtaError.invalidManifestSeq))
      return
    }
    guard !req.publishedAt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
      completion(.failure(OtaError.invalidPublishedAt))
      return
    }
    let normalizedSha = req.sha256.lowercased()
    guard isValidSha256(normalizedSha) else {
      completion(.failure(OtaError.invalidSha256))
      return
    }
    guard req.bundleSize > 0 && req.bundleSize <= Self.maxBundleBytes else {
      completion(.failure(OtaError.invalidBundleSize))
      return
    }

    let nativeRv = currentRuntimeVersion()
    guard isRuntimeVersionCompatible(current: nativeRv, minRequired: req.minRuntimeVersion, target: req.runtimeVersion) else {
      completion(.failure(OtaError.runtimeVersionMismatch))
      return
    }

    let expectedBundlePath = "/bundles/ios/\(expectedChannel)/\(req.releaseId)/\(Self.bundleFileName)"
    guard req.bundlePath == expectedBundlePath,
          let parsedUrl = validatePinnedBundleUrl(req.bundleUrl, expectedPath: expectedBundlePath)
    else {
      completion(.failure(OtaError.invalidBundleUrl))
      return
    }

    // [M-2] 단일 스테이징 직렬화
    lock.lock()
    if isStaging {
      lock.unlock()
      completion(.failure(OtaError.stagingInProgress))
      return
    }
    let existingState = loadStateLocked()
    if let state = existingState {
      if state.quarantinedReleaseIds.contains(req.releaseId) {
        lock.unlock()
        completion(.failure(OtaError.releaseQuarantined))
        return
      }
      if state.activeReleaseId == req.releaseId {
        lock.unlock()
        completion(.failure(OtaError.releaseAlreadyActive))
        return
      }
      if req.manifestSeq <= state.highestManifestSeq {
        lock.unlock()
        completion(.failure(OtaError.downgradeReplayBlocked))
        return
      }
    }
    isStaging = true
    let startGeneration = stateGeneration
    lock.unlock()

    let finish: (Result<String, Error>) -> Void = { [weak self] result in
      self?.lock.lock()
      self?.isStaging = false
      self?.lock.unlock()
      completion(result)
    }

    let canonical = buildCanonicalPayload(
      releaseId: req.releaseId,
      manifestSeq: req.manifestSeq,
      publishedAt: req.publishedAt,
      platform: "ios",
      channel: expectedChannel,
      runtimeVersion: req.runtimeVersion,
      minRuntimeVersion: req.minRuntimeVersion,
      rollbackToEmbedded: false,
      sha256: normalizedSha,
      bundleSize: req.bundleSize,
      bundlePath: expectedBundlePath
    )
    guard verifyEcdsaP256Signature(payload: canonical, signatureBase64: req.signatureBase64, publicKeyPem: pinnedPublicKeyPemValue()) else {
      finish(.failure(OtaError.invalidSignature))
      return
    }

    var urlRequest = URLRequest(url: parsedUrl, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
    urlRequest.httpMethod = "GET"
    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 15
    config.timeoutIntervalForResource = 30

    let stagingDir = otaRootURL().appendingPathComponent(Self.stagingDirName, isDirectory: true)
    let delegate = OtaBundleDownloadDelegate(maxBytes: Self.maxBundleBytes, stagingDir: stagingDir) { [weak self] result in
      guard let self = self else { return }
      switch result {
      case .failure(let err):
        finish(.failure(err))
      case .success(let tempFile):
        defer { try? FileManager.default.removeItem(at: tempFile) }
        do {
          let attrs = try FileManager.default.attributesOfItem(atPath: tempFile.path)
          let size = (attrs[.size] as? NSNumber)?.int64Value ?? 0
          guard size == req.bundleSize else {
            finish(.failure(OtaError.sizeMismatch))
            return
          }
          let actualSha = try self.computeStreamingSha256Hex(fileUrl: tempFile)
          guard self.constantTimeEquals(actualSha, normalizedSha) else {
            finish(.failure(OtaError.sha256Mismatch))
            return
          }

          self.lock.lock()
          defer { self.lock.unlock() }

          // [M-2] 다운로드 완료 후 락 내부 TOCTOU 상태 재검증
          guard self.stateGeneration == startGeneration else {
            self.isStaging = false
            completion(.failure(OtaError.stateChangedDuringDownload))
            return
          }
          let fingerprint = self.currentBinaryFingerprint()
          var next = self.loadStateLocked() ?? self.emptyState(fingerprint: fingerprint, runtimeVersion: nativeRv)
          guard !next.quarantinedReleaseIds.contains(req.releaseId) else {
            self.isStaging = false
            completion(.failure(OtaError.releaseQuarantined))
            return
          }
          guard next.activeReleaseId != req.releaseId else {
            self.isStaging = false
            completion(.failure(OtaError.releaseAlreadyActive))
            return
          }
          guard req.manifestSeq > next.highestManifestSeq else {
            self.isStaging = false
            completion(.failure(OtaError.downgradeReplayBlocked))
            return
          }
          guard let targetUrl = self.safeReleaseBundleURL(releaseId: req.releaseId) else {
            self.isStaging = false
            completion(.failure(OtaError.invalidReleaseId))
            return
          }

          try FileManager.default.createDirectory(at: targetUrl.deletingLastPathComponent(), withIntermediateDirectories: true)
          // [M-2] 선행 삭제 없이 replaceItemAt 기반 아토믹 교체
          if FileManager.default.fileExists(atPath: targetUrl.path) {
            _ = try FileManager.default.replaceItemAt(targetUrl, withItemAt: tempFile)
          } else {
            try FileManager.default.moveItem(at: tempFile, to: targetUrl)
          }

          if next.activeState == "confirmed", let confirmedId = next.activeReleaseId {
            next.lastConfirmedReleaseId = confirmedId
          }
          next.binaryFingerprint = fingerprint
          next.runtimeVersion = nativeRv
          next.activeReleaseId = req.releaseId
          next.activeState = "pending"
          next.pendingBootCount = 0
          next.highestManifestSeq = req.manifestSeq
          guard self.saveStateLocked(next) else {
            self.isStaging = false
            completion(.failure(OtaError.statePersistFailed))
            return
          }
          self.stateGeneration += 1

          var keep = Set<String>([req.releaseId])
          if let lastConfirmed = next.lastConfirmedReleaseId {
            keep.insert(lastConfirmed)
          }
          if let booted = self.bootedReleaseId {
            keep.insert(booted)
          }
          self.pruneOldReleasesLocked(keep: keep)
          self.isStaging = false
          completion(.success(req.releaseId))
        } catch {
          finish(.failure(error))
        }
      }
    }

    let session = URLSession(configuration: config, delegate: delegate, delegateQueue: nil)
    let task = session.downloadTask(with: urlRequest)
    task.resume()
    session.finishTasksAndInvalidate()
  }

  func applySignedRollback(_ req: OtaRollbackRequest) throws -> Bool {
    guard isOtaConfigured(), let expectedChannel = pinnedChannel() else { throw OtaError.otaNotConfigured }
    guard req.channel == expectedChannel else { throw OtaError.channelMismatch }
    guard isValidReleaseId(req.releaseId) else { throw OtaError.invalidReleaseId }
    guard req.manifestSeq > 0 else { throw OtaError.invalidManifestSeq }
    guard !req.publishedAt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
      throw OtaError.invalidPublishedAt
    }

    let nativeRv = currentRuntimeVersion()
    guard isRuntimeVersionCompatible(current: nativeRv, minRequired: req.minRuntimeVersion, target: req.runtimeVersion) else {
      throw OtaError.runtimeVersionMismatch
    }
    let canonical = buildCanonicalPayload(
      releaseId: req.releaseId,
      manifestSeq: req.manifestSeq,
      publishedAt: req.publishedAt,
      platform: "ios",
      channel: expectedChannel,
      runtimeVersion: req.runtimeVersion,
      minRuntimeVersion: req.minRuntimeVersion,
      rollbackToEmbedded: true,
      sha256: "",
      bundleSize: 0,
      bundlePath: ""
    )
    guard verifyEcdsaP256Signature(payload: canonical, signatureBase64: req.signatureBase64, publicKeyPem: pinnedPublicKeyPemValue()) else {
      throw OtaError.invalidSignature
    }

    lock.lock()
    defer { lock.unlock() }
    let fingerprint = currentBinaryFingerprint()
    var next = loadStateLocked() ?? emptyState(fingerprint: fingerprint, runtimeVersion: nativeRv)
    guard req.manifestSeq > next.highestManifestSeq else { throw OtaError.downgradeReplayBlocked }
    next.binaryFingerprint = fingerprint
    next.runtimeVersion = nativeRv
    next.activeReleaseId = nil
    next.activeState = "embedded"
    next.pendingBootCount = 0
    next.lastConfirmedReleaseId = nil
    next.highestManifestSeq = req.manifestSeq
    guard saveStateLocked(next) else { throw OtaError.statePersistFailed }
    stateGeneration += 1
    clearAllReleasesLocked()
    return true
  }

  func verifyEcdsaP256Signature(payload: String, signatureBase64: String, publicKeyPem: String) -> Bool {
    guard let sigData = Data(base64Encoded: signatureBase64.trimmingCharacters(in: .whitespacesAndNewlines)),
          !sigData.isEmpty
    else {
      return false
    }
    do {
      let publicKey = try P256.Signing.PublicKey(pemRepresentation: publicKeyPem)
      let signature = try P256.Signing.ECDSASignature(derRepresentation: sigData)
      return publicKey.isValidSignature(signature, for: Data(payload.utf8))
    } catch {
      return false
    }
  }

  // [M-1 / P1.5b] 포트/userinfo/query/fragment 전면 차단 + 채널별 네이티브 고정 호스트 검증
  private func validatePinnedBundleUrl(_ rawUrl: String, expectedPath: String) -> URL? {
    let allowedHost = pinnedAllowedHost()
    guard !allowedHost.isEmpty, rawUrl.hasPrefix("https://"), let comps = URLComponents(string: rawUrl) else {
      return nil
    }
    guard comps.scheme?.lowercased() == "https",
          let host = comps.host,
          host.caseInsensitiveCompare(allowedHost) == .orderedSame,
          comps.port == nil || comps.port == 443,
          comps.user == nil,
          comps.password == nil,
          comps.query == nil,
          comps.fragment == nil,
          comps.path == expectedPath
    else {
      return nil
    }
    return comps.url
  }

  private func computeStreamingSha256Hex(fileUrl: URL) throws -> String {
    let data = try Data(contentsOf: fileUrl, options: [.mappedIfSafe])
    let digest = SHA256.hash(data: data)
    return digest.map { String(format: "%02x", $0) }.joined()
  }

  private func constantTimeEquals(_ a: String, _ b: String) -> Bool {
    let ab = Array(a.utf8)
    let bb = Array(b.utf8)
    guard ab.count == bb.count else { return false }
    var diff: UInt8 = 0
    for i in 0..<ab.count {
      diff |= ab[i] ^ bb[i]
    }
    return diff == 0
  }

  // [H-1] `.` 및 `..` 전면 차단
  private func isValidReleaseId(_ id: String) -> Bool {
    guard !id.isEmpty && id.count <= 64 else { return false }
    return id.range(of: "^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$", options: .regularExpression) != nil
  }

  private func isValidSha256(_ hex: String) -> Bool {
    return hex.count == 64 && hex.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil
  }

  private func isRuntimeVersionCompatible(current: String, minRequired: String, target: String) -> Bool {
    let normCurrent = normalizeRuntimeVersion(current)
    let normTarget = normalizeRuntimeVersion(target)
    guard normCurrent == normTarget else {
      return false
    }
    return compareSemver(normCurrent, minRequired) >= 0
  }

  private func compareSemver(_ a: String, _ b: String) -> Int {
    let pa = normalizeRuntimeVersion(a).split(separator: ".").map { Int($0) ?? 0 }
    let pb = normalizeRuntimeVersion(b).split(separator: ".").map { Int($0) ?? 0 }
    let len = max(pa.count, pb.count)
    for i in 0..<len {
      let va = i < pa.count ? pa[i] : 0
      let vb = i < pb.count ? pb[i] : 0
      if va != vb { return va - vb }
    }
    return 0
  }

  private func rollbackToFallbackLocked(state: OtaState, badReleaseId: String) -> URL? {
    lastBootRolledBack = true
    deleteReleaseDirLocked(releaseId: badReleaseId)

    var quarantined = state.quarantinedReleaseIds
    if !quarantined.contains(badReleaseId) {
      quarantined.append(badReleaseId)
    }
    if quarantined.count > Self.maxQuarantineEntries {
      quarantined = Array(quarantined.suffix(Self.maxQuarantineEntries))
    }

    if let fallbackId = state.lastConfirmedReleaseId,
       fallbackId != badReleaseId,
       isValidReleaseId(fallbackId),
       !quarantined.contains(fallbackId),
       let fallbackUrl = safeReleaseBundleURL(releaseId: fallbackId),
       fileExistsAndNonEmpty(fallbackUrl)
    {
      var restored = state
      restored.activeReleaseId = fallbackId
      restored.activeState = "confirmed"
      restored.pendingBootCount = 0
      restored.quarantinedReleaseIds = quarantined
      _ = saveStateLocked(restored)
      bootedReleaseId = fallbackId
      return fallbackUrl
    }

    var embedded = state
    embedded.activeReleaseId = nil
    embedded.activeState = "embedded"
    embedded.pendingBootCount = 0
    embedded.lastConfirmedReleaseId = nil
    embedded.quarantinedReleaseIds = quarantined
    _ = saveStateLocked(embedded)
    bootedReleaseId = nil
    return nil
  }

  private func otaRootURL() -> URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
    var root = base.appendingPathComponent(Self.otaDirName, isDirectory: true)
    if !FileManager.default.fileExists(atPath: root.path) {
      try? FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? root.setResourceValues(values)
    }
    return root
  }

  private func releasesRootURL() -> URL {
    otaRootURL().appendingPathComponent(Self.releasesDirName, isDirectory: true)
  }

  // [H-1] 정규식 + standardizedFileURL 경계 이중 검증
  private func safeReleaseDirURL(releaseId: String) -> URL? {
    guard isValidReleaseId(releaseId) else { return nil }
    let root = releasesRootURL().standardizedFileURL
    let candidate = root.appendingPathComponent(releaseId, isDirectory: true).standardizedFileURL
    guard candidate.path.hasPrefix(root.path + "/") else {
      return nil
    }
    return candidate
  }

  private func safeReleaseBundleURL(releaseId: String) -> URL? {
    safeReleaseDirURL(releaseId: releaseId)?.appendingPathComponent(Self.bundleFileName)
  }

  private func fileExistsAndNonEmpty(_ url: URL) -> Bool {
    guard let attrs = try? FileManager.default.attributesOfItem(atPath: url.path),
          let size = (attrs[.size] as? NSNumber)?.int64Value
    else {
      return false
    }
    return size > 0
  }

  private func deleteReleaseDirLocked(releaseId: String) {
    guard let dir = safeReleaseDirURL(releaseId: releaseId) else { return }
    try? FileManager.default.removeItem(at: dir)
  }

  private func clearAllReleasesLocked() {
    try? FileManager.default.removeItem(at: releasesRootURL())
  }

  private func pruneOldReleasesLocked(keep: Set<String>) {
    let dir = releasesRootURL()
    guard let entries = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) else {
      return
    }
    for entry in entries where !keep.contains(entry.lastPathComponent) {
      try? FileManager.default.removeItem(at: entry)
    }
  }

  private func emptyState(fingerprint: String, runtimeVersion: String) -> OtaState {
    OtaState(
      binaryFingerprint: fingerprint,
      runtimeVersion: runtimeVersion,
      activeReleaseId: nil,
      activeState: "embedded",
      pendingBootCount: 0,
      lastConfirmedReleaseId: nil,
      highestManifestSeq: 0,
      quarantinedReleaseIds: []
    )
  }

  private func loadStateLocked() -> OtaState? {
    let fileUrl = otaRootURL().appendingPathComponent(Self.stateFileName)
    guard let data = try? Data(contentsOf: fileUrl) else { return nil }
    return try? JSONDecoder().decode(OtaState.self, from: data)
  }

  private func saveStateLocked(_ state: OtaState) -> Bool {
    let fileUrl = otaRootURL().appendingPathComponent(Self.stateFileName)
    do {
      let data = try JSONEncoder().encode(state)
      try data.write(to: fileUrl, options: [.atomic])
      return true
    } catch {
      return false
    }
  }
}
