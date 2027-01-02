import AVFoundation
import Foundation
import UIKit

/// 리다이렉트 차단 및 512KB 초과 조기 중단 가드를 갖춘 단일 다운로드 델리게이트(L-3).
private final class SafeAudioDownloadDelegate: NSObject, URLSessionDownloadDelegate, URLSessionTaskDelegate {
  private let maxBytes: Int64
  private let lock = NSLock()
  private var settled = false
  private let resolve: RCTPromiseResolveBlock
  private let reject: RCTPromiseRejectBlock

  init(
    maxBytes: Int64,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    self.maxBytes = maxBytes
    self.resolve = resolve
    self.reject = reject
    super.init()
  }

  private func finishResolve(_ value: Any) {
    lock.lock()
    defer { lock.unlock() }
    guard !settled else { return }
    settled = true
    resolve(value)
  }

  private func finishReject(_ code: String, _ message: String, _ error: Error? = nil) {
    lock.lock()
    defer { lock.unlock() }
    guard !settled else { return }
    settled = true
    reject(code, message, error)
  }

  func urlSession(
    _ session: URLSession,
    task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    // 서명된 단일 URL 외 리다이렉트 추적 전면 차단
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
      finishReject("download_invalid_size", "Remote audio exceeds 512KB limit")
    }
  }

  func urlSession(
    _ session: URLSession,
    downloadTask: URLSessionDownloadTask,
    didFinishDownloadingTo location: URL
  ) {
    if let http = downloadTask.response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
      finishReject("download_http_error", "HTTP \(http.statusCode)")
      return
    }
    if let expected = downloadTask.response?.expectedContentLength,
       expected != NSURLSessionTransferSizeUnknown,
       expected > maxBytes
    {
      finishReject("download_invalid_size", "Remote audio exceeds 512KB limit")
      return
    }
    do {
      let attrs = try FileManager.default.attributesOfItem(atPath: location.path)
      let sizeBytes = (attrs[.size] as? NSNumber)?.int64Value ?? 0
      if sizeBytes <= 0 || sizeBytes > maxBytes {
        finishReject("download_invalid_size", "Remote audio empty or exceeds 512KB limit")
        return
      }
      let dir = try FamilyMediaCache.cacheDirectory()
      let outUrl = dir.appendingPathComponent("play_\(UUID().uuidString).m4a")
      try FileManager.default.moveItem(at: location, to: outUrl)
      finishResolve(outUrl.absoluteString)
    } catch {
      finishReject("download_failed", error.localizedDescription, error)
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    if let error = error {
      finishReject("download_failed", error.localizedDescription, error)
    } else {
      finishReject("download_empty", "Empty remote audio")
    }
  }
}

/// B안 Phase B3-2: iOS 1탭 15초 음성 녹음 네이티브 모듈($0, 외부 의존성 0).
/// - 15초 하드캡(15_000ms), AAC-LC .m4a (audio/mp4, 24kHz mono, 32kbps ≈ 60KB/15s).
/// - 마이크 권한은 startRecording 호출 시에만 요청한다(사전 요청 0).
/// - 백그라운드 이탈·전화 인터럽션 시 진행 중 녹음을 즉시 정지·삭제하고 오디오 세션을 비활성화한다(H-3).
/// - 모든 임시 파일은 NSTemporaryDirectory()/family-media-cache/ 에만 저장·삭제한다.
@objc(VoiceRecorderModule)
final class VoiceRecorderModule: NSObject, AVAudioRecorderDelegate {
  private static let minDurationMs = 500
  private static let maxDurationMs = 15_000
  private static let maxPostcardDurationMs = 60_000
  private static let maxFileBytes = 524_288 // 512KB (15s 기본 상한)
  private static let maxPostcardFileBytes = 1_048_576 // 1MB (60s 목소리 엽서 상한)
  private static let mimeType = "audio/mp4"

