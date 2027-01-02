package com.bumojasik.app

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.common.assets.ReactFontManager
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.bumojasik.app.audio.GahwaAudioClarityPackage
import com.bumojasik.app.haptic.HapticPackage
import com.bumojasik.app.invite.InvitePackage
import com.bumojasik.app.media.FamilyMediaPackage
import com.bumojasik.app.ota.OtaBundleManager
import com.bumojasik.app.ota.OtaPackage
import com.bumojasik.app.push.PushPackage
import com.bumojasik.app.splash.SplashPackage
import com.bumojasik.app.widget.GahwaFamilyWidgetPackage

class MainApplication : Application(), ReactApplication {

  fun getJSBundleFile(): String? = OtaBundleManager.resolveJsBundleFilePath(applicationContext)

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      jsBundleFilePath = getJSBundleFile(),
      packageList =
        PackageList(this).packages.apply {
          // 스플래시를 JS 첫 화면이 그려진 뒤 걷기 위한 작은 모듈(자동 연결 대상 아님)
          add(SplashPackage())
          // 카톡 초대 링크로 설치한 경우 Play Install Referrer 의 번호를 첫 실행 1회 읽는다
          add(InvitePackage())
          // P7 도장이 닿는 순간 시스템 촉각 1회(performHapticFeedback, 권한 없음·시스템 진동 설정 따름)
          add(HapticPackage())
          // 알림 채널 3개(daily·cheer·family)·앱 알림 상태·채널 설정 열기(AU-04, 권한 없음)
          add(PushPackage())
          // B안 Phase B3-2: 1탭 15초 음성 녹음·저장소 권한 0 System Photo Picker 경량 모듈
          add(FamilyMediaPackage())
          // Stage A: 4x2 홈 화면 가족 액자 위젯 및 탁상 액자 네이티브 모듈
          add(GahwaFamilyWidgetPackage())
          // Stage B: 0.85x 피치 보존 + 2~4kHz +4dB 자음 명료도 EQ + 스피커폰 오디오 브리지
          add(GahwaAudioClarityPackage())
          // v5 Phase 1.5: 자체 호스팅 Cloudflare Workers/R2 서명 OTA 번들 로더(외부 3P 의존성 0)
          add(OtaPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // 번들 글꼴(F-01): XML 글꼴 묶음을 이름으로 등록 → JS fontFamily 'notosanskr' + fontWeight 로 굵기 파일을 고른다(ds/roles fontStyle)
    ReactFontManager.getInstance().addCustomFont(this, "notosanskr", R.font.notosanskr)
    ReactFontManager.getInstance().addCustomFont(this, "nanumbrushscript", R.font.nanumbrushscript)
    loadReactNative(this)
  }
}
