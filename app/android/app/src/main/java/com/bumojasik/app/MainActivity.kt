package com.bumojasik.app

import android.content.Intent
import android.graphics.Color
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import com.bumojasik.app.invite.InviteIntent
import com.bumojasik.app.widget.WidgetLaunchIntent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.bumojasik.app.splash.SplashState
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "BumoJasik"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  // 3초 안전장치는 화면 틀(액티비티)마다 걸고, 틀이 없어지면 취소한다. ready 는 프로세스 전역이라, 남은 앞 틀의 것이
  // 글자 크기 변경으로 다시 만든 새 틀의 대기를 일찍 풀었다(리뷰). 바로 떼기라 일찍 풀리면 빈 화면이 보인다
  private val splashHandler = Handler(Looper.getMainLooper())
  // 이 화면 틀의 대기 번호. 안전장치도 이 번호로만 푼다 — onDestroy 가 다음 틀의 onCreate 보다 늦게 와도(Android 11 이하에서
  // 뒤로 가기로 끝낸 직후 다시 열기) 앞 틀의 안전장치가 새 틀의 대기를 풀지 않게(리뷰)
  private var splashWaitId = 0L
  private val splashSafety = Runnable { SplashState.release(splashWaitId) }

  override fun onCreate(savedInstanceState: Bundle?) {
    // 시스템 스플래시(SPL_A): super.onCreate 전에 설치. JS 가 넘겨받을 준비(루트·심볼 그림)가 될 때까지(SplashModule.hide) 유지하고,
    // 무슨 일이 있어도 3초가 지나면 걷는다(안전장치). 바탕·심볼이 JS 대기 화면과 같아 바뀌는 순간이 보이지 않는다.
    val splash = installSplashScreen()
    // 시스템 스플래시가 없는 틀(12 이상): 살아 있는 프로세스(앞 틀이 대기를 건 적 있음)에서 저장된 상태로 다시 만든 틀 —
    // 설정 변경(글자 크기 등)·뒤에서 지워진 틀로 같은 작업 안에서 돌아옴(카카오·구글 로그인 뒤 등). 시스템은 새 작업·프로세스 없음·
    // 작업 전환에만 스플래시를 띄우므로 퇴장 콜백이 오지 않는다 → 바로 '뗌' 으로 적어 JS 가 안전망 시간 동안 덮개를 두지 않게 한다(D-56 리뷰).
    // 작업 전환으로 돌아오는 드문 경우는 스플래시가 있어도 여기서 '뗌' 이 된다(이 PR 전과 같은 동작). 11 이하는 라이브러리가 창 안에
    // 스플래시 뷰를 그려 다시 만들어도 콜백이 온다
    // 처음 켤 때 스플래시가 아직 떠 있는 동안 설정이 바뀌어 다시 만든 틀은 스플래시가 이어져 퇴장 콜백이 온다 →
    // 앞 틀의 스플래시가 이미 떼어졌을 때만 스플래시 없음으로 본다(리뷰 5차)
    val prevWaitId = SplashState.startedAt.get()
    val noSplash = savedInstanceState != null && prevWaitId != 0L && SplashState.removedAt.get() == prevWaitId
    splashWaitId = SystemClock.uptimeMillis()
    SplashState.begin(splashWaitId)
    if (noSplash && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      SplashState.removed(splashWaitId)
    }
    splash.setKeepOnScreenCondition { !SplashState.ready.get() }
    // 걷을 때 시스템 기본 퇴장(스플래시 창을 흐리게 내린 뒤 앱 창을 흐린 데서 올림)을 쓰지 않고 바로 뗀다.
    // JS 는 같은 자리·같은 크기 심볼 그림이 불러와진 뒤에 hide 하므로(app/splash.ts) 아래 화면이 이미 같다.
    // 기본 퇴장은 사이에 심볼 없는 빈 종이색 프레임이 끼어 깜빡였다(D-22 staging release 녹화 12-17)
    // 뗀 뒤 JS 에 알린다(D-56): 시스템이 복사본을 앱 창에 붙이기 전 앱 프레임이 보일 수 있어, JS 는 이 알림까지 종이 덮개를 유지한다
    splash.setOnExitAnimationListener {
      it.remove()
      SplashState.removed(splashWaitId)
    }
    splashHandler.postDelayed(splashSafety, SplashState.SAFETY_MS)
    supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
    // 카톡 초대 링크(/c 페이지 intent:// 버튼): 엑스트라의 번호를 URL 조각으로 옮긴다(JS Linking 이 읽음)
    InviteIntent.moveCodeExtraToFragment(intent)
    WidgetLaunchIntent.captureFromIntent(intent)
    // Android 15/16 (targetSdk 36) Edge-to-Edge 준수: deprecated statusBarColor/navigationBarColor 없이
    // 투명 시스템바 + 라이트(어두운 아이콘) 스타일을 적용하고, JS SafeAreaProvider가 인셋을 안전하게 반영한다.
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
    )
    super.onCreate(savedInstanceState)
    // D-40: 앱이 앞에 있는 동안 볼륨 키는 미디어 볼륨(BGM·도장 소리·읽어 주기가 모두 미디어 스트림). 소리가 나지 않을 때도 같게
    volumeControlStream = AudioManager.STREAM_MUSIC
  }

  override fun onDestroy() {
    splashHandler.removeCallbacks(splashSafety)
    super.onDestroy()
  }

  override fun onNewIntent(intent: Intent) {
    InviteIntent.moveCodeExtraToFragment(intent)
    WidgetLaunchIntent.captureFromIntent(intent)
    super.onNewIntent(intent)
  }
}
