package com.bumojasik.app.widget

import android.content.Intent
import java.util.concurrent.atomic.AtomicReference

/**
 * 홈 위젯 탭으로 앱이 열릴 때(onCreate / onNewIntent) 전달된 gahwa_open_target 을 안전 보관한다.
 */
object WidgetLaunchIntent {
  const val EXTRA_OPEN_TARGET = "gahwa_open_target"
  private val pendingTarget = AtomicReference<String?>(null)

  fun captureFromIntent(intent: Intent?) {
    val target = intent?.getStringExtra(EXTRA_OPEN_TARGET)?.trim()
    if (!target.isNullOrEmpty()) {
      pendingTarget.set(target)
      intent.removeExtra(EXTRA_OPEN_TARGET)
    }
  }

  fun consumePendingTarget(): String? = pendingTarget.getAndSet(null)
}
