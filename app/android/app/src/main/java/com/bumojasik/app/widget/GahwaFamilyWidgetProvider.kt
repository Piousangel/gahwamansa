package com.bumojasik.app.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import com.bumojasik.app.MainActivity
import com.bumojasik.app.R
import java.io.File

/**
 * 가화만사성 4x2 홈 화면 가족 액자 위젯.
 * 부모님 폰 홈 화면에서 앱을 찾지 않고 최신 가족 사진 썸네일·캡션·목소리 듣기로 바로 진입한다.
 * v2: file://, content://, 릴리스 번들 드로어블(src_assets_stagea_*) 안전 디코딩으로 빈 위젯 0건 보증.
 */
class GahwaFamilyWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray,
  ) {
    for (appWidgetId in appWidgetIds) {
      updateAppWidget(context, appWidgetManager, appWidgetId)
    }
  }

  companion object {
    const val PREFS_NAME = "gahwa_family_widget_prefs"
    const val KEY_SENDER = "sender_label"
    const val KEY_CAPTION = "caption"
    const val KEY_DATE = "date_label"
    const val KEY_HAS_VOICE = "has_voice"
    const val KEY_PHOTO_URI = "photo_uri"
    private const val DEFAULT_BUNDLED_PHOTO_DRAWABLE = "src_assets_stagea_ginkgopark"

    fun saveSnapshotAndRefresh(
      context: Context,
      senderLabel: String,
      caption: String,
      dateLabel: String,
      hasVoice: Boolean,
      photoUri: String? = null,
    ) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs
        .edit()
        .putString(KEY_SENDER, senderLabel)
        .putString(KEY_CAPTION, caption)
        .putString(KEY_DATE, dateLabel)
        .putBoolean(KEY_HAS_VOICE, hasVoice)
        .putString(KEY_PHOTO_URI, photoUri)
        .apply()

      val manager = AppWidgetManager.getInstance(context)
      val component = ComponentName(context, GahwaFamilyWidgetProvider::class.java)
      val ids = manager.getAppWidgetIds(component)
      for (id in ids) {
        updateAppWidget(context, manager, id)
      }
    }

    internal fun extractDrawableName(photoUri: String?): String? {
      if (photoUri.isNullOrBlank()) {
        return null
      }
      val trimmed = photoUri.trim().substringBefore('?')
      val rawName =
        when {
          trimmed.startsWith("android.resource://") -> {
            val segments = Uri.parse(trimmed).pathSegments
            if (segments.size >= 2 && segments[0] == "drawable") segments[1] else null
          }
          trimmed.startsWith("src_assets_stagea_") -> trimmed
          !trimmed.contains("://") && !trimmed.contains("/") -> trimmed
          else -> null
        } ?: return null
      val withoutExt = rawName.substringBeforeLast('.')
      val normalized = withoutExt.lowercase().replace(Regex("[^a-z0-9_]"), "")
      return normalized.ifBlank { null }
    }

    private fun decodeDrawableResource(context: Context, drawableName: String, maxDim: Int): Bitmap? {
      val resId = context.resources.getIdentifier(drawableName, "drawable", context.packageName)
      if (resId == 0) {
        return null
      }
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeResource(context.resources, resId, bounds)
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
        return null
      }
      var sampleSize = 1
      while (bounds.outWidth / sampleSize > maxDim || bounds.outHeight / sampleSize > maxDim) {
        sampleSize *= 2
      }
      return try {
        BitmapFactory.decodeResource(
          context.resources,
          resId,
          BitmapFactory.Options().apply { inSampleSize = sampleSize },
        )
      } catch (_: Exception) {
        null
      }
    }

    private fun decodeSafeThumbnail(context: Context, photoUri: String?): Bitmap? {
      if (!photoUri.isNullOrBlank()) {
        // 1) 릴리스 번들 드로어블 리소스명(src_assets_stagea_*) 우선 해석
        val drawableName = extractDrawableName(photoUri)
        if (drawableName != null) {
          decodeDrawableResource(context, drawableName, 256)?.let { return it }
        }

        // 2) content:// URI 안전 스트림 디코딩
        if (photoUri.startsWith("content://")) {
          try {
            val parsed = Uri.parse(photoUri)
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(parsed)?.use {
              BitmapFactory.decodeStream(it, null, bounds)
            }
            if (bounds.outWidth > 0 && bounds.outHeight > 0) {
              var sample = 1
              while (bounds.outWidth / sample > 256 || bounds.outHeight / sample > 256) {
                sample *= 2
              }
              val bmp = context.contentResolver.openInputStream(parsed)?.use {
                BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
              }
              if (bmp != null) return bmp
            }
          } catch (_: Exception) {
            // 아래 파일·기본 드로어블 폴백으로 진행
          }
        }

        // 3) file:// 또는 절대 경로 파일 안전 디코딩
        val path =
          if (photoUri.startsWith("file://")) {
            Uri.parse(photoUri).path
          } else {
            photoUri
          }
        if (!path.isNullOrBlank()) {
          val file = File(path)
          if (file.exists() && file.isFile) {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(file.absolutePath, bounds)
            if (bounds.outWidth > 0 && bounds.outHeight > 0) {
              var sampleSize = 1
              while (bounds.outWidth / sampleSize > 256 || bounds.outHeight / sampleSize > 256) {
                sampleSize *= 2
              }
              val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
              try {
                BitmapFactory.decodeFile(file.absolutePath, decodeOpts)?.let { return it }
              } catch (_: Exception) {
                // 아래 폴백으로 진행
              }
            }
          }
        }
      }

      // 4) 기본 내장 가족 사진 드로어블 폴백 (빈 위젯 0건 보증)
      return decodeDrawableResource(context, DEFAULT_BUNDLED_PHOTO_DRAWABLE, 256)
    }

    internal fun updateAppWidget(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetId: Int,
    ) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val sender = prefs.getString(KEY_SENDER, "가화만사성 가족 액자") ?: "가화만사성 가족 액자"
      val caption =
        prefs.getString(KEY_CAPTION, "가족 사진을 기다리고 있어요")
          ?: "가족 사진을 기다리고 있어요"
      val date = prefs.getString(KEY_DATE, "오늘 가족 액자") ?: "오늘 가족 액자"
      val hasVoice = prefs.getBoolean(KEY_HAS_VOICE, false)
      val photoUri = prefs.getString(KEY_PHOTO_URI, null)

      val views = RemoteViews(context.packageName, R.layout.widget_gahwa_family)
      views.setTextViewText(R.id.widget_sender, sender)
      views.setTextViewText(R.id.widget_caption, caption)
      views.setTextViewText(R.id.widget_date, date)
      views.setTextViewText(
        R.id.widget_cta,
        if (hasVoice) "목소리 듣기" else "가족 액자 열기",
      )

      val bitmap = decodeSafeThumbnail(context, photoUri)
      views.setViewVisibility(R.id.widget_photo, View.VISIBLE)
      if (bitmap != null) {
        views.setImageViewBitmap(R.id.widget_photo, bitmap)
      } else {
        views.setImageViewResource(R.id.widget_photo, R.drawable.widget_photo_placeholder)
      }

      val openIntent =
        Intent(context, MainActivity::class.java).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
          putExtra(WidgetLaunchIntent.EXTRA_OPEN_TARGET, "living_frame")
        }
      val pendingIntent =
        PendingIntent.getActivity(
          context,
          appWidgetId,
          openIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
      views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)
      views.setOnClickPendingIntent(R.id.widget_cta, pendingIntent)

      appWidgetManager.updateAppWidget(appWidgetId, views)
    }
  }
}
