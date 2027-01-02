package com.bumojasik.app.ota

import android.content.Context
import android.util.Base64
import com.bumojasik.app.BuildConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.util.UUID

/**
 * Bare RN 0.88.1 자체 호스팅 경량 네이티브 서명 OTA 번들 로더 (외부 3P 의존성 0).
 *
 * 보안·안정성 불변식:
 * 1. Fail-Closed 서명 검증: ECDSA P-256 (SHA256withECDSA) 공개키 서명 통과 전에는 다운로드·스테이징 금지.
 * 2. Fail-Closed 무결성 검증: HTTPS 전용 · 리다이렉트 전면 차단 · 25MB 상한 · SHA-256 상수시간 비교 통과 시에만 아토믹 승격.
 * 3. 2단계 크래시 자동 롤백: pending 번들 첫 부팅 시 pendingBootCount=1 기록 -> JS가 confirmOtaBoot()를 호출하지
 *    못하고 크래시 후 재실행되면 불량 releaseId를 자동 격리(quarantined)하고 직전 정상 번들 또는 APK 내장 번들로 즉시 롤백.
 * 4. 바이너리 버전 일치 가드: Play Store 네이티브 업그레이드(binaryFingerprint 변경) 시 구 OTA 번들 자동 무효화.
 */
object OtaBundleManager {
  private const val OTA_DIR_NAME = "gahwa-ota"
  private const val RELEASES_DIR_NAME = "releases"
  private const val STAGING_DIR_NAME = "staging"
  private const val STATE_FILE_NAME = "state.json"
  private const val BUNDLE_FILE_NAME = "index.android.bundle"
  private const val CANONICAL_PREFIX = "gahwa-ota-v1"
  private const val MAX_PENDING_BOOTS = 1
  private const val MAX_QUARANTINE_ENTRIES = 20
  private const val MAX_BUNDLE_BYTES = 25L * 1024L * 1024L
  private const val CONNECT_TIMEOUT_MS = 15_000
  private const val READ_TIMEOUT_MS = 30_000

  private val RELEASE_ID_RE = Regex("^[a-zA-Z0-9._-]{1,64}$")
  private val SHA256_RE = Regex("^[a-f0-9]{64}$")
  private val stateLock = Any()

  @Volatile
  private var lastBootRolledBack: Boolean = false

  data class OtaState(
    val binaryFingerprint: String,
    val runtimeVersion: String,
    val activeReleaseId: String?,
    val activeState: String, // "embedded" | "pending" | "confirmed"
    val pendingBootCount: Int,
    val lastConfirmedReleaseId: String?,
    val quarantinedReleaseIds: List<String>,
  )

  data class StageRequest(
    val releaseId: String,
    val channel: String,
    val runtimeVersion: String,
    val minRuntimeVersion: String,
    val bundleUrl: String,
    val bundlePath: String,
    val sha256: String,
    val bundleSize: Long,
    val signatureBase64: String,
    val publicKeyPem: String,
    val allowedHost: String,
  )

  data class RollbackRequest(
    val releaseId: String,
    val channel: String,
    val runtimeVersion: String,
    val minRuntimeVersion: String,
    val signatureBase64: String,
    val publicKeyPem: String,
  )

  data class BootStatus(
    val activeReleaseId: String?,
    val activeState: String,
    val runtimeVersion: String,
    val quarantinedReleaseIds: List<String>,
    val rolledBack: Boolean,
  )

  fun currentRuntimeVersion(): String {
    val normalized = BuildConfig.VERSION_NAME.substringBefore("-").trim()
    return if (normalized.isNotEmpty()) normalized else "1.0.0"
  }

  fun currentBinaryFingerprint(): String =
    "${BuildConfig.VERSION_NAME}:${BuildConfig.VERSION_CODE}"

  fun buildCanonicalPayload(
    releaseId: String,
    platform: String,
    channel: String,
    runtimeVersion: String,
    minRuntimeVersion: String,
    rollbackToEmbedded: Boolean,
    sha256: String,
    bundleSize: Long,
    bundlePath: String,
  ): String =
    listOf(
      CANONICAL_PREFIX,
      "releaseId=$releaseId",
      "platform=$platform",
      "channel=$channel",
      "runtimeVersion=$runtimeVersion",
      "minRuntimeVersion=$minRuntimeVersion",
      "rollbackToEmbedded=$rollbackToEmbedded",
      "sha256=$sha256",
      "bundleSize=$bundleSize",
      "bundlePath=$bundlePath",
    ).joinToString("\n")

