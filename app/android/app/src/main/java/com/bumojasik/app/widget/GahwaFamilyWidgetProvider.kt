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
    private const val PREFS_NAME = "gahwa_family_widget_prefs"
    private const val KEY_SENDER = "sender_label"
    private const val KEY_CAPTION = "caption"
    private const val KEY_DATE = "date_label"
    private const val KEY_HAS_VOICE = "has_voice"
    private const val KEY_PHOTO_URI = "photo_uri"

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

    private fun decodeSafeThumbnail(photoUri: String?): Bitmap? {
      if (photoUri.isNullOrBlank()) {
        return null
      }
      val path =
        if (photoUri.startsWith("file://")) {
          Uri.parse(photoUri).path
        } else {
          photoUri
        } ?: return null
      val file = File(path)
      if (!file.exists() || !file.isFile) {
        return null
      }
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(file.absolutePath, bounds)
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
        return null
      }
      var sampleSize = 1
      while (bounds.outWidth / sampleSize > 256 || bounds.outHeight / sampleSize > 256) {
        sampleSize *= 2
      }
      val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
      return try {
        BitmapFactory.decodeFile(file.absolutePath, decodeOpts)
      } catch (_: Exception) {
        null
      }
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

      val bitmap = decodeSafeThumbnail(photoUri)
      if (bitmap != null) {
        views.setViewVisibility(R.id.widget_photo, View.VISIBLE)
        views.setImageViewBitmap(R.id.widget_photo, bitmap)
      } else {
        views.setViewVisibility(R.id.widget_photo, View.GONE)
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
