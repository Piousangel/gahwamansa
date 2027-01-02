package com.bumojasik.app.ota

import android.content.Context
import android.os.Build
import android.util.Base64
import com.bumojasik.app.BuildConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.X509EncodedKeySpec
import java.util.UUID

/**
 * Bare RN 0.88.1 자체 호스팅 경량 네이티브 서명 OTA 번들 로더 (외부 3P 의존성 0).
 *
 * 보안·안정성 불변식 (Round 2 적대적 리뷰 C-1..L-2 전량 반영):
 * 1. [C-2] 네이티브 트러스트 앵커 핀닝: 공개키(PINNED_PUBLIC_KEY_PEM), 호스트(PINNED_ALLOWED_HOST),
 *    채널(BuildConfig.APP_ENV)을 네이티브 바이너리에 고정하고 JS 브리지 인자에서 받지 않는다(미설정 시 Fail-Closed).
 * 2. [C-1] 2단계 크래시 자동 롤백: 프로세스당 실제 로드된 bootedReleaseId를 인메모리 추적하며,
 *    confirmBoot()는 오직 activeState=="pending" && pendingBootCount >= 1 && activeReleaseId==bootedReleaseId 일 때만 승격한다.
 * 3. [H-1] 경로 순회 원천 차단: RELEASE_ID_RE = ^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$ (`.`/`..` 전면 금지) + canonicalPath 경계 이중 검증.
 * 4. [H-2] 2자리/접미사 SemVer 정규화: `1.0` -> `1.0.0`, `1.0.0-staging` -> `1.0.0`.
 * 5. [H-3] 프로세스 수명주기당 1회 부팅 판정 메모이제이션(bootResolved) + 상태 영속화 실패 시 즉시 내장 번들 Fail-Closed 폴백.
 * 6. [M-1..M-3] URL 포트/userinfo/query/fragment 차단, 단일 동시 스테이징 직렬화, 다운로드 후 TOCTOU 락 재검증, 아토믹 교체,
 *    부팅 시 runtimeVersion 일치 검사 및 롤백 시 lastConfirmedReleaseId 정리.
 * 7. [L-1..L-2] 단조 증가 manifestSeq + publishedAt 서명 원문 포함(다운그레이드 재전송 차단) 및 EC P-256 커브 명시 확인.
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

  // [C-2 / P1.5b] 네이티브 바이너리 컴파일 타임 트러스트 앵커 (JS 브리지 인자 절대 불신; 미설정 시 Fail-Closed)
  // - production: 오직 ota.gahwamansasung.kr 고정 (workers.dev 혼입 시 즉시 Fail-Closed 거부)
  // - staging: BuildConfig.OTA_ALLOWED_HOST로 컴파일 타임 핀닝된 gahwa-ota-worker.<subdomain>.workers.dev만 허용
  const val PRODUCTION_ALLOWED_HOST: String = "ota.gahwamansasung.kr"
  private val STAGING_ALLOWED_HOST_RE =
    Regex("^(?:gahwa-ota-worker(?:-[a-z0-9-]+)?\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.workers\\.dev|(?:ota-staging|staging-ota)\\.gahwamansasung\\.kr)$")

  val PINNED_PUBLIC_KEY_PEM: String
    get() = BuildConfig.OTA_PUBLIC_KEY_PEM.replace("\\n", "\n").trim()

  val PINNED_ALLOWED_HOST: String
    get() = resolvePinnedAllowedHost(pinnedChannel(), BuildConfig.OTA_ALLOWED_HOST) ?: ""

  // [H-1] `.` 및 `..` 완전 차단
  private val RELEASE_ID_RE = Regex("^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
  private val SHA256_RE = Regex("^[a-f0-9]{64}$")
  private val ALLOWED_CHANNELS = setOf("staging", "production")
  private val stateLock = Any()

  @Volatile
  private var bootResolved: Boolean = false

  @Volatile
  private var cachedBootBundlePath: String? = null

  @Volatile
  private var bootedReleaseId: String? = null

  @Volatile
  private var lastBootRolledBack: Boolean = false

  private var isStaging: Boolean = false
  private var stateGeneration: Long = 0L

  data class OtaState(
    val binaryFingerprint: String,
    val runtimeVersion: String,
    val activeReleaseId: String?,
    val activeState: String, // "embedded" | "pending" | "confirmed"
    val pendingBootCount: Int,
    val lastConfirmedReleaseId: String?,
    val highestManifestSeq: Long,
    val quarantinedReleaseIds: List<String>,
  )

  data class StageRequest(
    val releaseId: String,
    val manifestSeq: Long,
    val publishedAt: String,
    val channel: String,
    val runtimeVersion: String,
    val minRuntimeVersion: String,
    val bundleUrl: String,
    val bundlePath: String,
    val sha256: String,
    val bundleSize: Long,
    val signatureBase64: String,
  )

  data class RollbackRequest(
    val releaseId: String,
    val manifestSeq: Long,
    val publishedAt: String,
    val channel: String,
    val runtimeVersion: String,
    val minRuntimeVersion: String,
    val signatureBase64: String,
  )

  data class BootStatus(
    val activeReleaseId: String?,
    val activeState: String,
    val runtimeVersion: String,
    val channel: String?,
    val allowedHost: String,
    val otaConfigured: Boolean,
    val highestManifestSeq: Long,
    val quarantinedReleaseIds: List<String>,
    val rolledBack: Boolean,
  )

  fun pinnedChannel(): String? {
    val env = BuildConfig.APP_ENV.trim().lowercase()
    return if (ALLOWED_CHANNELS.contains(env)) env else null
  }

  /**
   * [P1.5b] 채널별 컴파일 타임 호스트 핀닝 Fail-Closed 검증.
   * - production: 오직 ota.gahwamansasung.kr만 허용 (.workers.dev 혼입 차단)
   * - staging: gahwa-ota-worker*.<subdomain>.workers.dev(또는 전용 staging 도메인)만 허용
   * - 빈 문자열·스킴(http/https)·포트·경로·userinfo·공백·와일드카드 모두 즉시 거부
   */
  fun resolvePinnedAllowedHost(channel: String?, rawConfiguredHost: String?): String? {
    val normalizedChannel = channel?.trim()?.lowercase() ?: return null
    val candidate = rawConfiguredHost?.trim()?.lowercase() ?: ""
    if (candidate.isEmpty()) return null
    if (
      candidate.contains("://") ||
      candidate.contains("/") ||
      candidate.contains(":") ||
      candidate.contains("@") ||
      candidate.contains("*") ||
      candidate.any { it.isWhitespace() }
    ) {
      return null
    }
    return when (normalizedChannel) {
      "production" ->
        if (candidate == PRODUCTION_ALLOWED_HOST && !candidate.endsWith(".workers.dev")) {
          PRODUCTION_ALLOWED_HOST
        } else {
          null
        }
      "staging" ->
        if (STAGING_ALLOWED_HOST_RE.matches(candidate)) {
          candidate
        } else {
          null
        }
      else -> null
    }
  }

  fun isOtaConfigured(): Boolean {
    val pubKey = PINNED_PUBLIC_KEY_PEM
    val host = resolvePinnedAllowedHost(pinnedChannel(), BuildConfig.OTA_ALLOWED_HOST) ?: return false
    return pubKey.contains("BEGIN PUBLIC KEY") &&
      !pubKey.contains("PRIVATE KEY") &&
      host.isNotBlank() &&
      pinnedChannel() != null
  }

  fun normalizeRuntimeVersion(raw: String): String {
    val core = raw.substringBefore("-").trim()
    if (core.isEmpty()) return "1.0.0"
    val parts = core.split(".")
    return when {
      parts.size == 1 && parts[0].all { it.isDigit() } -> "${parts[0]}.0.0"
      parts.size == 2 && parts.all { it.isNotEmpty() && it.all { c -> c.isDigit() } } ->
        "${parts[0]}.${parts[1]}.0"
      parts.size >= 3 && parts.take(3).all { it.isNotEmpty() && it.all { c -> c.isDigit() } } ->
        "${parts[0]}.${parts[1]}.${parts[2]}"
      else -> core
    }
  }

  fun currentRuntimeVersion(): String = normalizeRuntimeVersion(BuildConfig.VERSION_NAME)

  fun currentBinaryFingerprint(): String = "${BuildConfig.VERSION_NAME}:${BuildConfig.VERSION_CODE}"

  fun buildCanonicalPayload(
    releaseId: String,
    manifestSeq: Long,
    publishedAt: String,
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
      "manifestSeq=$manifestSeq",
      "publishedAt=$publishedAt",
      "platform=$platform",
      "channel=$channel",
      "runtimeVersion=${normalizeRuntimeVersion(runtimeVersion)}",
      "minRuntimeVersion=${normalizeRuntimeVersion(minRuntimeVersion)}",
      "rollbackToEmbedded=$rollbackToEmbedded",
      "sha256=$sha256",
      "bundleSize=$bundleSize",
      "bundlePath=$bundlePath",
    ).joinToString("\n")

  /**
   * MainApplication.getJSBundleFile() 에서 호출한다.
   * [H-3] 프로세스 수명주기당 정확히 1회만 판정하며, 예외·저장 실패 시 안전하게 null(APK 내장 번들)로 폴백한다.
   */
  fun resolveJsBundleFilePath(context: Context): String? {
    if (BuildConfig.DEBUG) {
      return null
    }
    synchronized(stateLock) {
      if (bootResolved) {
        return cachedBootBundlePath
      }
      val resolved =
        try {
          resolveBootLocked(context)
        } catch (_: Throwable) {
          bootedReleaseId = null
          null
        }
      cachedBootBundlePath = resolved
      bootResolved = true
      return resolved
    }
  }

  private fun resolveBootLocked(context: Context): String? {
    lastBootRolledBack = false
    bootedReleaseId = null
    val fingerprint = currentBinaryFingerprint()
    val runtimeVersion = currentRuntimeVersion()
    val state = loadStateLocked(context) ?: return null

    // [M-3] Play Store 네이티브 업그레이드 또는 runtimeVersion 불일치 시 구 OTA 자동 무효화
    if (
      state.binaryFingerprint != fingerprint ||
      normalizeRuntimeVersion(state.runtimeVersion) != runtimeVersion
    ) {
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

    val bundleFile = safeReleaseBundleFile(context, activeId)
    if (bundleFile == null || !bundleFile.isFile || bundleFile.length() <= 0L) {
      return rollbackToFallbackLocked(context, state, badReleaseId = activeId)
    }

    if (state.activeState == "pending") {
      if (state.pendingBootCount >= MAX_PENDING_BOOTS) {
        // 직전 부팅에서 JS가 confirmOtaBoot()를 호출하지 못하고 크래시됨 -> 자동 격리 + 롤백
        return rollbackToFallbackLocked(context, state, badReleaseId = activeId)
      }
      val next = state.copy(pendingBootCount = state.pendingBootCount + 1)
      // [H-3] pendingBootCount 영속 저장 실패 시 pending 번들 로드 금지(내장 번들로 Fail-Closed)
      if (!saveStateLocked(context, next)) {
        return null
      }
      bootedReleaseId = activeId
      return bundleFile.absolutePath
    }

    bootedReleaseId = activeId
    return bundleFile.absolutePath
  }

  fun getBootStatus(context: Context): BootStatus {
    synchronized(stateLock) {
      val state = loadStateLocked(context) ?: emptyState(currentBinaryFingerprint(), currentRuntimeVersion())
      return BootStatus(
        activeReleaseId = state.activeReleaseId,
        activeState = state.activeState,
        runtimeVersion = currentRuntimeVersion(),
        channel = pinnedChannel(),
        allowedHost = PINNED_ALLOWED_HOST,
        otaConfigured = isOtaConfigured(),
        highestManifestSeq = state.highestManifestSeq,
        quarantinedReleaseIds = state.quarantinedReleaseIds,
        rolledBack = lastBootRolledBack,
      )
    }
  }

  /**
   * [C-1] 오직 현재 프로세스가 실제로 해당 pending 번들로 부팅했고(pendingBootCount >= 1 && bootedReleaseId == activeReleaseId)
   * JS 런타임이 정상 마운트된 경우에만 confirmed로 승격한다.
   */
  fun confirmBoot(context: Context): BootStatus {
    synchronized(stateLock) {
      val fingerprint = currentBinaryFingerprint()
      val runtimeVersion = currentRuntimeVersion()
      val state = loadStateLocked(context) ?: emptyState(fingerprint, runtimeVersion)
      val next =
        if (
          state.activeState == "pending" &&
          state.activeReleaseId != null &&
          state.pendingBootCount >= 1 &&
          state.activeReleaseId == bootedReleaseId
        ) {
          val promoted =
            state.copy(
              activeState = "confirmed",
              lastConfirmedReleaseId = state.activeReleaseId,
              pendingBootCount = 0,
            )
          if (saveStateLocked(context, promoted)) {
            pruneOldReleasesLocked(context, keepReleaseIds = setOfNotNull(promoted.activeReleaseId))
            promoted
          } else {
            state
          }
        } else {
          state
        }
      return BootStatus(
        activeReleaseId = next.activeReleaseId,
        activeState = next.activeState,
        runtimeVersion = runtimeVersion,
        channel = pinnedChannel(),
        allowedHost = PINNED_ALLOWED_HOST,
        otaConfigured = isOtaConfigured(),
        highestManifestSeq = next.highestManifestSeq,
        quarantinedReleaseIds = next.quarantinedReleaseIds,
        rolledBack = lastBootRolledBack,
      )
    }
  }

  /**
   * 서명된 OTA 번들을 네이티브 고정 공개키·호스트·채널 기준으로 검증·다운로드·아토믹 스테이징한다.
   */
  fun stageSignedBundle(context: Context, req: StageRequest): String {
    require(isOtaConfigured()) { "OTA trust anchors are not configured" }
    val expectedChannel = requireNotNull(pinnedChannel()) { "Invalid native OTA channel" }
    require(req.channel == expectedChannel) { "Channel does not match native build channel" }
    require(RELEASE_ID_RE.matches(req.releaseId)) { "Invalid releaseId" }
    require(req.manifestSeq > 0L) { "Invalid manifestSeq" }
    require(req.publishedAt.isNotBlank()) { "Invalid publishedAt" }

    val normalizedSha = req.sha256.lowercase()
    require(SHA256_RE.matches(normalizedSha)) { "Invalid sha256" }
    require(req.bundleSize in 1L..MAX_BUNDLE_BYTES) { "Invalid bundleSize" }

    val nativeRv = currentRuntimeVersion()
    require(isRuntimeVersionCompatible(nativeRv, req.minRuntimeVersion, req.runtimeVersion)) {
      "Runtime version mismatch"
    }

    // [M-1] HTTPS + 네이티브 고정 호스트 + 표준 포트(443) + userinfo/query/fragment 전면 금지 + 경로 일치 검증
    val expectedBundlePath = "/bundles/android/$expectedChannel/${req.releaseId}/$BUNDLE_FILE_NAME"
    require(req.bundlePath == expectedBundlePath) { "Bundle path does not match canonical release path" }
    val parsedUrl = validatePinnedBundleUrl(req.bundleUrl, expectedBundlePath)

    // [M-2] 단일 스테이징 직렬화 및 사전 상태 스냅샷 획득
    val startGeneration: Long
    synchronized(stateLock) {
      require(!isStaging) { "OTA staging already in progress" }
      val current = loadStateLocked(context)
      if (current != null) {
        require(!current.quarantinedReleaseIds.contains(req.releaseId)) { "Release is quarantined" }
        require(current.activeReleaseId != req.releaseId) { "Release already active" }
        require(req.manifestSeq > current.highestManifestSeq) { "Manifest sequence downgrade blocked" }
      }
      isStaging = true
      startGeneration = stateGeneration
    }

    val stagingDir = File(otaRootDir(context), STAGING_DIR_NAME).apply { mkdirs() }
    val tempFile = File(stagingDir, "${UUID.randomUUID()}.bundle.tmp")
    var conn: HttpURLConnection? = null
    try {
      // 다운로드 전 네이티브 고정 공개키로 ECDSA P-256 서명 선검증 (Fail-Closed)
      val canonical =
        buildCanonicalPayload(
          releaseId = req.releaseId,
          manifestSeq = req.manifestSeq,
          publishedAt = req.publishedAt,
          platform = "android",
          channel = expectedChannel,
          runtimeVersion = req.runtimeVersion,
          minRuntimeVersion = req.minRuntimeVersion,
          rollbackToEmbedded = false,
          sha256 = normalizedSha,
          bundleSize = req.bundleSize,
          bundlePath = expectedBundlePath,
        )
      require(verifyEcdsaP256Signature(canonical, req.signatureBase64, PINNED_PUBLIC_KEY_PEM)) {
        "Invalid ECDSA P-256 manifest signature"
      }

      // 리다이렉트 차단 + 크기 상한 + 스트리밍 SHA-256 다운로드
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

      // [M-2] 다운로드 완료 후 락 내부에서 TOCTOU 상태 재검증 + 선행 삭제 없는 아토믹 교체
      synchronized(stateLock) {
        require(stateGeneration == startGeneration) { "OTA state changed during download" }
        val fingerprint = currentBinaryFingerprint()
        val prev = loadStateLocked(context) ?: emptyState(fingerprint, nativeRv)
        require(!prev.quarantinedReleaseIds.contains(req.releaseId)) { "Release became quarantined" }
        require(prev.activeReleaseId != req.releaseId) { "Release already active" }
        require(req.manifestSeq > prev.highestManifestSeq) { "Manifest sequence superseded during download" }

        val targetFile = requireNotNull(safeReleaseBundleFile(context, req.releaseId)) { "Invalid release path" }
        targetFile.parentFile?.mkdirs()
        atomicMoveFile(tempFile, targetFile)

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
            highestManifestSeq = req.manifestSeq,
          )
        require(saveStateLocked(context, next)) { "Failed to persist OTA state" }
        stateGeneration += 1L
        pruneOldReleasesLocked(
          context,
          keepReleaseIds = setOfNotNull(next.activeReleaseId, next.lastConfirmedReleaseId, bootedReleaseId),
        )
      }
      return req.releaseId
    } finally {
      conn?.disconnect()
      if (tempFile.exists()) {
        tempFile.delete()
      }
      synchronized(stateLock) {
        isStaging = false
      }
    }
  }

  /**
   * 서명된 긴급 롤백 명령(rollbackToEmbedded=true)을 네이티브 고정 공개키로 검증 후 적용한다.
   */
  fun applySignedRollback(context: Context, req: RollbackRequest): Boolean {
    require(isOtaConfigured()) { "OTA trust anchors are not configured" }
    val expectedChannel = requireNotNull(pinnedChannel()) { "Invalid native OTA channel" }
    require(req.channel == expectedChannel) { "Channel does not match native build channel" }
    require(RELEASE_ID_RE.matches(req.releaseId)) { "Invalid releaseId" }
    require(req.manifestSeq > 0L) { "Invalid manifestSeq" }
    require(req.publishedAt.isNotBlank()) { "Invalid publishedAt" }

    val nativeRv = currentRuntimeVersion()
    require(isRuntimeVersionCompatible(nativeRv, req.minRuntimeVersion, req.runtimeVersion)) {
      "Runtime version mismatch"
    }

    val canonical =
      buildCanonicalPayload(
        releaseId = req.releaseId,
        manifestSeq = req.manifestSeq,
        publishedAt = req.publishedAt,
        platform = "android",
        channel = expectedChannel,
        runtimeVersion = req.runtimeVersion,
        minRuntimeVersion = req.minRuntimeVersion,
        rollbackToEmbedded = true,
        sha256 = "",
        bundleSize = 0L,
        bundlePath = "",
      )
    require(verifyEcdsaP256Signature(canonical, req.signatureBase64, PINNED_PUBLIC_KEY_PEM)) {
      "Invalid rollback signature"
    }

    synchronized(stateLock) {
      val fingerprint = currentBinaryFingerprint()
      val prev = loadStateLocked(context) ?: emptyState(fingerprint, nativeRv)
      require(req.manifestSeq > prev.highestManifestSeq) { "Rollback sequence downgrade blocked" }
      // [M-3] lastConfirmedReleaseId 까지 함께 초기화
      val next =
        prev.copy(
          binaryFingerprint = fingerprint,
          runtimeVersion = nativeRv,
          activeReleaseId = null,
          activeState = "embedded",
          pendingBootCount = 0,
          lastConfirmedReleaseId = null,
          highestManifestSeq = req.manifestSeq,
        )
      require(saveStateLocked(context, next)) { "Failed to persist rollback state" }
      stateGeneration += 1L
      clearAllReleasesLocked(context)
    }
    return true
  }

  /**
   * [L-2] ECDSA P-256 커브 명시 확인 + SHA256withECDSA ASN.1 DER 서명 검증.
   */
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
      val ecPub = pubKey as? ECPublicKey ?: return false
      if (ecPub.params?.order?.bitLength() != 256 || ecPub.params?.curve?.field?.fieldSize != 256) {
        return false
      }
      val verifier = Signature.getInstance("SHA256withECDSA")
      verifier.initVerify(ecPub)
      verifier.update(payload.toByteArray(Charsets.UTF_8))
      verifier.verify(sigBytes)
    } catch (_: Exception) {
      false
    }
  }

  private fun validatePinnedBundleUrl(rawUrl: String, expectedPath: String): URL {
    val pinnedHost = requireNotNull(resolvePinnedAllowedHost(pinnedChannel(), BuildConfig.OTA_ALLOWED_HOST)) {
      "Pinned OTA host is not configured"
    }
    require(rawUrl.startsWith("https://")) { "Only https bundle URLs are allowed" }
    val parsed = URL(rawUrl)
    require(parsed.protocol.equals("https", ignoreCase = true)) { "Invalid scheme" }
    require(parsed.host.equals(pinnedHost, ignoreCase = true)) { "Unpinned bundle host" }
    require(parsed.port == -1 || parsed.port == 443) { "Non-standard port blocked" }
    require(parsed.userInfo.isNullOrEmpty()) { "URL userinfo blocked" }
    require(parsed.query.isNullOrEmpty()) { "URL query blocked" }
    require(parsed.ref.isNullOrEmpty()) { "URL fragment blocked" }
    require(parsed.path == expectedPath) { "Bundle path mismatch" }
    return parsed
  }

  fun isRuntimeVersionCompatible(current: String, minRequired: String, target: String): Boolean {
    val normCurrent = normalizeRuntimeVersion(current)
    val normTarget = normalizeRuntimeVersion(target)
    if (normCurrent != normTarget) {
      return false
    }
    return compareSemver(normCurrent, minRequired) >= 0
  }

  private fun compareSemver(a: String, b: String): Int {
    val pa = normalizeRuntimeVersion(a).split(".").map { it.toIntOrNull() ?: 0 }
    val pb = normalizeRuntimeVersion(b).split(".").map { it.toIntOrNull() ?: 0 }
    val len = maxOf(pa.size, pb.size)
    for (i in 0 until len) {
      val diff = (pa.getOrElse(i) { 0 }) - (pb.getOrElse(i) { 0 })
      if (diff != 0) return diff
    }
    return 0
  }

  private fun atomicMoveFile(src: File, dst: File) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      try {
        Files.move(src.toPath(), dst.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        return
      } catch (_: Exception) {
        // fallback below
      }
    }
    if (!src.renameTo(dst)) {
      val siblingTmp = File(dst.parentFile, "${dst.name}.swap.${UUID.randomUUID()}")
      src.copyTo(siblingTmp, overwrite = true)
      src.delete()
      if (!siblingTmp.renameTo(dst)) {
        siblingTmp.delete()
        throw IllegalStateException("Atomic rename failed")
      }
    }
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
      val fallbackFile = safeReleaseBundleFile(context, fallbackId)
      if (fallbackFile != null && fallbackFile.isFile && fallbackFile.length() > 0L) {
        val restored =
          state.copy(
            activeReleaseId = fallbackId,
            activeState = "confirmed",
            pendingBootCount = 0,
            quarantinedReleaseIds = updatedQuarantine,
          )
        saveStateLocked(context, restored)
        bootedReleaseId = fallbackId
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
    bootedReleaseId = null
    return null
  }

  private fun otaRootDir(context: Context): File = File(context.filesDir, OTA_DIR_NAME)

  private fun releasesRootDir(context: Context): File = File(otaRootDir(context), RELEASES_DIR_NAME)

  // [H-1] 정규식 + canonicalPath 경계 이중 검증
  private fun safeReleaseDir(context: Context, releaseId: String): File? {
    if (!RELEASE_ID_RE.matches(releaseId)) return null
    val root = releasesRootDir(context)
    val candidate = File(root, releaseId)
    return try {
      val rootCanon = root.canonicalPath
      val candCanon = candidate.canonicalPath
      if (candCanon.startsWith(rootCanon + File.separator)) candidate else null
    } catch (_: Exception) {
      null
    }
  }

  private fun safeReleaseBundleFile(context: Context, releaseId: String): File? =
    safeReleaseDir(context, releaseId)?.let { File(it, BUNDLE_FILE_NAME) }

  private fun deleteReleaseDirLocked(context: Context, releaseId: String) {
    safeReleaseDir(context, releaseId)?.deleteRecursively()
  }

  private fun clearAllReleasesLocked(context: Context) {
    releasesRootDir(context).deleteRecursively()
  }

  private fun pruneOldReleasesLocked(context: Context, keepReleaseIds: Set<String>) {
    releasesRootDir(context).listFiles()?.forEach { child ->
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
      highestManifestSeq = 0L,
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
        highestManifestSeq = json.optLong("highestManifestSeq", 0L).coerceAtLeast(0L),
        quarantinedReleaseIds = quarantined,
      )
    } catch (_: Exception) {
      null
    }
  }

  private fun saveStateLocked(context: Context, state: OtaState): Boolean {
    return try {
      val root = otaRootDir(context).apply { mkdirs() }
      val json =
        JSONObject().apply {
          put("binaryFingerprint", state.binaryFingerprint)
          put("runtimeVersion", state.runtimeVersion)
          put("activeReleaseId", state.activeReleaseId ?: "")
          put("activeState", state.activeState)
          put("pendingBootCount", state.pendingBootCount)
          put("lastConfirmedReleaseId", state.lastConfirmedReleaseId ?: "")
          put("highestManifestSeq", state.highestManifestSeq)
          put("quarantinedReleaseIds", JSONArray(state.quarantinedReleaseIds))
        }
      val tmp = File(root, "$STATE_FILE_NAME.tmp")
      val dst = File(root, STATE_FILE_NAME)
      FileOutputStream(tmp).use { out ->
        out.write(json.toString().toByteArray(Charsets.UTF_8))
        out.fd.sync()
      }
      atomicMoveFile(tmp, dst)
      true
    } catch (_: Exception) {
      false
    }
  }
}