  /**
   * MainApplication.getJSBundleFile() 에서 호출한다.
   * null 반환 시 React Native DefaultReactHost가 APK 내장 assets://index.android.bundle 을 로드한다.
   */
  fun resolveJsBundleFilePath(context: Context): String? {
    if (BuildConfig.DEBUG) {
      return null
    }
    synchronized(stateLock) {
      lastBootRolledBack = false
      val fingerprint = currentBinaryFingerprint()
      val runtimeVersion = currentRuntimeVersion()
      val state = loadStateLocked(context) ?: return null

      // Play Store 네이티브 바이너리가 갱신되면 이전 OTA 번들을 즉시 무효화한다
      if (state.binaryFingerprint != fingerprint) {
        clearAllReleasesLocked(context)
        saveStateLocked(context, emptyState(fingerprint, runtimeVersion))
        return null
      }

      val activeId = state.activeReleaseId
      if (state.activeState == "embedded" || activeId == null) {
        return null
      }

      if (!RELEASE_ID_RE.matches(activeId) || state.quarantinedReleaseIds.contains(activeId)) {
        return rollbackToFallbackLocked(context, state, badReleaseId = activeId)
      }

      val bundleFile = releaseBundleFile(context, activeId)
      if (!bundleFile.isFile || bundleFile.length() <= 0L) {
        return rollbackToFallbackLocked(context, state, badReleaseId = activeId)
      }

      if (state.activeState == "pending") {
        if (state.pendingBootCount >= MAX_PENDING_BOOTS) {
          // 직전 부팅에서 JS가 confirmOtaBoot()를 호출하지 못하고 종료(크래시)됨 -> 자동 격리 + 롤백
          return rollbackToFallbackLocked(context, state, badReleaseId = activeId)
        }
        val next = state.copy(pendingBootCount = state.pendingBootCount + 1)
        saveStateLocked(context, next)
        return bundleFile.absolutePath
      }

      return bundleFile.absolutePath
    }
  }

  fun getBootStatus(context: Context): BootStatus {
    synchronized(stateLock) {
      val state = loadStateLocked(context) ?: emptyState(currentBinaryFingerprint(), currentRuntimeVersion())
      return BootStatus(
        activeReleaseId = state.activeReleaseId,
        activeState = state.activeState,
        runtimeVersion = currentRuntimeVersion(),
        quarantinedReleaseIds = state.quarantinedReleaseIds,
        rolledBack = lastBootRolledBack,
      )
    }
  }

  fun confirmBoot(context: Context): BootStatus {
    synchronized(stateLock) {
      val fingerprint = currentBinaryFingerprint()
      val runtimeVersion = currentRuntimeVersion()
      val state = loadStateLocked(context) ?: emptyState(fingerprint, runtimeVersion)
      val next =
        if (state.activeState == "pending" && state.activeReleaseId != null) {
          val promoted =
            state.copy(
              activeState = "confirmed",
              lastConfirmedReleaseId = state.activeReleaseId,
              pendingBootCount = 0,
            )
          saveStateLocked(context, promoted)
          pruneOldReleasesLocked(context, keepReleaseIds = setOfNotNull(promoted.activeReleaseId))
          promoted
        } else {
          state
        }
      return BootStatus(
        activeReleaseId = next.activeReleaseId,
        activeState = next.activeState,
        runtimeVersion = runtimeVersion,
        quarantinedReleaseIds = next.quarantinedReleaseIds,
        rolledBack = lastBootRolledBack,
      )
    }
  }

