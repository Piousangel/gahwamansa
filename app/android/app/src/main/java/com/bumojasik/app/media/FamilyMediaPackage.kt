package com.bumojasik.app.media

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

// B안 Phase B3-2: 가족 음성 녹음(VoiceRecorderModule)·사진 선택(PhotoPickerModule) 무의존 레거시 모듈 패키지(PushPackage 와 같은 방식).
class FamilyMediaPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    when (name) {
      VoiceRecorderModule.NAME -> VoiceRecorderModule(reactContext)
      PhotoPickerModule.NAME -> PhotoPickerModule(reactContext)
      else -> null
    }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      VoiceRecorderModule.NAME to
        ReactModuleInfo(
          name = VoiceRecorderModule.NAME,
          className = VoiceRecorderModule::class.java.name,
          canOverrideExistingModule = false,
          needsEagerInit = false,
          isCxxModule = false,
          isTurboModule = false,
        ),
      PhotoPickerModule.NAME to
        ReactModuleInfo(
          name = PhotoPickerModule.NAME,
          className = PhotoPickerModule::class.java.name,
          canOverrideExistingModule = false,
          needsEagerInit = false,
          isCxxModule = false,
          isTurboModule = false,
        ),
    )
  }
}
