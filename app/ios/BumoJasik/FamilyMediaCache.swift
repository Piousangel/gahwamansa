import Foundation

/// 앱 전용 NSTemporaryDirectory()/family-media-cache/ 경로 관리 및 경로 탈출 방지 가드.
/// 상위 이동(..), 심볼릭 링크 탈출, 캐시 서브디렉터리 외부 파일 접근·삭제를 모두 거부한다.
enum FamilyMediaCache {
  static let subdirName = "family-media-cache"

  static func cacheDirectory() throws -> URL {
    let base = URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
    let dir = base.appendingPathComponent(subdirName, isDirectory: true)
    let fm = FileManager.default
    if !fm.fileExists(atPath: dir.path) {
      try fm.createDirectory(at: dir, withIntermediateDirectories: true, attributes: nil)
    }
    return dir
  }

  static func resolveScopedFile(uri rawUri: String) -> URL? {
    let trimmed = rawUri.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty || trimmed.contains("\0") || trimmed.contains("..") || trimmed.contains("\\") {
      return nil
    }
    guard trimmed.hasPrefix("file://"), let url = URL(string: trimmed), url.isFileURL else {
      return nil
    }
    guard let dir = try? cacheDirectory() else {
      return nil
    }
    let rootResolved = dir.standardizedFileURL.resolvingSymlinksInPath()
    let targetResolved = url.standardizedFileURL.resolvingSymlinksInPath()
    let rootPrefix = rootResolved.path.hasSuffix("/") ? rootResolved.path : rootResolved.path + "/"
    guard targetResolved.path.hasPrefix(rootPrefix), targetResolved.path != rootResolved.path else {
      return nil
    }
    guard targetResolved.deletingLastPathComponent().path == rootResolved.path else {
      return nil
    }
    return targetResolved
  }

  static func deleteScopedFile(uri rawUri: String) throws -> Bool {
    guard let target = resolveScopedFile(uri: rawUri) else {
      return false
    }
    let fm = FileManager.default
    if !fm.fileExists(atPath: target.path) {
      return true
    }
    var isDir: ObjCBool = false
    if fm.fileExists(atPath: target.path, isDirectory: &isDir), isDir.boolValue {
      return false
    }
    try fm.removeItem(at: target)
    return true
  }
}
