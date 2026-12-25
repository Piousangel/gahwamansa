import AVFoundation
import Foundation

/// B안 Phase B3-2: iOS 1탭 15초 음성 녹음 네이티브 모듈($0, 외부 의존성 0).
/// - 15초 하드캡(15_000ms), AAC-LC .m4a (audio/mp4, 24kHz mono, 32kbps ≈ 60KB/15s).
/// - 마이크 권한은 startRecording 호출 시에만 요청한다(사전 요청 0).
/// - 모든 임시 파일은 NSTemporaryDirectory()/family-media-cache/ 에만 저장·삭제한다.
@objc(VoiceRecorderModule)
final class VoiceRecorderModule: NSObject, AVAudioRecorderDelegate {
  private static let minDurationMs = 500
  private static let maxDurationMs = 15_000
  private static let maxFileBytes = 524_288 // 512KB
  private static let mimeType = "audio/mp4"

  private let queue = DispatchQueue(label: "com.bumojasik.app.voicerecorder")
  private var recorder: AVAudioRecorder?
  private var currentUrl: URL?
  private var startedAt: Date?
  private var stoppedDurationMs: Int?
  private var activeMaxMs: Int = VoiceRecorderModule.maxDurationMs

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }

  @objc(startRecording:resolver:rejecter:)
  func startRecording(
    _ maxDurationMs: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let requested = maxDurationMs.intValue
    let clampedMax = min(VoiceRecorderModule.maxDurationMs, max(VoiceRecorderModule.minDurationMs, requested))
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
            reject("record_start_failed", "AVAudioRecorder failed to start", nil)
            return
          }

          self.recorder = rec
          self.currentUrl = outUrl
          self.startedAt = Date()
          self.stoppedDurationMs = nil
          self.activeMaxMs = clampedMax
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
        if sizeBytes <= 0 || sizeBytes > VoiceRecorderModule.maxFileBytes {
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

    let task = URLSession.shared.downloadTask(with: req) { tempUrl, response, error in
      if let error = error {
        reject("download_failed", error.localizedDescription, error)
        return
      }
      if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
        reject("download_http_error", "HTTP \(http.statusCode)", nil)
        return
      }
      guard let tempUrl = tempUrl else {
        reject("download_empty", "Empty remote audio", nil)
        return
      }
      do {
        let attrs = try FileManager.default.attributesOfItem(atPath: tempUrl.path)
        let sizeBytes = (attrs[.size] as? NSNumber)?.intValue ?? 0
        if sizeBytes <= 0 || sizeBytes > VoiceRecorderModule.maxFileBytes {
          reject("download_invalid_size", "Remote audio empty or exceeds 512KB limit", nil)
          return
        }
        let dir = try FamilyMediaCache.cacheDirectory()
        let outUrl = dir.appendingPathComponent("play_\(UUID().uuidString).m4a")
        try FileManager.default.moveItem(at: tempUrl, to: outUrl)
        resolve(outUrl.absoluteString)
      } catch {
        reject("download_failed", error.localizedDescription, error)
      }
    }
    task.resume()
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
