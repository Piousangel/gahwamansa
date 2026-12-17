package com.bumojasik.app.splash

import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

// 시스템 스플래시를 언제 걷을지. JS 가 넘겨받을 준비가 되면(SplashModule.hide) 또는 3초 안전장치가 지나면 true(MainActivity 가 틀마다 begin 으로 다시 false).
object SplashState {
  val ready = AtomicBoolean(false)
  // 지금 화면 틀이 대기를 건 때(SystemClock.uptimeMillis) = 대기 번호. JS 가 남은 안전 시간을 알고(SplashModule.safetyLeftMs),
  // 마운트 때 받은 번호로 hide 한다(SplashModule.waitId)
  val startedAt = AtomicLong(0L)
  const val SAFETY_MS = 3000L

  // 새 화면 틀의 대기를 건다(MainActivity.onCreate)
  @Synchronized
  fun begin(now: Long) {
    startedAt.set(now)
    ready.set(false)
  }

  // JS 가 넘겨받을 준비가 됐다. 옛 화면 틀 JS 의 늦은 hide(글자 크기 변경 직후)는 번호가 달라 무시한다.
  // begin 과 한 자물쇠라 '번호 확인 → 새 대기 → 걷기' 로 끼어들지 못한다
  @Synchronized
  fun release(id: Long) {
    if (id == startedAt.get()) {
      ready.set(true)
    }
  }
}
