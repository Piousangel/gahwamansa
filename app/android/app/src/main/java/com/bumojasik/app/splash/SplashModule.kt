package com.bumojasik.app.splash

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import android.os.SystemClock

// JS 루트가 그려지고 가운데 164 심볼 그림까지 불러와진 뒤 hide(대기 번호) 를 부른다(app/splash.ts useNativeSplashHandOff)
// → MainActivity 의 setKeepOnScreenCondition 이 풀려 스플래시가 퇴장 애니메이션 없이 바로 떨어진다.
class SplashModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = NAME

  // JS 안전장치가 네이티브 3초보다 먼저 걷도록 지금 화면 틀의 남은 시간을 알려 준다(AppRoot 마운트마다 부름).
  // 모듈 상수는 JS 인스턴스마다 한 번 읽혀, 글자 크기 변경으로 화면 틀만 다시 만들면 낡은 값이 남았다(리뷰)
  @ReactMethod(isBlockingSynchronousMethod = true)
  fun safetyLeftMs(): Double {
    val left = SplashState.SAFETY_MS - (SystemClock.uptimeMillis() - SplashState.startedAt.get())
    return left.coerceIn(0L, SplashState.SAFETY_MS).toDouble()
  }

  // 지금 화면 틀의 대기 번호(AppRoot 마운트 때 한 번 받아 hide 에 넘긴다)
  @ReactMethod(isBlockingSynchronousMethod = true)
  fun waitId(): Double = SplashState.startedAt.get().toDouble()

  @ReactMethod
  fun hide(id: Double) {
    SplashState.release(id.toLong())
  }

  // 스플래시 복사본을 뗀 화면 틀의 대기 번호(-1 = 아직). 같은 틀에서 다시 마운트된 JS 가 걷기 때 묻는다(뗌 알림은 이미 지나감)
  @ReactMethod(isBlockingSynchronousMethod = true)
  fun removedId(): Double = SplashState.removedAt.get().toDouble()

  // 뗌 알림(D-56): JS 는 hide 뒤 이 알림까지 종이 덮개를 유지한다(app/splash.ts useNativeSplashHandOff)
  private val notifyRemoved: (Long) -> Unit = { id ->
    if (reactApplicationContext.hasActiveReactInstance()) {
      reactApplicationContext.emitDeviceEvent("SplashRemoved", id.toDouble())
    }
  }

  init {
    SplashState.onRemoved = notifyRemoved
  }

  override fun invalidate() {
    if (SplashState.onRemoved === notifyRemoved) {
      SplashState.onRemoved = null
    }
    super.invalidate()
  }

  companion object {
    const val NAME = "SplashModule"
  }
}
