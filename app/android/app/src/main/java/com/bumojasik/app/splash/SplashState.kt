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
  // 스플래시 복사본을 뗀 화면 틀의 대기 번호(-1 = 아직). 같은 틀에서 JS 가 다시 마운트되면 동기 메서드로 묻는다(SplashModule.removedId)
  val removedAt = AtomicLong(-1L)
  // 뗌 알림을 JS 로 보내는 곳(SplashModule 이 건다). 모듈이 아직 없으면 removedAt 만 남는다
  @Volatile var onRemoved: ((Long) -> Unit)? = null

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

  // 퇴장 콜백에서 스플래시 복사본을 뗀 뒤(MainActivity). JS 는 이 알림부터 종이 덮개를 걷고 날아가기·첫 화면 모션을 시작한다(D-56).
  // 지금 틀의 번호만 적는다 — 앞 틀의 늦은 퇴장 콜백이 새 틀이 onCreate 에서 적은 '뗌' 을 옛 번호로 덮어쓰지 않게(리뷰 3차).
  // 번호 확인·적기는 begin 과 한 자물쇠, 알림은 자물쇠 밖에서
  fun removed(id: Long) {
    synchronized(this) {
      if (id != startedAt.get()) {
        return
      }
      removedAt.set(id)
    }
    onRemoved?.invoke(id)
  }
}
