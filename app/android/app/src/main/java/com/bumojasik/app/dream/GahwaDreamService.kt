package com.bumojasik.app.dream

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.BatteryManager
import android.os.Handler
import android.os.Looper
import android.service.dreams.DreamService
import android.util.TypedValue
import android.view.View
import android.widget.ImageView
import android.widget.TextView
import androidx.core.content.ContextCompat
import com.bumojasik.app.MainActivity
import com.bumojasik.app.R
import com.bumojasik.app.widget.GahwaFamilyWidgetProvider
import com.bumojasik.app.widget.WidgetLaunchIntent
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * 가화만사성 Android DreamService 충전 탁상 액자 (Apple StandBy Night Mode HIG v2).
 * - SharedPreferences(gahwa_family_widget_prefs)에서 최신 가족 사진 스냅샷(file/content/src_assets_stagea_*)을 읽어 표시한다.
 * - 60초 주기 OLED 번인 방지 미세 픽셀 시프트(±6dp).
 * - 배터리 온도 >= 39.0°C (EXTRA_TEMPERATURE >= 390) 과열 보호.
 * - 야간 23:00~06:30 True Black OLED(#000000) + 멜라토닌 보호 웜 앰버-레드(#F4A574/#EB9D70) 시프트 및 자동 저휘도 가드.
 * - 화면 1탭 시 가화만사성 가족 액자 화면으로 즉시 이동한다.
 */
class GahwaDreamService : DreamService() {

  private val mainHandler = Handler(Looper.getMainLooper())
  private val decodeExecutor: ExecutorService = Executors.newSingleThreadExecutor()
  private var attached = false
  private var rootContainer: View? = null
  private var shiftContent: View? = null
  private var clockView: TextView? = null
  private var senderView: TextView? = null
  private var captionView: TextView? = null
  private var dateView: TextView? = null
  private var voiceHintView: TextView? = null
  private var photoView: ImageView? = null
  private var shiftStep = 0
  private var batteryReceiverRegistered = false

  private val pixelShiftOffsetsDp = arrayOf(
    Pair(0f, 0f),
    Pair(6f, 0f),
    Pair(6f, 6f),
    Pair(0f, 6f),
    Pair(-6f, 6f),
    Pair(-6f, 0f),
    Pair(-6f, -6f),
    Pair(0f, -6f),
    Pair(6f, -6f),
  )

  private val periodicTick = object : Runnable {
    override fun run() {
      applyPixelShift()
      updateClockAndNightGuard()
      mainHandler.postDelayed(this, SHIFT_INTERVAL_MS)
    }
  }

  private val batteryReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      if (intent == null) return
      val tempTenths = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0)
      if (tempTenths >= OVERHEAT_THRESHOLD_TENTHS) {
        applyLowPowerDim(true)
        // 과열 지속 방지를 위해 안전하게 대기 화면을 종료한다
        finish()
      }
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    attached = true
    isInteractive = true
    isFullscreen = true
    isScreenBright = false

    setContentView(R.layout.dream_gahwa_frame)
    rootContainer = findViewById(R.id.dream_root)
    shiftContent = findViewById(R.id.dream_shift_content)
    clockView = findViewById(R.id.dream_clock)
    senderView = findViewById(R.id.dream_sender)
    captionView = findViewById(R.id.dream_caption)
    dateView = findViewById(R.id.dream_date)
    voiceHintView = findViewById(R.id.dream_voice_hint)
    photoView = findViewById(R.id.dream_photo)

    bindLatestSnapshot()
    updateClockAndNightGuard()

    rootContainer?.setOnClickListener {
      openLivingFrame()
    }
  }

  override fun onDreamingStarted() {
    super.onDreamingStarted()
    ContextCompat.registerReceiver(
      this,
      batteryReceiver,
      IntentFilter(Intent.ACTION_BATTERY_CHANGED),
      ContextCompat.RECEIVER_NOT_EXPORTED,
    )
    batteryReceiverRegistered = true
    mainHandler.removeCallbacks(periodicTick)
    mainHandler.postDelayed(periodicTick, SHIFT_INTERVAL_MS)
  }

  override fun onDreamingStopped() {
    mainHandler.removeCallbacks(periodicTick)
    if (batteryReceiverRegistered) {
      try {
        unregisterReceiver(batteryReceiver)
      } catch (_: Exception) {
        // 이미 해제된 경우 무시
      }
      batteryReceiverRegistered = false
    }
    super.onDreamingStopped()
  }

  override fun onDetachedFromWindow() {
    attached = false
    mainHandler.removeCallbacks(periodicTick)
    decodeExecutor.shutdownNow()
    super.onDetachedFromWindow()
  }

  private fun bindLatestSnapshot() {
    val prefs = getSharedPreferences(GahwaFamilyWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
    val sender = prefs.getString(GahwaFamilyWidgetProvider.KEY_SENDER, "가화만사성 가족 액자") ?: "가화만사성 가족 액자"
    val caption = prefs.getString(GahwaFamilyWidgetProvider.KEY_CAPTION, "가족 사진을 기다리고 있어요") ?: "가족 사진을 기다리고 있어요"
    val date = prefs.getString(GahwaFamilyWidgetProvider.KEY_DATE, "오늘 가족 액자") ?: "오늘 가족 액자"
    val hasVoice = prefs.getBoolean(GahwaFamilyWidgetProvider.KEY_HAS_VOICE, false)
    val photoUri = prefs.getString(GahwaFamilyWidgetProvider.KEY_PHOTO_URI, null)

    senderView?.text = sender
    captionView?.text = caption
    dateView?.text = date
    voiceHintView?.text = if (hasVoice) "화면을 한 번 누르면 큰 목소리로 들을 수 있어요" else "화면을 한 번 누르면 가족 액자가 열려요"
    photoView?.setImageResource(R.drawable.widget_photo_placeholder)

    if (!decodeExecutor.isShutdown) {
      decodeExecutor.execute {
        val bitmap = decodeSafeBitmap(photoUri)
        if (bitmap != null) {
          mainHandler.post {
            if (attached) {
              photoView?.setImageBitmap(bitmap)
            }
          }
        }
      }
    }
  }

  private fun applyPixelShift() {
    val target = shiftContent ?: return
    shiftStep = (shiftStep + 1) % pixelShiftOffsetsDp.size
    val (dxDp, dyDp) = pixelShiftOffsetsDp[shiftStep]
    target.translationX = dpToPx(dxDp)
    target.translationY = dpToPx(dyDp)
  }

  private fun updateClockAndNightGuard() {
    val cal = Calendar.getInstance()
    val fmt = SimpleDateFormat("a h:mm", Locale.KOREA)
    clockView?.text = fmt.format(Date(cal.timeInMillis))

    val hour = cal.get(Calendar.HOUR_OF_DAY)
    val minute = cal.get(Calendar.MINUTE)
    val isNightQuiet = hour >= 23 || hour < 6 || (hour == 6 && minute < 30)
    applyLowPowerDim(isNightQuiet)
  }

  private fun applyLowPowerDim(dim: Boolean) {
    val lp = window?.attributes
    if (lp != null) {
      lp.screenBrightness = if (dim) NIGHT_DIM_BRIGHTNESS else DAY_FRAME_BRIGHTNESS
      window?.attributes = lp
    }
    // Apple StandBy Night Mode HIG: 야간 True Black OLED(#000000) + Warm Amber-Red Shift
    rootContainer?.setBackgroundColor(if (dim) Color.BLACK else DAY_BG_COLOR)
    val primaryColor = if (dim) NIGHT_AMBER_PRIMARY else DAY_PRIMARY_COLOR
    val mutedColor = if (dim) NIGHT_AMBER_MUTED else DAY_MUTED_COLOR
    clockView?.setTextColor(primaryColor)
    senderView?.setTextColor(primaryColor)
    captionView?.setTextColor(primaryColor)
    dateView?.setTextColor(mutedColor)
    voiceHintView?.setTextColor(mutedColor)
    photoView?.alpha = if (dim) 0.45f else 1.0f
    shiftContent?.alpha = if (dim) 0.82f else 1.0f
  }

  private fun openLivingFrame() {
    val intent =
      Intent(this, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        putExtra(WidgetLaunchIntent.EXTRA_OPEN_TARGET, "living_frame")
      }
    startActivity(intent)
    finish()
  }

  private fun dpToPx(dp: Float): Float {
    return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, dp, resources.displayMetrics)
  }

  private fun decodeDrawableResource(drawableName: String): Bitmap? {
    val resId = resources.getIdentifier(drawableName, "drawable", packageName)
    if (resId == 0) return null
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeResource(resources, resId, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    var sample = 1
    while (bounds.outWidth / sample > 1024 || bounds.outHeight / sample > 1024) {
      sample *= 2
    }
    return try {
      BitmapFactory.decodeResource(resources, resId, BitmapFactory.Options().apply { inSampleSize = sample })
    } catch (_: Exception) {
      null
    }
  }

  private fun decodeSafeBitmap(photoUri: String?): Bitmap? {
    if (!photoUri.isNullOrBlank()) {
      val drawableName = GahwaFamilyWidgetProvider.extractDrawableName(photoUri)
      if (drawableName != null) {
        decodeDrawableResource(drawableName)?.let { return it }
      }
      if (photoUri.startsWith("content://")) {
        try {
          val parsed = Uri.parse(photoUri)
          val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
          contentResolver.openInputStream(parsed)?.use { BitmapFactory.decodeStream(it, null, bounds) }
          if (bounds.outWidth > 0 && bounds.outHeight > 0) {
            var sample = 1
            while (bounds.outWidth / sample > 1024 || bounds.outHeight / sample > 1024) {
              sample *= 2
            }
            contentResolver.openInputStream(parsed)?.use {
              BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
            }?.let { return it }
          }
        } catch (_: Exception) {
          // 폴백 진행
        }
      }
      val path = if (photoUri.startsWith("file://")) Uri.parse(photoUri).path else photoUri
      if (!path.isNullOrBlank()) {
        val file = File(path)
        if (file.exists() && file.isFile) {
          val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
          BitmapFactory.decodeFile(file.absolutePath, bounds)
          if (bounds.outWidth > 0 && bounds.outHeight > 0) {
            var sample = 1
            while (bounds.outWidth / sample > 1024 || bounds.outHeight / sample > 1024) {
              sample *= 2
            }
            try {
              BitmapFactory.decodeFile(file.absolutePath, BitmapFactory.Options().apply { inSampleSize = sample })?.let { return it }
            } catch (_: Exception) {
              // 폴백 진행
            }
          }
        }
      }
    }
    return decodeDrawableResource(DEFAULT_BUNDLED_PHOTO_DRAWABLE)
  }

  companion object {
    private const val SHIFT_INTERVAL_MS = 60_000L
    private const val OVERHEAT_THRESHOLD_TENTHS = 390 // 39.0°C
    private const val NIGHT_DIM_BRIGHTNESS = 0.04f
    private const val DAY_FRAME_BRIGHTNESS = 0.55f
    private const val DEFAULT_BUNDLED_PHOTO_DRAWABLE = "src_assets_stagea_ginkgopark"
    private val DAY_BG_COLOR = Color.parseColor("#12100E")
    private val DAY_PRIMARY_COLOR = Color.parseColor("#FAF6F0")
    private val DAY_MUTED_COLOR = Color.parseColor("#E6DDD1")
    private val NIGHT_AMBER_PRIMARY = Color.parseColor("#F4A574")
    private val NIGHT_AMBER_MUTED = Color.parseColor("#EB9D70")
  }
}
