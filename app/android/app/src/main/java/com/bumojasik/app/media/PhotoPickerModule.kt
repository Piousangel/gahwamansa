package com.bumojasik.app.media

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.os.ext.SdkExtensions
import android.provider.MediaStore
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * B안 Phase B3-2: 저장소 권한 0개 Android System Photo Picker 경량 브릿지($0, 외부 npm 의존성 0).
 * - Android 11+(R ext >= 2) / 13+: MediaStore.ACTION_PICK_IMAGES 사용(저장소 권한 0).
 * - 구버전(API 24~30): ACTION_GET_CONTENT(SAF, 저장소 권한 0).
 * - 선택된 1장을 긴 변 최대 1080px로 축소 후 새 Bitmap으로 JPEG 80%(목표 <=300KB, 하드캡 <=512KB) 재인코딩해
 *   EXIF/GPS/기기 메타데이터를 0바이트로 완전 스트립한다.
 */
class PhotoPickerModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = NAME

  private val ioExecutor = Executors.newSingleThreadExecutor()
  private val pendingPromise = AtomicReference<Promise?>(null)

  private val activityListener =
    object : BaseActivityEventListener() {
      override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQUEST_PICK_PHOTO) return
        val promise = pendingPromise.getAndSet(null) ?: return
        if (resultCode != Activity.RESULT_OK || data?.data == null) {
          promise.resolve(null)
          return
        }
        val sourceUri = data.data!!
        ioExecutor.execute { processPickedPhoto(sourceUri, promise) }
      }
    }

  init {
    context.addActivityEventListener(activityListener)
  }

  @ReactMethod
  fun pickPhoto(promise: Promise) {
    val activity = context.currentActivity
    if (activity == null) {
      promise.reject("no_activity", "No current activity")
      return
    }
    if (!pendingPromise.compareAndSet(null, promise)) {
      promise.reject("picker_busy", "Photo picker already open")
      return
    }
    try {
      val useSystemPicker =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ||
          (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            SdkExtensions.getExtensionVersion(Build.VERSION_CODES.R) >= 2)
      val intent =
        if (useSystemPicker) {
          Intent(MediaStore.ACTION_PICK_IMAGES).apply { type = "image/*" }
        } else {
          Intent(Intent.ACTION_GET_CONTENT).apply {
            type = "image/*"
            addCategory(Intent.CATEGORY_OPENABLE)
          }
        }
      activity.startActivityForResult(intent, REQUEST_PICK_PHOTO)
    } catch (e: Exception) {
      pendingPromise.compareAndSet(promise, null)
      promise.reject("picker_launch_failed", e)
    }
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

  private fun processPickedPhoto(sourceUri: Uri, promise: Promise) {
    var decoded: Bitmap? = null
    var upright: Bitmap? = null
    var scaled: Bitmap? = null
    try {
      val resolver = context.contentResolver
      // 1) 원본 크기만 먼저 읽어 OOM 방지 inSampleSize 계산
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      resolver.openInputStream(sourceUri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
        promise.reject("decode_failed", "Could not read image dimensions")
        return
      }
      val sampleSize = computeInSampleSize(bounds.outWidth, bounds.outHeight, MAX_LONG_EDGE)
      val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
      decoded = resolver.openInputStream(sourceUri)?.use { BitmapFactory.decodeStream(it, null, decodeOpts) }
      if (decoded == null) {
        promise.reject("decode_failed", "Could not decode image")
        return
      }

      // 2) 회전 방향만 읽어 바로 세운 뒤, 새 Bitmap 재인코딩으로 EXIF/GPS/기기 메타데이터 100% 스트립
      val orientation = readExifOrientation(sourceUri)
      upright = applyOrientation(decoded, orientation)
      if (upright !== decoded) {
        decoded.recycle()
        decoded = null
      }

      scaled = scaleDownIfNeeded(upright, MAX_LONG_EDGE)
      if (scaled !== upright) {
        upright.recycle()
        upright = null
      }

      // 3) JPEG 80% 목표 <=300KB, 하드캡 <=512KB
      val encoded = compressWithinBudget(scaled)
      if (encoded == null) {
        promise.reject("image_too_large", "Image exceeds 512KB limit after compression")
        return
      }
      val outFile = File(MediaCacheGuard.cacheDir(context), "photo_${UUID.randomUUID()}.jpg")
      FileOutputStream(outFile).use { it.write(encoded.bytes) }

      val res =
        Arguments.createMap().apply {
          putString("uri", Uri.fromFile(outFile).toString())
          putInt("width", encoded.width)
          putInt("height", encoded.height)
          putDouble("sizeBytes", encoded.bytes.size.toDouble())
          putString("mimeType", MIME_TYPE)
        }
      promise.resolve(res)
    } catch (e: Exception) {
      promise.reject("photo_process_failed", e)
    } finally {
      decoded?.recycle()
      upright?.recycle()
      scaled?.recycle()
    }
  }

  private data class EncodedPhoto(val bytes: ByteArray, val width: Int, val height: Int)

  private fun compressWithinBudget(source: Bitmap): EncodedPhoto? {
    val qualities = intArrayOf(80, 72, 64, 56, 48)
    var current = source
    var ownsCurrent = false
    try {
      for (attempt in 0..1) {
        var bestUnderHardCap: ByteArray? = null
        for (q in qualities) {
          val baos = ByteArrayOutputStream()
          current.compress(Bitmap.CompressFormat.JPEG, q, baos)
          val bytes = baos.toByteArray()
          if (bytes.size <= TARGET_MAX_BYTES) {
            return EncodedPhoto(bytes, current.width, current.height)
          }
          if (bytes.size <= HARD_MAX_BYTES && bestUnderHardCap == null) {
            bestUnderHardCap = bytes
          }
        }
        if (bestUnderHardCap != null) {
          return EncodedPhoto(bestUnderHardCap, current.width, current.height)
        }
        if (attempt == 0) {
          val next = scaleDownIfNeeded(current, FALLBACK_LONG_EDGE)
          if (next === current) break
          if (ownsCurrent) current.recycle()
          current = next
          ownsCurrent = true
        }
      }
      return null
    } finally {
      if (ownsCurrent) current.recycle()
    }
  }

  private fun readExifOrientation(uri: Uri): Int {
    return try {
      context.contentResolver.openInputStream(uri)?.use { stream ->
        ExifInterface(stream).getAttributeInt(
          ExifInterface.TAG_ORIENTATION,
          ExifInterface.ORIENTATION_NORMAL,
        )
      } ?: ExifInterface.ORIENTATION_NORMAL
    } catch (_: Exception) {
      ExifInterface.ORIENTATION_NORMAL
    }
  }

  private fun applyOrientation(bitmap: Bitmap, orientation: Int): Bitmap {
    val matrix = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.preScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.preScale(1f, -1f)
      ExifInterface.ORIENTATION_TRANSPOSE -> {
        matrix.postRotate(90f)
        matrix.postScale(-1f, 1f)
      }
      ExifInterface.ORIENTATION_TRANSVERSE -> {
        matrix.postRotate(270f)
        matrix.postScale(-1f, 1f)
      }
      else -> return bitmap
    }
    return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
  }

  private fun scaleDownIfNeeded(bitmap: Bitmap, maxEdge: Int): Bitmap {
    val longEdge = max(bitmap.width, bitmap.height)
    if (longEdge <= maxEdge) return bitmap
    val ratio = maxEdge.toFloat() / longEdge.toFloat()
    val w = max(1, (bitmap.width * ratio).roundToInt())
    val h = max(1, (bitmap.height * ratio).roundToInt())
    return Bitmap.createScaledBitmap(bitmap, w, h, true)
  }

  private fun computeInSampleSize(width: Int, height: Int, maxEdge: Int): Int {
    var sample = 1
    var halfW = width / 2
    var halfH = height / 2
    while (max(halfW, halfH) / sample >= maxEdge) {
      sample *= 2
    }
    return sample
  }

  override fun invalidate() {
    context.removeActivityEventListener(activityListener)
    pendingPromise.set(null)
    ioExecutor.shutdownNow()
    super.invalidate()
  }

  companion object {
    const val NAME = "PhotoPickerModule"
    private const val REQUEST_PICK_PHOTO = 41073
    const val MAX_LONG_EDGE = 1080
    private const val FALLBACK_LONG_EDGE = 800
    const val TARGET_MAX_BYTES = 307_200 // 300KB
    const val HARD_MAX_BYTES = 524_288 // 512KB
    const val MIME_TYPE = "image/jpeg"
  }
}