  /**
   * 서명된 OTA 번들을 검증·다운로드·해시 대조 후 다음 앱 실행용으로 아토믹 스테이징한다.
   * 실패 시 예외를 던지며 기존 실행 중인 번들과 상태는 절대 변경하지 않는다(Fail-Closed).
   */
  fun stageSignedBundle(context: Context, req: StageRequest): String {
    require(RELEASE_ID_RE.matches(req.releaseId)) { "Invalid releaseId" }
    val normalizedSha = req.sha256.lowercase()
    require(SHA256_RE.matches(normalizedSha)) { "Invalid sha256" }
    require(req.bundleSize in 1L..MAX_BUNDLE_BYTES) { "Invalid bundleSize" }
    require(req.publicKeyPem.contains("BEGIN PUBLIC KEY")) { "Missing public key" }

    val nativeRv = currentRuntimeVersion()
    require(isRuntimeVersionCompatible(nativeRv, req.minRuntimeVersion, req.runtimeVersion)) {
      "Runtime version mismatch"
    }

    // 1. HTTPS + 호스트 고정 + 경로 일치 검증
    require(req.bundleUrl.startsWith("https://")) { "Only https bundle URLs are allowed" }
    val parsedUrl = URL(req.bundleUrl)
    require(req.allowedHost.isNotBlank() && parsedUrl.host.equals(req.allowedHost, ignoreCase = true)) {
      "Bundle host does not match pinned OTA host"
    }
    require(parsedUrl.path == req.bundlePath) { "Bundle path mismatch" }

    // 2. 이미 활성/격리된 릴리스 사전 차단
    synchronized(stateLock) {
      val current = loadStateLocked(context)
      if (current != null) {
        require(!current.quarantinedReleaseIds.contains(req.releaseId)) { "Release is quarantined" }
        require(current.activeReleaseId != req.releaseId) { "Release already active" }
      }
    }

    // 3. 다운로드 전 ECDSA P-256 (SHA256withECDSA) 서명 선검증 (Fail-Closed)
    val canonical =
      buildCanonicalPayload(
        releaseId = req.releaseId,
        platform = "android",
        channel = req.channel,
        runtimeVersion = req.runtimeVersion,
        minRuntimeVersion = req.minRuntimeVersion,
        rollbackToEmbedded = false,
        sha256 = normalizedSha,
        bundleSize = req.bundleSize,
        bundlePath = req.bundlePath,
      )
    require(verifyEcdsaP256Signature(canonical, req.signatureBase64, req.publicKeyPem)) {
      "Invalid ECDSA P-256 manifest signature"
    }

    // 4. 리다이렉트 차단 + 크기 상한 + 스트리밍 SHA-256 다운로드
    val stagingDir = File(otaRootDir(context), STAGING_DIR_NAME).apply { mkdirs() }
    val tempFile = File(stagingDir, "${UUID.randomUUID()}.bundle.tmp")
    var conn: HttpURLConnection? = null
    try {
      conn = (parsedUrl.openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        instanceFollowRedirects = false
        connectTimeout = CONNECT_TIMEOUT_MS
        readTimeout = READ_TIMEOUT_MS
        useCaches = false
      }
      val status = conn.responseCode
      require(status == HttpURLConnection.HTTP_OK) { "Unexpected HTTP status: $status" }

      val contentLength = conn.contentLengthLong
      if (contentLength > MAX_BUNDLE_BYTES) {
        throw IllegalStateException("Bundle exceeds maximum allowed size")
      }

      val digest = MessageDigest.getInstance("SHA-256")
      var totalBytes = 0L
      conn.inputStream.use { input ->
        FileOutputStream(tempFile).use { output ->
          val buffer = ByteArray(16 * 1024)
          while (true) {
            val read = input.read(buffer)
            if (read <= 0) break
            totalBytes += read
            if (totalBytes > MAX_BUNDLE_BYTES) {
              throw IllegalStateException("Downloaded bundle exceeds maximum allowed size")
            }
            digest.update(buffer, 0, read)
            output.write(buffer, 0, read)
          }
          output.fd.sync()
        }
      }

      require(totalBytes == req.bundleSize) { "Downloaded bundle size mismatch" }
      val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
      require(
        MessageDigest.isEqual(
          actualSha.toByteArray(Charsets.US_ASCII),
          normalizedSha.toByteArray(Charsets.US_ASCII),
        ),
      ) { "SHA-256 digest mismatch" }

      // 5. 아토믹 파일 배치 및 pending 상태 전이
      synchronized(stateLock) {
        val targetFile = releaseBundleFile(context, req.releaseId)
        targetFile.parentFile?.mkdirs()
        if (targetFile.exists()) {
          targetFile.delete()
        }
        val moved = tempFile.renameTo(targetFile)
        if (!moved) {
          tempFile.copyTo(targetFile, overwrite = true)
          tempFile.delete()
        }

        val fingerprint = currentBinaryFingerprint()
        val prev = loadStateLocked(context) ?: emptyState(fingerprint, nativeRv)
        val preservedConfirmed =
          if (prev.activeState == "confirmed" && prev.activeReleaseId != null) {
            prev.activeReleaseId
          } else {
            prev.lastConfirmedReleaseId
          }
        val next =
          prev.copy(
            binaryFingerprint = fingerprint,
            runtimeVersion = nativeRv,
            activeReleaseId = req.releaseId,
            activeState = "pending",
            pendingBootCount = 0,
            lastConfirmedReleaseId = preservedConfirmed,
          )
        saveStateLocked(context, next)
        pruneOldReleasesLocked(
          context,
          keepReleaseIds = setOfNotNull(next.activeReleaseId, next.lastConfirmedReleaseId),
        )
      }
      return req.releaseId
    } finally {
      conn?.disconnect()
      if (tempFile.exists()) {
        tempFile.delete()
      }
    }
  }

