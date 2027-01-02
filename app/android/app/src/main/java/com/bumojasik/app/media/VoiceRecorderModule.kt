package com.bumojasik.app.media

import android.Manifest
import android.content.pm.PackageManager
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.Executors

/**
 * B안 Phase B3-2: 1탭 15초 음성 녹음 네이티브 모듈($0, 외부 npm 의존성 0).
 * - 15초 하드캡(MAX_VOICE_DURATION_MS = 15_000), AAC-LC .m4a (audio/mp4, 24kHz mono, 32kbps ≈ 60KB/15s).
 * - RECORD_AUDIO 권한은 JS에서 녹음 버튼 첫 탭 시에만 요청하고, 네이티브에서도 사전 확인한다.
 * - 모든 임시 파일은 앱 전용 cacheDir/family-media-cache/ 에만 저장·삭제한다.
 */
class VoiceRecorderModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), LifecycleEventListener {
  override fun getName() = NAME

  private val lock = Any()
  private val ioExecutor = Executors.newSingleThreadExecutor()
  private var recorder: MediaRecorder? = null
  private var currentFile: File? = null
  private var startedAtMs: Long = 0L
  private var stoppedDurationMs: Long? = null
  private var activeMaxMs: Int = MAX_VOICE_DURATION_MS
  private var activeMaxFileBytes: Long = MAX_FILE_BYTES
  private var preserveDraftOnInterruption: Boolean = false

  init {
    context.addLifecycleEventListener(this)
  }

  @ReactMethod
  fun setPreserveDraftOnInterruption(preserve: Boolean) {
    synchronized(lock) {
      preserveDraftOnInterruption = preserve
    }
  }

  override fun onHostResume() {
    // 복귀 시 자동 재녹음하지 않는다
  }

  override fun onHostPause() {
    synchronized(lock) {
      if (recorder != null) {
        if (preserveDraftOnInterruption) {
          finalizeInterruptionLocked()
        } else {
          releaseLocked(deleteFile = true)
        }
      }
    }
  }

  override fun onHostDestroy() {
    synchronized(lock) {
      releaseLocked(deleteFile = true)
    }
  }

  @ReactMethod
  fun startRecording(maxDurationMs: Int, promise: Promise) {
    val hasPerm =
      ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    if (!hasPerm) {
      promise.reject("permission_denied", "RECORD_AUDIO permission not granted")
      return
    }
    val upperBound = if (maxDurationMs > MAX_VOICE_DURATION_MS) MAX_POSTCARD_DURATION_MS else MAX_VOICE_DURATION_MS
    val clampedMax = maxDurationMs.coerceIn(MIN_VOICE_DURATION_MS, upperBound)
    val maxBytesForSession = if (clampedMax > MAX_VOICE_DURATION_MS) MAX_POSTCARD_FILE_BYTES else MAX_FILE_BYTES
    synchronized(lock) {
      releaseLocked(deleteFile = true)
      val outFile = File(MediaCacheGuard.cacheDir(context), "voice_${UUID.randomUUID()}.m4a")
      var mr: MediaRecorder? = null
      try {
        mr =
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(context)
          else @Suppress("DEPRECATION") MediaRecorder()
        mr.setAudioSource(MediaRecorder.AudioSource.MIC)
        mr.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        mr.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        mr.setAudioChannels(1)
        mr.setAudioSamplingRate(SAMPLE_RATE_HZ)
        mr.setAudioEncodingBitRate(BIT_RATE_BPS)
        mr.setMaxDuration(clampedMax)
        mr.setMaxFileSize(maxBytesForSession)
        mr.setOutputFile(outFile.absolutePath)
        val capturedMr = mr
        mr.setOnInfoListener { _, what, _ ->
          if (
            what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED ||
              what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_FILESIZE_REACHED
          ) {
            synchronized(lock) {
              if (recorder === capturedMr) {
                val elapsed = (SystemClock.elapsedRealtime() - startedAtMs).coerceIn(0L, activeMaxMs.toLong())
                stoppedDurationMs = elapsed
                try {
                  capturedMr.stop()
                } catch (_: Exception) {
                  // max duration 도달 시 이미 정지된 기기 허용
                }
                try {
                  capturedMr.release()
                } catch (_: Exception) {
                  // 무시
                }
                recorder = null
              }
            }
          }
        }
        mr.prepare()
        mr.start()
        recorder = mr
        currentFile = outFile
        startedAtMs = SystemClock.elapsedRealtime()
        stoppedDurationMs = null
        activeMaxMs = clampedMax
        activeMaxFileBytes = maxBytesForSession
        val res =
          Arguments.createMap().apply {
            putString("uri", Uri.fromFile(outFile).toString())
            putInt("maxDurationMs", clampedMax)
          }
        promise.resolve(res)
      } catch (e: Exception) {
        if (recorder !== mr) {
          try {
            mr?.release()
          } catch (_: Exception) {
            // prepare/start 실패 시 MediaRecorder 리소스 누수 방지
          }
        }
        releaseLocked(deleteFile = true)
        outFile.delete()
        promise.reject("record_start_failed", e)
      }
    }
  }