  private let queue = DispatchQueue(label: "com.bumojasik.app.voicerecorder")
  private var recorder: AVAudioRecorder?
  private var currentUrl: URL?
  private var startedAt: Date?
  private var stoppedDurationMs: Int?
  private var activeMaxMs: Int = VoiceRecorderModule.maxDurationMs
  private var activeMaxFileBytes: Int = VoiceRecorderModule.maxFileBytes
  private var preserveDraftOnInterruption: Bool = false

  override init() {
    super.init()
    let nc = NotificationCenter.default
    nc.addObserver(
      self,
      selector: #selector(handleDidEnterBackground(_:)),
      name: UIApplication.didEnterBackgroundNotification,
      object: nil
    )
    nc.addObserver(
      self,
      selector: #selector(handleAudioInterruption(_:)),
      name: AVAudioSession.interruptionNotification,
      object: nil
    )
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
  }

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }

  @objc(setPreserveDraftOnInterruption:)
  func setPreserveDraftOnInterruption(_ preserve: Bool) {
    queue.async { [weak self] in
      self?.preserveDraftOnInterruption = preserve
    }
  }

  @objc private func handleDidEnterBackground(_ notification: Notification) {
    queue.async { [weak self] in
      guard let self = self, self.recorder != nil else { return }
      if self.preserveDraftOnInterruption {
        self.finalizeInterruptionLocked()
      } else {
        self.cleanupLocked(deleteFile: true)
      }
    }
  }

  @objc private func handleAudioInterruption(_ notification: Notification) {
    guard let info = notification.userInfo,
          let rawType = info[AVAudioSessionInterruptionTypeKey] as? UInt,
          let type = AVAudioSession.InterruptionType(rawValue: rawType),
          type == .began
    else {
      return
    }
    queue.async { [weak self] in
      guard let self = self, self.recorder != nil else { return }
      if self.preserveDraftOnInterruption {
        self.finalizeInterruptionLocked()
      } else {
        self.cleanupLocked(deleteFile: true)
      }
    }
  }

  @objc(startRecording:resolver:rejecter:)
  func startRecording(
    _ maxDurationMs: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let requested = maxDurationMs.intValue
    let upperBound = requested > VoiceRecorderModule.maxDurationMs
      ? VoiceRecorderModule.maxPostcardDurationMs
      : VoiceRecorderModule.maxDurationMs
    let clampedMax = min(upperBound, max(VoiceRecorderModule.minDurationMs, requested))
    let maxBytesForSession = clampedMax > VoiceRecorderModule.maxDurationMs
      ? VoiceRecorderModule.maxPostcardFileBytes
      : VoiceRecorderModule.maxFileBytes
    let session = AVAudioSession.sharedInstance()

    session.requestRecordPermission { [weak self] granted in
      guard let self = self else { return }
      if !granted {
        reject("permission_denied", "Microphone permission not granted", nil)
        return
      }
      self.queue.async {
        self.cleanupLocked(deleteFile: true)
        do {
          try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
          try session.setActive(true)

          let dir = try FamilyMediaCache.cacheDirectory()
          let outUrl = dir.appendingPathComponent("voice_\(UUID().uuidString).m4a")
          let settings: [String: Any] = [
            AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
            AVSampleRateKey: 24_000,
            AVNumberOfChannelsKey: 1,
            AVEncoderBitRateKey: 32_000,
            AVEncoderAudioQualityKey: AVAudioQuality.medium.rawValue,
          ]

          let rec = try AVAudioRecorder(url: outUrl, settings: settings)
          rec.delegate = self
          rec.prepareToRecord()
          let ok = rec.record(forDuration: TimeInterval(clampedMax) / 1000.0)
          if !ok {
            try? FileManager.default.removeItem(at: outUrl)
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            reject("record_start_failed", "AVAudioRecorder failed to start", nil)
            return
          }

          self.recorder = rec
          self.currentUrl = outUrl
          self.startedAt = Date()
          self.stoppedDurationMs = nil
          self.activeMaxMs = clampedMax
          self.activeMaxFileBytes = maxBytesForSession
          resolve([
            "uri": outUrl.absoluteString,
            "maxDurationMs": clampedMax,
          ])
        } catch {
          self.cleanupLocked(deleteFile: true)
          reject("record_start_failed", error.localizedDescription, error)
        }
      }
    }
  }

  @objc(stopRecording:rejecter:)
  func stopRecording(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    queue.async {
      guard let url = self.currentUrl else {
        reject("not_recording", "No active recording", nil)
        return
      }
      let elapsed: Int
      if let recorded = self.stoppedDurationMs {
        elapsed = recorded
      } else if let start = self.startedAt {
        let raw = Int(Date().timeIntervalSince(start) * 1000.0)
        elapsed = min(self.activeMaxMs, max(0, raw))
      } else {
        elapsed = 0
      }

      if let rec = self.recorder {
        rec.stop()
      }
      self.recorder = nil
      self.currentUrl = nil
      self.startedAt = nil
      self.stoppedDurationMs = nil
      try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)

      do {
        let attrs = try FileManager.default.attributesOfItem(atPath: url.path)
        let sizeBytes = (attrs[.size] as? NSNumber)?.intValue ?? 0
        if sizeBytes <= 0 || sizeBytes > self.activeMaxFileBytes {
          try? FileManager.default.removeItem(at: url)
          reject("invalid_recording", "Recorded audio is empty or exceeds size limit", nil)
          return
        }
        resolve([
          "uri": url.absoluteString,
          "durationMs": elapsed,
          "sizeBytes": sizeBytes,
          "mimeType": VoiceRecorderModule.mimeType,
        ])
      } catch {
        try? FileManager.default.removeItem(at: url)
        reject("record_stop_failed", error.localizedDescription, error)
      }
    }
  }

  @objc(cancelRecording:rejecter:)
  func cancelRecording(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    queue.async {
      self.cleanupLocked(deleteFile: true)
      resolve(true)
    }
  }

  @objc(deleteLocalFile:resolver:rejecter:)
  func deleteLocalFile(
    _ uri: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    queue.async {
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

  @objc(downloadToCache:resolver:rejecter:)
  func downloadToCache(
    _ rawUrl: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let trimmed = rawUrl.trimmingCharacters(in: .whitespacesAndNewlines)
    guard trimmed.hasPrefix("https://"), let url = URL(string: trimmed) else {
      reject("invalid_url", "Only https URLs are allowed", nil)
      return
    }
    var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
    req.httpMethod = "GET"

    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 15
    config.timeoutIntervalForResource = 20
    let delegate = SafeAudioDownloadDelegate(
      maxBytes: Int64(VoiceRecorderModule.maxFileBytes),
      resolve: resolve,
      reject: reject
    )
    let session = URLSession(configuration: config, delegate: delegate, delegateQueue: nil)
    let task = session.downloadTask(with: req)
    task.resume()
    session.finishTasksAndInvalidate()
  }

  func audioRecorderDidFinishRecording(_ recorder: AVAudioRecorder, successfully flag: Bool) {
    queue.async {
      if self.recorder === recorder {
        if let start = self.startedAt {
          let raw = Int(Date().timeIntervalSince(start) * 1000.0)
          self.stoppedDurationMs = min(self.activeMaxMs, max(0, raw))
        } else {
          self.stoppedDurationMs = self.activeMaxMs
        }
        self.recorder = nil
      }
    }
  }

  private func finalizeInterruptionLocked() {
    if let start = startedAt {
      let raw = Int(Date().timeIntervalSince(start) * 1000.0)
      stoppedDurationMs = min(activeMaxMs, max(0, raw))
    }
    if let rec = recorder {
      rec.stop()
    }
    recorder = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func cleanupLocked(deleteFile: Bool) {
    if let rec = recorder {
      rec.stop()
    }
    recorder = nil
    if deleteFile, let url = currentUrl {
      try? FileManager.default.removeItem(at: url)
    }
    currentUrl = nil
    startedAt = nil
    stoppedDurationMs = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }
}