  /**
   * 서명된 긴급 롤백 명령(rollbackToEmbedded=true)을 검증 후 다음 부팅부터 임베디드 번들로 복귀시킨다.
   */
  fun applySignedRollback(context: Context, req: RollbackRequest): Boolean {
    require(RELEASE_ID_RE.matches(req.releaseId)) { "Invalid releaseId" }
    require(req.publicKeyPem.contains("BEGIN PUBLIC KEY")) { "Missing public key" }
    val nativeRv = currentRuntimeVersion()
    require(isRuntimeVersionCompatible(nativeRv, req.minRuntimeVersion, req.runtimeVersion)) {
      "Runtime version mismatch"
    }

    val canonical =
      buildCanonicalPayload(
        releaseId = req.releaseId,
        platform = "android",
        channel = req.channel,
        runtimeVersion = req.runtimeVersion,
        minRuntimeVersion = req.minRuntimeVersion,
        rollbackToEmbedded = true,
        sha256 = "",
        bundleSize = 0L,
        bundlePath = "",
      )
    require(verifyEcdsaP256Signature(canonical, req.signatureBase64, req.publicKeyPem)) {
      "Invalid rollback signature"
    }

    synchronized(stateLock) {
      val fingerprint = currentBinaryFingerprint()
      val prev = loadStateLocked(context) ?: emptyState(fingerprint, nativeRv)
      val next =
        prev.copy(
          binaryFingerprint = fingerprint,
          runtimeVersion = nativeRv,
          activeReleaseId = null,
          activeState = "embedded",
          pendingBootCount = 0,
        )
      saveStateLocked(context, next)
      clearAllReleasesLocked(context)
    }
    return true
  }

