package com.bumojasik.app.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.bumojasik.app.MainActivity
import com.bumojasik.app.R

/**
 * 가화만사성 4x2 홈 화면 가족 액자 위젯.
 * 부모님 폰 홈 화면에서 앱을 찾지 않고 최신 가족 사진·캡션·목소리 듣기로 바로 진입한다.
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

    fun saveSnapshotAndRefresh(
      context: Context,
      senderLabel: String,
      caption: String,
      dateLabel: String,
      hasVoice: Boolean,
    ) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs
        .edit()
        .putString(KEY_SENDER, senderLabel)
        .putString(KEY_CAPTION, caption)
        .putString(KEY_DATE, dateLabel)
        .putBoolean(KEY_HAS_VOICE, hasVoice)
        .apply()

      val manager = AppWidgetManager.getInstance(context)
      val component = ComponentName(context, GahwaFamilyWidgetProvider::class.java)
      val ids = manager.getAppWidgetIds(component)
      for (id in ids) {
        updateAppWidget(context, manager, id)
      }
    }

    internal fun updateAppWidget(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetId: Int,
    ) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val sender = prefs.getString(KEY_SENDER, "큰딸 수진이가 보낸 사진") ?: "큰딸 수진이가 보낸 사진"
      val caption =
        prefs.getString(KEY_CAPTION, "은행나무 공원에서 할아버지와 서준이가 낙엽을 주웠어요")
          ?: "은행나무 공원에서 할아버지와 서준이가 낙엽을 주웠어요"
      val date = prefs.getString(KEY_DATE, "오늘 가족 액자") ?: "오늘 가족 액자"
      val hasVoice = prefs.getBoolean(KEY_HAS_VOICE, true)

      val views = RemoteViews(context.packageName, R.layout.widget_gahwa_family)
      views.setTextViewText(R.id.widget_sender, sender)
      views.setTextViewText(R.id.widget_caption, caption)
      views.setTextViewText(R.id.widget_date, date)
      views.setTextViewText(
        R.id.widget_cta,
        if (hasVoice) "목소리 듣기" else "가족 사진 보기",
      )

      val openIntent =
        Intent(context, MainActivity::class.java).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
          putExtra("gahwa_open_target", "living_frame")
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
