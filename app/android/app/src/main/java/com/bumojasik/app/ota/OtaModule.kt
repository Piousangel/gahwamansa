package com.bumojasik.app.ota

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import java.util.concurrent.Executors

/**
 * 자체 호스팅 OTA 번들 로더 JS 브리지 모듈(외부 3P 의존성 0, 무음 백그라운드 전용).
 * [C-2] 공개키·허용 호스트·빌드 채널은 네이티브(OtaBundleManager)에 핀닝되며 JS 인자로 받지 않는다.
 */
class OtaModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName(): String = NAME

  private val ioExecutor = Executors.newSingleThreadExecutor()

  @ReactMethod
  fun getBootStatus(promise: Promise) {
    ioExecutor.execute {
      try {
        val status = OtaBundleManager.getBootStatus(context.applicationContext)
        promise.resolve(statusToMap(status))
      } catch (e: Exception) {
        promise.reject("ota_status_error", e.message ?: "Failed to read OTA status", e)
      }
    }
  }

  @ReactMethod
  fun confirmOtaBoot(promise: Promise) {
    ioExecutor.execute {
      try {
        val status = OtaBundleManager.confirmBoot(context.applicationContext)
        promise.resolve(statusToMap(status))
      } catch (e: Exception) {
        promise.reject("ota_confirm_error", e.message ?: "Failed to confirm OTA boot", e)
      }
    }
  }

  @ReactMethod
  fun stageSignedBundle(params: ReadableMap, promise: Promise) {
    ioExecutor.execute {
      try {
        val req =
          OtaBundleManager.StageRequest(
            releaseId = params.getString("releaseId") ?: "",
            manifestSeq = if (params.hasKey("manifestSeq")) params.getDouble("manifestSeq").toLong() else 0L,
            publishedAt = params.getString("publishedAt") ?: "",
            channel = params.getString("channel") ?: "",
            runtimeVersion = params.getString("runtimeVersion") ?: "",
            minRuntimeVersion = params.getString("minRuntimeVersion") ?: "",
            bundleUrl = params.getString("bundleUrl") ?: "",
            bundlePath = params.getString("bundlePath") ?: "",
            sha256 = params.getString("sha256") ?: "",
            bundleSize = if (params.hasKey("bundleSize")) params.getDouble("bundleSize").toLong() else 0L,
            signatureBase64 = params.getString("signature") ?: "",
          )
        val releaseId = OtaBundleManager.stageSignedBundle(context.applicationContext, req)
        val result =
          Arguments.createMap().apply {
            putBoolean("staged", true)
            putString("releaseId", releaseId)
          }
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("ota_stage_failed", e.message ?: "Failed to stage OTA bundle", e)
      }
    }
  }

  @ReactMethod
  fun applySignedRollback(params: ReadableMap, promise: Promise) {
    ioExecutor.execute {
      try {
        val req =
          OtaBundleManager.RollbackRequest(
            releaseId = params.getString("releaseId") ?: "",
            manifestSeq = if (params.hasKey("manifestSeq")) params.getDouble("manifestSeq").toLong() else 0L,
            publishedAt = params.getString("publishedAt") ?: "",
            channel = params.getString("channel") ?: "",
            runtimeVersion = params.getString("runtimeVersion") ?: "",
            minRuntimeVersion = params.getString("minRuntimeVersion") ?: "",
            signatureBase64 = params.getString("signature") ?: "",
          )
        val applied = OtaBundleManager.applySignedRollback(context.applicationContext, req)
        val result =
          Arguments.createMap().apply {
            putBoolean("applied", applied)
          }
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("ota_rollback_failed", e.message ?: "Failed to apply OTA rollback", e)
      }
    }
  }

  override fun invalidate() {
    ioExecutor.shutdown()
    super.invalidate()
  }

  private fun statusToMap(status: OtaBundleManager.BootStatus) =
    Arguments.createMap().apply {
      if (status.activeReleaseId != null) {
        putString("activeReleaseId", status.activeReleaseId)
      } else {
        putNull("activeReleaseId")
      }
      putString("activeState", status.activeState)
      putString("runtimeVersion", status.runtimeVersion)
      if (status.channel != null) {
        putString("channel", status.channel)
      } else {
        putNull("channel")
      }
      putString("allowedHost", status.allowedHost)
      putBoolean("otaConfigured", status.otaConfigured)
      putDouble("highestManifestSeq", status.highestManifestSeq.toDouble())
      val arr = Arguments.createArray()
      status.quarantinedReleaseIds.forEach { arr.pushString(it) }
      putArray("quarantinedReleaseIds", arr)
      putBoolean("rolledBack", status.rolledBack)
    }

  companion object {
    const val NAME = "GahwaOtaModule"
  }
}