  fun verifyEcdsaP256Signature(payload: String, signatureBase64: String, publicKeyPem: String): Boolean {
    return try {
      val cleanPem =
        publicKeyPem
          .replace("-----BEGIN PUBLIC KEY-----", "")
          .replace("-----END PUBLIC KEY-----", "")
          .replace("\\s".toRegex(), "")
      if (cleanPem.isEmpty() || signatureBase64.isBlank()) {
        return false
      }
      val keyBytes = Base64.decode(cleanPem, Base64.DEFAULT)
      val sigBytes = Base64.decode(signatureBase64.trim(), Base64.DEFAULT)
      val pubKey = KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(keyBytes))
      val verifier = Signature.getInstance("SHA256withECDSA")
      verifier.initVerify(pubKey)
      verifier.update(payload.toByteArray(Charsets.UTF_8))
      verifier.verify(sigBytes)
    } catch (_: Exception) {
      false
    }
  }

  fun isRuntimeVersionCompatible(current: String, minRequired: String, target: String): Boolean {
    if (current.trim() != target.trim()) {
      return false
    }
    return compareSemver(current, minRequired) >= 0
  }

  private fun compareSemver(a: String, b: String): Int {
    val pa = a.substringBefore("-").split(".").map { it.toIntOrNull() ?: 0 }
    val pb = b.substringBefore("-").split(".").map { it.toIntOrNull() ?: 0 }
    val len = maxOf(pa.size, pb.size)
    for (i in 0 until len) {
      val diff = (pa.getOrElse(i) { 0 }) - (pb.getOrElse(i) { 0 })
      if (diff != 0) return diff
    }
    return 0
  }

  private fun rollbackToFallbackLocked(context: Context, state: OtaState, badReleaseId: String): String? {
    lastBootRolledBack = true
    deleteReleaseDirLocked(context, badReleaseId)
    val updatedQuarantine = (state.quarantinedReleaseIds + badReleaseId).distinct().takeLast(MAX_QUARANTINE_ENTRIES)

    val fallbackId = state.lastConfirmedReleaseId
    if (
      fallbackId != null &&
      fallbackId != badReleaseId &&
      RELEASE_ID_RE.matches(fallbackId) &&
      !updatedQuarantine.contains(fallbackId)
    ) {
      val fallbackFile = releaseBundleFile(context, fallbackId)
      if (fallbackFile.isFile && fallbackFile.length() > 0L) {
        val restored =
          state.copy(
            activeReleaseId = fallbackId,
            activeState = "confirmed",
            pendingBootCount = 0,
            quarantinedReleaseIds = updatedQuarantine,
          )
        saveStateLocked(context, restored)
        return fallbackFile.absolutePath
      }
    }

    val embedded =
      state.copy(
        activeReleaseId = null,
        activeState = "embedded",
        pendingBootCount = 0,
        lastConfirmedReleaseId = null,
        quarantinedReleaseIds = updatedQuarantine,
      )
    saveStateLocked(context, embedded)
    return null
  }

  private fun otaRootDir(context: Context): File = File(context.filesDir, OTA_DIR_NAME)

  private fun releaseDir(context: Context, releaseId: String): File =
    File(File(otaRootDir(context), RELEASES_DIR_NAME), releaseId)

  private fun releaseBundleFile(context: Context, releaseId: String): File =
    File(releaseDir(context, releaseId), BUNDLE_FILE_NAME)

  private fun deleteReleaseDirLocked(context: Context, releaseId: String) {
    if (!RELEASE_ID_RE.matches(releaseId)) return
    releaseDir(context, releaseId).deleteRecursively()
  }

  private fun clearAllReleasesLocked(context: Context) {
    File(otaRootDir(context), RELEASES_DIR_NAME).deleteRecursively()
  }

  private fun pruneOldReleasesLocked(context: Context, keepReleaseIds: Set<String>) {
    val dir = File(otaRootDir(context), RELEASES_DIR_NAME)
    dir.listFiles()?.forEach { child ->
      if (child.isDirectory && !keepReleaseIds.contains(child.name)) {
        child.deleteRecursively()
      }
    }
  }

  private fun emptyState(fingerprint: String, runtimeVersion: String) =
    OtaState(
      binaryFingerprint = fingerprint,
      runtimeVersion = runtimeVersion,
      activeReleaseId = null,
      activeState = "embedded",
      pendingBootCount = 0,
      lastConfirmedReleaseId = null,
      quarantinedReleaseIds = emptyList(),
    )

  private fun loadStateLocked(context: Context): OtaState? {
    val file = File(otaRootDir(context), STATE_FILE_NAME)
    if (!file.isFile) return null
    return try {
      val json = JSONObject(file.readText(Charsets.UTF_8))
      val quarantinedArr = json.optJSONArray("quarantinedReleaseIds") ?: JSONArray()
      val quarantined = buildList {
        for (i in 0 until quarantinedArr.length()) {
          val id = quarantinedArr.optString(i, "")
          if (RELEASE_ID_RE.matches(id)) add(id)
        }
      }
      OtaState(
        binaryFingerprint = json.optString("binaryFingerprint", ""),
        runtimeVersion = json.optString("runtimeVersion", ""),
        activeReleaseId = json.optString("activeReleaseId", "").ifEmpty { null },
        activeState = json.optString("activeState", "embedded"),
        pendingBootCount = json.optInt("pendingBootCount", 0).coerceAtLeast(0),
        lastConfirmedReleaseId = json.optString("lastConfirmedReleaseId", "").ifEmpty { null },
        quarantinedReleaseIds = quarantined,
      )
    } catch (_: Exception) {
      null
    }
  }

  private fun saveStateLocked(context: Context, state: OtaState) {
    val root = otaRootDir(context).apply { mkdirs() }
    val json =
      JSONObject().apply {
        put("binaryFingerprint", state.binaryFingerprint)
        put("runtimeVersion", state.runtimeVersion)
        put("activeReleaseId", state.activeReleaseId ?: "")
        put("activeState", state.activeState)
        put("pendingBootCount", state.pendingBootCount)
        put("lastConfirmedReleaseId", state.lastConfirmedReleaseId ?: "")
        put("quarantinedReleaseIds", JSONArray(state.quarantinedReleaseIds))
      }
    val tmp = File(root, "$STATE_FILE_NAME.tmp")
    val dst = File(root, STATE_FILE_NAME)
    FileOutputStream(tmp).use { out ->
      out.write(json.toString().toByteArray(Charsets.UTF_8))
      out.fd.sync()
    }
    if (!tmp.renameTo(dst)) {
      tmp.copyTo(dst, overwrite = true)
      tmp.delete()
    }
  }
}