  @ReactMethod
  fun stopRecording(promise: Promise) {
    synchronized(lock) {
      val file = currentFile
      if (file == null) {
        promise.reject("not_recording", "No active recording")
        return
      }
      val mr = recorder
      val elapsed =
        stoppedDurationMs
          ?: (SystemClock.elapsedRealtime() - startedAtMs).coerceIn(0L, activeMaxMs.toLong())
      recorder = null
      currentFile = null
      stoppedDurationMs = null
      if (mr != null) {
        try {
          mr.stop()
        } catch (e: Exception) {
          try {
            mr.release()
          } catch (_: Exception) {
            // 무시
          }
          file.delete()
          promise.reject("record_stop_failed", e)
          return
        }
        try {
          mr.release()
        } catch (_: Exception) {
          // 무시
        }
      }
      val sizeBytes = if (file.exists()) file.length() else 0L
      if (sizeBytes <= 0L || sizeBytes > activeMaxFileBytes) {
        file.delete()
        promise.reject("invalid_recording", "Recorded audio is empty or exceeds size limit")
        return
      }
      val res =
        Arguments.createMap().apply {
          putString("uri", Uri.fromFile(file).toString())
          putInt("durationMs", elapsed.toInt())
          putDouble("sizeBytes", sizeBytes.toDouble())
          putString("mimeType", MIME_TYPE)
        }
      promise.resolve(res)
    }
  }

  @ReactMethod
  fun cancelRecording(promise: Promise) {
    synchronized(lock) {
      releaseLocked(deleteFile = true)
    }
    promise.resolve(true)
  }

  @ReactMethod
  fun deleteLocalFile(uri: String, promise: Promise) {
    try {
      val target = MediaCacheGuard.resolveScopedFile(context, uri)
      if (target == null) {
        promise.reject("invalid_path", "Refused to delete path outside family-media-cache")
        return
      }
      val ok = if (target.exists()) target.delete() else true
      promise.resolve(ok)
    } catch (e: Exception) {
      promise.reject("delete_failed", e)
    }
  }

  /** 원격 Signed URL(.m4a)을 family-media-cache/ 에 임시 다운로드해 로컬 재생을 지원한다(512KB 하드캡·HTTPS 전용). */
  @ReactMethod
  fun downloadToCache(rawUrl: String, promise: Promise) {
    val trimmed = rawUrl.trim()
    if (!trimmed.startsWith("https://")) {
      promise.reject("invalid_url", "Only https URLs are allowed")
      return
    }
    ioExecutor.execute {
      var conn: HttpURLConnection? = null
      val outFile = File(MediaCacheGuard.cacheDir(context), "play_${UUID.randomUUID()}.m4a")
      try {
        conn = (URL(trimmed).openConnection() as HttpURLConnection).apply {
          connectTimeout = 10_000
          readTimeout = 15_000
          instanceFollowRedirects = false
          requestMethod = "GET"
        }
        val code = conn.responseCode
        if (code !in 200..299) {
          promise.reject("download_http_error", "HTTP $code")
          return@execute
        }
        var total = 0L
        conn.inputStream.use { input ->
          FileOutputStream(outFile).use { output ->
            val buf = ByteArray(8192)
            while (true) {
              val read = input.read(buf)
              if (read <= 0) break
              total += read
              if (total > MAX_FILE_BYTES) {
                throw IllegalStateException("Remote audio exceeds 512KB limit")
              }
              output.write(buf, 0, read)
            }
          }
        }
        if (total <= 0L) {
          outFile.delete()
          promise.reject("download_empty", "Empty remote audio")
          return@execute
        }
        promise.resolve(Uri.fromFile(outFile).toString())
      } catch (e: Exception) {
        outFile.delete()
        promise.reject("download_failed", e)
      } finally {
        conn?.disconnect()
      }
    }
  }

  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    synchronized(lock) {
      releaseLocked(deleteFile = true)
    }
    ioExecutor.shutdownNow()
    super.invalidate()
  }

  private fun finalizeInterruptionLocked() {
    val elapsed = (SystemClock.elapsedRealtime() - startedAtMs).coerceIn(0L, activeMaxMs.toLong())
    stoppedDurationMs = elapsed
    val mr = recorder
    recorder = null
    if (mr != null) {
      try {
        mr.stop()
      } catch (_: Exception) {
        // 무시
      }
      try {
        mr.release()
      } catch (_: Exception) {
        // 무시
      }
    }
  }

  private fun releaseLocked(deleteFile: Boolean) {
    val mr = recorder
    recorder = null
    if (mr != null) {
      try {
        mr.stop()
      } catch (_: Exception) {
        // 무시
      }
      try {
        mr.release()
      } catch (_: Exception) {
        // 무시
      }
    }
    val f = currentFile
    currentFile = null
    stoppedDurationMs = null
    if (deleteFile && f != null) {
      try {
        f.delete()
      } catch (_: Exception) {
        // 무시
      }
    }
  }

  companion object {
    const val NAME = "VoiceRecorderModule"
    const val MIN_VOICE_DURATION_MS = 500
    const val MAX_VOICE_DURATION_MS = 15_000
    const val MAX_POSTCARD_DURATION_MS = 60_000
    const val SAMPLE_RATE_HZ = 24_000
    const val BIT_RATE_BPS = 32_000
    const val MAX_FILE_BYTES = 524_288L // 512KB
    const val MAX_POSTCARD_FILE_BYTES = 1_048_576L // 1MB (60s 엽서)
    const val MIME_TYPE = "audio/mp4"
  }
}
