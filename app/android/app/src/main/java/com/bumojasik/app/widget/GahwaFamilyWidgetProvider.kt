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
 * - 로컬 파일 및 릴리스 번들 드로어블(src_assets_hybrid_* / src_assets_stagea_*)을 안전 디코딩한다.
 * - BitmapFactory.Options(inScaled = false)로 고밀도 기기 OOM을 방지한다(Red-Team M-1).
 * - 사진 URI가 비어 있거나 파일이 없을 때 기본 번들 가족 사진으로 폴백한다.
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

    private val DEFAULT_BUNDLED_DRAWABLES = arrayOf(
      "src_assets_hybrid_photoseochonfilm",
      "src_assets_hybrid_phototangerinefilm",
      "src_assets_stagea_ginkgopark",
    )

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

    private fun extractDrawableName(photoUri: String): String? {
      val trimmed = photoUri.trim()
      if (trimmed.startsWith("src_assets_hybrid_") || trimmed.startsWith("src_assets_stagea_")) {
        return trimmed.substringBefore(".")
      }
      val normalized = trimmed.substringAfterLast('/').substringBefore('?').substringBefore('.')
      if (normalized.startsWith("src_assets_hybrid_") || normalized.startsWith("src_assets_stagea_")) {
        return normalized
      }
      return null
    }

    private fun decodeBundledDrawable(context: Context, drawableName: String, maxDim: Int): Bitmap? {
      val resId = context.resources.getIdentifier(drawableName, "drawable", context.packageName)
      if (resId == 0) {
        return null
      }
      val bounds = BitmapFactory.Options().apply {
        inJustDecodeBounds = true
        inScaled = false
      }
      BitmapFactory.decodeResource(context.resources, resId, bounds)
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
        return null
      }
      var sampleSize = 1
      while (bounds.outWidth / sampleSize > maxDim || bounds.outHeight / sampleSize > maxDim) {
        sampleSize *= 2
      }
      val decodeOpts = BitmapFactory.Options().apply {
        inSampleSize = sampleSize
        inScaled = false
      }
      return try {
        BitmapFactory.decodeResource(context.resources, resId, decodeOpts)
      } catch (_: Exception) {
        null
      }
    }

    private fun decodeSafeThumbnail(context: Context, photoUri: String?): Bitmap? {
      if (!photoUri.isNullOrBlank()) {
        val drawableName = extractDrawableName(photoUri)
        if (drawableName != null) {
          decodeBundledDrawable(context, drawableName, 256)?.let { return it }
        }
        val path =
          if (photoUri.startsWith("file://")) {
            Uri.parse(photoUri).path
          } else {
            photoUri
          }
        if (!path.isNullOrBlank()) {
          val file = File(path)
          if (file.exists() && file.isFile) {
            val bounds = BitmapFactory.Options().apply {
              inJustDecodeBounds = true
              inScaled = false
            }
            BitmapFactory.decodeFile(file.absolutePath, bounds)
            if (bounds.outWidth > 0 && bounds.outHeight > 0) {
              var sampleSize = 1
              while (bounds.outWidth / sampleSize > 256 || bounds.outHeight / sampleSize > 256) {
                sampleSize *= 2
              }
              val decodeOpts = BitmapFactory.Options().apply {
                inSampleSize = sampleSize
                inScaled = false
              }
              try {
                BitmapFactory.decodeFile(file.absolutePath, decodeOpts)?.let { return it }
              } catch (_: Exception) {
                // 기본 사진 폴백으로 진행
              }
            }
          }
        }
      }

      for (fallbackDrawable in DEFAULT_BUNDLED_DRAWABLES) {
        decodeBundledDrawable(context, fallbackDrawable, 256)?.let { return it }
      }
      return null
    }

    internal fun updateAppWidget(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetId: Int,
    ) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val sender = prefs.getString(KEY_SENDER, "가화만사성 가족 액자") ?: "가화만사성 가족 액자"
      val caption =
        prefs.getString(KEY_CAPTION, "서촌 돌담길, 어머니와 나란히 걸은 오후")
          ?: "서촌 돌담길, 어머니와 나란히 걸은 오후"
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
