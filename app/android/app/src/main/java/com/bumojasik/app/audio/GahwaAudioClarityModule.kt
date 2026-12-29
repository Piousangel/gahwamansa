package com.bumojasik.app.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.PlaybackParams
import android.media.audiofx.Equalizer
import android.net.Uri
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * 가화만사성 시니어 청력 명료도 오디오 브리지 (Stage B + v2 .staging 패키지 동적 해석).
 * - MediaPlayer PlaybackParams: 피치 1.0f 보존 + 0.85f 또렷 듣기 속도 제어
 * - Android Equalizer: 2kHz~4kHz 자음 명료도 대역 +400 mB (+4dB) 부스트
 * - AudioManager: 스피커폰 강제 출력 토글(수화기 오출력 방지)
 * - android.resource://com.bumojasik.app/... URI를 reactContext.packageName으로 동적 해석(.staging 호환)
 */
class GahwaAudioClarityModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  private var mediaPlayer: MediaPlayer? = null
  private var equalizer: Equalizer? = null
  private var consonantBoostMb: Short = DEFAULT_BOOST_MB

  override fun getName(): String = "GahwaAudioClarity"

  @ReactMethod
  fun playWithClarity(
    uri: String,
    speed: Double,
    boostMillibels: Int,
    speakerphone: Boolean,
    promise: Promise,
  ) {
    try {
      stopInternal()
      applySpeakerphone(speakerphone)

      val resolvedUri = resolveResourceUri(uri, reactContext.packageName)
      val player = MediaPlayer().apply {
        setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build(),
        )
        if (resolvedUri.startsWith("android.resource://") || resolvedUri.startsWith("content://")) {
          setDataSource(reactContext, Uri.parse(resolvedUri))
        } else {
          setDataSource(resolvedUri)
        }
        prepare()
      }

      val clampedSpeed = speed.toFloat().coerceIn(0.65f, 1.25f)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        val params = PlaybackParams().setSpeed(clampedSpeed).setPitch(1.0f)
        player.playbackParams = params
      }

      consonantBoostMb = boostMillibels.coerceIn(0, 600).toShort()
      attachConsonantEqualizer(player.audioSessionId, consonantBoostMb)

      player.setOnCompletionListener {
        stopInternal()
      }
      player.start()
      mediaPlayer = player
      promise.resolve(true)
    } catch (e: Exception) {
      stopInternal()
      promise.reject("audio_clarity_play_failed", e.message, e)
    }
  }

  @ReactMethod
  fun setPlaybackRate(speed: Double, promise: Promise) {
    try {
      val player = mediaPlayer
      if (player != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        val clamped = speed.toFloat().coerceIn(0.65f, 1.25f)
        player.playbackParams = PlaybackParams().setSpeed(clamped).setPitch(1.0f)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun setConsonantBoostEnabled(enabled: Boolean, promise: Promise) {
    try {
      val eq = equalizer
      if (eq != null) {
        applyConsonantBands(eq, if (enabled) consonantBoostMb else 0)
        eq.enabled = enabled
      }
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun setSpeakerphoneEnabled(enabled: Boolean, promise: Promise) {
    try {
      applySpeakerphone(enabled)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun stop(promise: Promise) {
    stopInternal()
    promise.resolve(true)
  }

  override fun invalidate() {
    stopInternal()
    super.invalidate()
  }

  private fun attachConsonantEqualizer(audioSessionId: Int, boostMb: Short) {
    try {
      val eq = Equalizer(0, audioSessionId)
      applyConsonantBands(eq, boostMb)
      eq.enabled = boostMb > 0
      equalizer = eq
    } catch (_: Exception) {
      equalizer = null
    }
  }

  private fun applyConsonantBands(eq: Equalizer, boostMb: Short) {
    val range = eq.bandLevelRange
    val minLevel = range[0]
    val maxLevel = range[1]
    val clampedBoost = boostMb.coerceIn(minLevel, maxLevel)
    val bandCount = eq.numberOfBands.toInt()
    for (i in 0 until bandCount) {
      val band = i.toShort()
      val centerMilliHz = eq.getCenterFreq(band)
      val inConsonantRange = centerMilliHz in CONSONANT_MIN_MHZ..CONSONANT_MAX_MHZ
      eq.setBandLevel(band, if (inConsonantRange) clampedBoost else 0)
    }
  }

  @Suppress("DEPRECATION")
  private fun applySpeakerphone(enabled: Boolean) {
    val audioManager = reactContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    audioManager.mode = AudioManager.MODE_NORMAL
    audioManager.isSpeakerphoneOn = enabled
  }

  private fun stopInternal() {
    try {
      equalizer?.release()
    } catch (_: Exception) {
    }
    equalizer = null

    try {
      mediaPlayer?.let { p ->
        if (p.isPlaying) {
          p.stop()
        }
        p.release()
      }
    } catch (_: Exception) {
    }
    mediaPlayer = null
  }

  companion object {
    private const val DEFAULT_BOOST_MB: Short = 400 // +4.0 dB
    private const val CONSONANT_MIN_MHZ = 2_000_000 // 2 kHz
    private const val CONSONANT_MAX_MHZ = 4_000_000 // 4 kHz
    private const val BASE_APP_PACKAGE = "com.bumojasik.app"

    /**
     * 고정 패키지 URI(android.resource://com.bumojasik.app/raw/...)를
     * 현재 실행 중인 패키지명(com.bumojasik.app 또는 com.bumojasik.app.staging)으로 안전 해석한다.
     */
    internal fun resolveResourceUri(uri: String, currentPackageName: String): String {
      if (!uri.startsWith("android.resource://") || currentPackageName.isBlank()) {
        return uri
      }
      val rest = uri.removePrefix("android.resource://")
      val slashIdx = rest.indexOf('/')
      if (slashIdx <= 0) {
        return uri
      }
      val authority = rest.substring(0, slashIdx)
      val tail = rest.substring(slashIdx)
      return if (authority == BASE_APP_PACKAGE || authority.startsWith("$BASE_APP_PACKAGE.")) {
        "android.resource://$currentPackageName$tail"
      } else {
        uri
      }
    }
  }
}
