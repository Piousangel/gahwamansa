import CryptoKit
import Foundation

/// HTTPS 리다이렉트 차단 및 25MB 용량 상한을 강제하는 OTA 번들 다운로드 델리게이트.
private final class OtaBundleDownloadDelegate: NSObject, URLSessionDownloadDelegate, URLSessionTaskDelegate {
  private let maxBytes: Int64
  private let lock = NSLock()
  private var finished = false
  private let completion: (Result<URL, Error>) -> Void

  init(maxBytes: Int64, completion: @escaping (Result<URL, Error>) -> Void) {
    self.maxBytes = maxBytes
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
    if let http = downloadTask.response as? HTTPURLResponse, http.statusCode != 200 {
      settle(.failure(OtaError.httpError(http.statusCode)))
      return
    }
    do {
      let tempCopy = FileManager.default.temporaryDirectory
        .appendingPathComponent("gahwa_ota_\(UUID().uuidString).bundle.tmp")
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
  case invalidReleaseId
  case invalidSha256
  case invalidBundleSize
  case missingPublicKey
  case runtimeVersionMismatch
  case invalidBundleUrl
  case releaseQuarantined
  case releaseAlreadyActive
  case invalidSignature
  case bundleTooLarge
  case httpError(Int)
  case emptyDownload
  case sha256Mismatch
  case sizeMismatch

  var errorDescription: String? {
    switch self {
    case .invalidReleaseId: return "Invalid releaseId"
    case .invalidSha256: return "Invalid sha256"
    case .invalidBundleSize: return "Invalid bundleSize"
    case .missingPublicKey: return "Missing public key"
    case .runtimeVersionMismatch: return "Runtime version mismatch"
    case .invalidBundleUrl: return "Invalid or unpinned bundle URL"
    case .releaseQuarantined: return "Release is quarantined"
    case .releaseAlreadyActive: return "Release is already active"
    case .invalidSignature: return "Invalid ECDSA P-256 manifest signature"
    case .bundleTooLarge: return "Bundle exceeds maximum allowed size"
    case .httpError(let code): return "Unexpected HTTP status: \(code)"
    case .emptyDownload: return "Empty OTA bundle download"
    case .sha256Mismatch: return "SHA-256 digest mismatch"
    case .sizeMismatch: return "Downloaded bundle size mismatch"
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
  var quarantinedReleaseIds: [String]
}

struct OtaStageRequest {
  let releaseId: String
  let channel: String
  let runtimeVersion: String
  let minRuntimeVersion: String
  let bundleUrl: String
  let bundlePath: String
  let sha256: String
  let bundleSize: Int64
  let signatureBase64: String
  let publicKeyPem: String
  let allowedHost: String
}

struct OtaRollbackRequest {
  let releaseId: String
  let channel: String
  let runtimeVersion: String
  let minRuntimeVersion: String
  let signatureBase64: String
  let publicKeyPem: String
}

struct OtaBootStatus {
  let activeReleaseId: String?
  let activeState: String
  let runtimeVersion: String
  let quarantinedReleaseIds: [String]
  let rolledBack: Bool
}

/// Bare RN 0.88.1 iOS 자체 호스팅 경량 네이티브 서명 OTA 번들 로더 (CryptoKit 사용, 외부 Pod 0).
final class OtaBundleManager {
  static let shared = OtaBundleManager()

  private static let otaDirName = "gahwa-ota"
  private static let releasesDirName = "releases"
  private static let stateFileName = "state.json"
  private static let bundleFileName = "main.jsbundle"
  private static let canonicalPrefix = "gahwa-ota-v1"
  private static let maxPendingBoots = 1
  private static let maxQuarantineEntries = 20
  private static let maxBundleBytes: Int64 = 25 * 1024 * 1024

  private let lock = NSLock()
  private var lastBootRolledBack = false

  private init() {}

  func currentRuntimeVersion() -> String {
    let raw = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "1.0.0"
    let base = raw.split(separator: "-", maxSplits: 1).first.map(String.init)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "1.0.0"
    return base.isEmpty ? "1.0.0" : base
  }

  func currentBinaryFingerprint() -> String {
    let shortVer = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "1.0.0"
    let buildVer = (Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String) ?? "1"
    return "\(shortVer):\(buildVer)"
  }

  func buildCanonicalPayload(
    releaseId: String,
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
      OtaBundleManager.canonicalPrefix,
      "releaseId=\(releaseId)",
      "platform=\(platform)",
      "channel=\(channel)",
      "runtimeVersion=\(runtimeVersion)",
      "minRuntimeVersion=\(minRuntimeVersion)",
      "rollbackToEmbedded=\(rollbackToEmbedded ? "true" : "false")",
      "sha256=\(sha256)",
      "bundleSize=\(bundleSize)",
      "bundlePath=\(bundlePath)",
    ].joined(separator: "\n")
  }

  /// SceneDelegate.bundleURL() 에서 호출한다.
  /// nil 반환 시 App Store IPA 내장 main.jsbundle 을 로드한다.
  func resolveBundleURL() -> URL? {
    #if DEBUG
    return nil
    #else
    lock.lock()
    defer { lock.unlock() }

    lastBootRolledBack = false
    let fingerprint = currentBinaryFingerprint()
    let runtimeVersion = currentRuntimeVersion()
    guard let state = loadStateLocked() else {
      return nil
    }

    if state.binaryFingerprint != fingerprint {
      clearAllReleasesLocked()
      saveStateLocked(emptyState(fingerprint: fingerprint, runtimeVersion: runtimeVersion))
      return nil
    }

    guard state.activeState != "embedded", let activeId = state.activeReleaseId else {
      return nil
    }

    if !isValidReleaseId(activeId) || state.quarantinedReleaseIds.contains(activeId) {
      return rollbackToFallbackLocked(state: state, badReleaseId: activeId)
    }

    let bundleUrl = releaseBundleURL(releaseId: activeId)
    guard fileExistsAndNonEmpty(bundleUrl) else {
      return rollbackToFallbackLocked(state: state, badReleaseId: activeId)
    }

    if state.activeState == "pending" {
      if state.pendingBootCount >= OtaBundleManager.maxPendingBoots {
        // 직전 부팅에서 JS가 confirmOtaBoot()를 호출하지 못하고 종료됨 -> 자동 격리 + 롤백
        return rollbackToFallbackLocked(state: state, badReleaseId: activeId)
      }
      var next = state
      next.pendingBootCount += 1
      saveStateLocked(next)
      return bundleUrl
    }

    return bundleUrl
    #endif
  }

  func getBootStatus() -> OtaBootStatus {
    lock.lock()
    defer { lock.unlock() }
    let state = loadStateLocked() ?? emptyState(fingerprint: currentBinaryFingerprint(), runtimeVersion: currentRuntimeVersion())
    return OtaBootStatus(
      activeReleaseId: state.activeReleaseId,
      activeState: state.activeState,
      runtimeVersion: currentRuntimeVersion(),
      quarantinedReleaseIds: state.quarantinedReleaseIds,
      rolledBack: lastBootRolledBack
    )
  }

  func confirmBoot() -> OtaBootStatus {
    lock.lock()
    defer { lock.unlock() }
    let fingerprint = currentBinaryFingerprint()
    let runtimeVersion = currentRuntimeVersion()
    var state = loadStateLocked() ?? emptyState(fingerprint: fingerprint, runtimeVersion: runtimeVersion)
    if state.activeState == "pending", let activeId = state.activeReleaseId {
      state.activeState = "confirmed"
      state.lastConfirmedReleaseId = activeId
      state.pendingBootCount = 0
      saveStateLocked(state)
      pruneOldReleasesLocked(keep: Set([activeId]))
    }
    return OtaBootStatus(
      activeReleaseId: state.activeReleaseId,
      activeState: state.activeState,
      runtimeVersion: runtimeVersion,
      quarantinedReleaseIds: state.quarantinedReleaseIds,
      rolledBack: lastBootRolledBack
    )
  }

  func stageSignedBundle(_ req: OtaStageRequest, completion: @escaping (Result<String, Error>) -> Void) {
    guard isValidReleaseId(req.releaseId) else {
      completion(.failure(OtaError.invalidReleaseId))
      return
    }
    let normalizedSha = req.sha256.lowercased()
    guard isValidSha256(normalizedSha) else {
      completion(.failure(OtaError.invalidSha256))
      return
    }
    guard req.bundleSize > 0 && req.bundleSize <= OtaBundleManager.maxBundleBytes else {
      completion(.failure(OtaError.invalidBundleSize))
      return
    }
    guard req.publicKeyPem.contains("BEGIN PUBLIC KEY") else {
      completion(.failure(OtaError.missingPublicKey))
      return
    }

    let nativeRv = currentRuntimeVersion()
    guard isRuntimeVersionCompatible(current: nativeRv, minRequired: req.minRuntimeVersion, target: req.runtimeVersion) else {
      completion(.failure(OtaError.runtimeVersionMismatch))
      return
    }

    guard req.bundleUrl.hasPrefix("https://"),
          let parsedUrl = URL(string: req.bundleUrl),
          let host = parsedUrl.host,
          !req.allowedHost.isEmpty,
          host.caseInsensitiveCompare(req.allowedHost) == .orderedSame,
          parsedUrl.path == req.bundlePath
    else {
      completion(.failure(OtaError.invalidBundleUrl))
      return
    }

    lock.lock()
    let existingState = loadStateLocked()
    lock.unlock()
    if let state = existingState {
      if state.quarantinedReleaseIds.contains(req.releaseId) {
        completion(.failure(OtaError.releaseQuarantined))
        return
      }
      if state.activeReleaseId == req.releaseId {
        completion(.failure(OtaError.releaseAlreadyActive))
        return
      }
    }

    let canonical = buildCanonicalPayload(
      releaseId: req.releaseId,
      platform: "ios",
      channel: req.channel,
      runtimeVersion: req.runtimeVersion,
      minRuntimeVersion: req.minRuntimeVersion,
      rollbackToEmbedded: false,
      sha256: normalizedSha,
      bundleSize: req.bundleSize,
      bundlePath: req.bundlePath
    )
    guard verifyEcdsaP256Signature(payload: canonical, signatureBase64: req.signatureBase64, publicKeyPem: req.publicKeyPem) else {
      completion(.failure(OtaError.invalidSignature))
      return
    }

    var urlRequest = URLRequest(url: parsedUrl, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
    urlRequest.httpMethod = "GET"
    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 15
    config.timeoutIntervalForResource = 30

    let delegate = OtaBundleDownloadDelegate(maxBytes: OtaBundleManager.maxBundleBytes) { [weak self] result in
      guard let self = self else { return }
      switch result {
      case .failure(let err):
        completion(.failure(err))
      case .success(let tempFile):
        defer { try? FileManager.default.removeItem(at: tempFile) }
        do {
          let attrs = try FileManager.default.attributesOfItem(atPath: tempFile.path)
          let size = (attrs[.size] as? NSNumber)?.int64Value ?? 0
          guard size == req.bundleSize else {
            completion(.failure(OtaError.sizeMismatch))
            return
          }
          let actualSha = try self.computeStreamingSha256Hex(fileUrl: tempFile)
          guard self.constantTimeEquals(actualSha, normalizedSha) else {
            completion(.failure(OtaError.sha256Mismatch))
            return
          }

          self.lock.lock()
          defer { self.lock.unlock() }

          let targetUrl = self.releaseBundleURL(releaseId: req.releaseId)
          try FileManager.default.createDirectory(at: targetUrl.deletingLastPathComponent(), withIntermediateDirectories: true)
          if FileManager.default.fileExists(atPath: targetUrl.path) {
            try FileManager.default.removeItem(at: targetUrl)
          }
          try FileManager.default.moveItem(at: tempFile, to: targetUrl)

          let fingerprint = self.currentBinaryFingerprint()
          var next = self.loadStateLocked() ?? self.emptyState(fingerprint: fingerprint, runtimeVersion: nativeRv)
          if next.activeState == "confirmed", let confirmedId = next.activeReleaseId {
            next.lastConfirmedReleaseId = confirmedId
          }
          next.binaryFingerprint = fingerprint
          next.runtimeVersion = nativeRv
          next.activeReleaseId = req.releaseId
          next.activeState = "pending"
          next.pendingBootCount = 0
          self.saveStateLocked(next)

          var keep = Set<String>([req.releaseId])
          if let lastConfirmed = next.lastConfirmedReleaseId {
            keep.insert(lastConfirmed)
          }
          self.pruneOldReleasesLocked(keep: keep)
          completion(.success(req.releaseId))
        } catch {
          completion(.failure(error))
        }
      }
    }

    let session = URLSession(configuration: config, delegate: delegate, delegateQueue: nil)
    let task = session.downloadTask(with: urlRequest)
    task.resume()
    session.finishTasksAndInvalidate()
  }

  func applySignedRollback(_ req: OtaRollbackRequest) throws -> Bool {
    guard isValidReleaseId(req.releaseId) else { throw OtaError.invalidReleaseId }
    guard req.publicKeyPem.contains("BEGIN PUBLIC KEY") else { throw OtaError.missingPublicKey }
    let nativeRv = currentRuntimeVersion()
    guard isRuntimeVersionCompatible(current: nativeRv, minRequired: req.minRuntimeVersion, target: req.runtimeVersion) else {
      throw OtaError.runtimeVersionMismatch
    }
    let canonical = buildCanonicalPayload(
      releaseId: req.releaseId,
      platform: "ios",
      channel: req.channel,
      runtimeVersion: req.runtimeVersion,
      minRuntimeVersion: req.minRuntimeVersion,
      rollbackToEmbedded: true,
      sha256: "",
      bundleSize: 0,
      bundlePath: ""
    )
    guard verifyEcdsaP256Signature(payload: canonical, signatureBase64: req.signatureBase64, publicKeyPem: req.publicKeyPem) else {
      throw OtaError.invalidSignature
    }

    lock.lock()
    defer { lock.unlock() }
    let fingerprint = currentBinaryFingerprint()
    var next = loadStateLocked() ?? emptyState(fingerprint: fingerprint, runtimeVersion: nativeRv)
    next.binaryFingerprint = fingerprint
    next.runtimeVersion = nativeRv
    next.activeReleaseId = nil
    next.activeState = "embedded"
    next.pendingBootCount = 0
    saveStateLocked(next)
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

  private func isValidReleaseId(_ id: String) -> Bool {
    guard !id.isEmpty && id.count <= 64 else { return false }
    return id.range(of: "^[a-zA-Z0-9._-]{1,64}$", options: .regularExpression) != nil
  }

  private func isValidSha256(_ hex: String) -> Bool {
    return hex.count == 64 && hex.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil
  }

  private func isRuntimeVersionCompatible(current: String, minRequired: String, target: String) -> Bool {
    guard current.trimmingCharacters(in: .whitespacesAndNewlines) == target.trimmingCharacters(in: .whitespacesAndNewlines) else {
      return false
    }
    return compareSemver(current, minRequired) >= 0
  }

  private func compareSemver(_ a: String, _ b: String) -> Int {
    let pa = a.split(separator: "-", maxSplits: 1).first?.split(separator: ".").map { Int($0) ?? 0 } ?? [0]
    let pb = b.split(separator: "-", maxSplits: 1).first?.split(separator: ".").map { Int($0) ?? 0 } ?? [0]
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
    if quarantined.count > OtaBundleManager.maxQuarantineEntries {
      quarantined = Array(quarantined.suffix(OtaBundleManager.maxQuarantineEntries))
    }

    if let fallbackId = state.lastConfirmedReleaseId,
       fallbackId != badReleaseId,
       isValidReleaseId(fallbackId),
       !quarantined.contains(fallbackId)
    {
      let fallbackUrl = releaseBundleURL(releaseId: fallbackId)
      if fileExistsAndNonEmpty(fallbackUrl) {
        var restored = state
        restored.activeReleaseId = fallbackId
        restored.activeState = "confirmed"
        restored.pendingBootCount = 0
        restored.quarantinedReleaseIds = quarantined
        saveStateLocked(restored)
        return fallbackUrl
      }
    }

    var embedded = state
    embedded.activeReleaseId = nil
    embedded.activeState = "embedded"
    embedded.pendingBootCount = 0
    embedded.lastConfirmedReleaseId = nil
    embedded.quarantinedReleaseIds = quarantined
    saveStateLocked(embedded)
    return nil
  }

  private func otaRootURL() -> URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
    var root = base.appendingPathComponent(OtaBundleManager.otaDirName, isDirectory: true)
    if !FileManager.default.fileExists(atPath: root.path) {
      try? FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? root.setResourceValues(values)
    }
    return root
  }

  private func releaseDirURL(releaseId: String) -> URL {
    otaRootURL()
      .appendingPathComponent(OtaBundleManager.releasesDirName, isDirectory: true)
      .appendingPathComponent(releaseId, isDirectory: true)
  }

  private func releaseBundleURL(releaseId: String) -> URL {
    releaseDirURL(releaseId: releaseId).appendingPathComponent(OtaBundleManager.bundleFileName)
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
    guard isValidReleaseId(releaseId) else { return }
    try? FileManager.default.removeItem(at: releaseDirURL(releaseId: releaseId))
  }

  private func clearAllReleasesLocked() {
    let dir = otaRootURL().appendingPathComponent(OtaBundleManager.releasesDirName, isDirectory: true)
    try? FileManager.default.removeItem(at: dir)
  }

  private func pruneOldReleasesLocked(keep: Set<String>) {
    let dir = otaRootURL().appendingPathComponent(OtaBundleManager.releasesDirName, isDirectory: true)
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
      quarantinedReleaseIds: []
    )
  }

  private func loadStateLocked() -> OtaState? {
    let fileUrl = otaRootURL().appendingPathComponent(OtaBundleManager.stateFileName)
    guard let data = try? Data(contentsOf: fileUrl) else { return nil }
    return try? JSONDecoder().decode(OtaState.self, from: data)
  }

  private func saveStateLocked(_ state: OtaState) {
    let fileUrl = otaRootURL().appendingPathComponent(OtaBundleManager.stateFileName)
    if let data = try? JSONEncoder().encode(state) {
      try? data.write(to: fileUrl, options: [.atomic])
    }
  }
}
