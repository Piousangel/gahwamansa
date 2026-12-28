package com.bumojasik.app.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * RN 브릿지: app/src/native/familyWidget.ts 와 1:1 연결되는 4x2 홈 위젯 · 탁상 액자 네이티브 모듈.
 */
class GahwaFamilyWidgetModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "GahwaFamilyWidget"

  @ReactMethod
  fun updateWidgetSnapshot(
    senderLabel: String,
    caption: String,
    dateLabel: String,
    hasVoice: Boolean,
    photoUri: String?,
    promise: Promise,
  ) {
    try {
      GahwaFamilyWidgetProvider.saveSnapshotAndRefresh(
        context = reactContext,
        senderLabel = senderLabel,
        caption = caption,
        dateLabel = dateLabel,
        hasVoice = hasVoice,
        photoUri = photoUri,
      )
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("widget_update_failed", e.message, e)
    }
  }

  @ReactMethod
  fun requestPinWidget(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        promise.resolve(false)
        return
      }
      val manager = AppWidgetManager.getInstance(reactContext)
      if (!manager.isRequestPinAppWidgetSupported) {
        promise.resolve(false)
        return
      }
      val provider = ComponentName(reactContext, GahwaFamilyWidgetProvider::class.java)
      val requested = manager.requestPinAppWidget(provider, null, null)
      promise.resolve(requested)
    } catch (e: Exception) {
      promise.reject("widget_pin_failed", e.message, e)
    }
  }

  @ReactMethod
  fun openDreamSettings(promise: Promise) {
    try {
      val intent =
        Intent(Settings.ACTION_DREAM_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun consumeInitialTarget(promise: Promise) {
    promise.resolve(WidgetLaunchIntent.consumePendingTarget())
  }
}
