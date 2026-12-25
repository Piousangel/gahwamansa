package com.bumojasik.app.invite

import android.content.Intent

/**
 * /c 안내 페이지의 intent:// 버튼은 URL 조각 자리를 "#Intent;" 가 차지해서 번호·닫힌 인사 키를 조각에 못 싣는다.
 * 그래서 번호·닫힌 키를 엑스트라 S.code / S.t / S.g 로 보내고(쿼리 ?code= 는 서버 접근 기록에 남을 수 있어 쓰지 않음, 리뷰 L1),
 * 여기서 data 를 https://<host>/c#<번호> 또는 #c=<번호>&t=<키>&g=<키> 로 바꿔 JS(Linking)가 App Links 와 같은 모양으로 받게 한다.
 * host 확인은 JS(APP_LINK_HOST)가 한다. 번호는 6자리 숫자만, t·g 는 닫힌 화이트리스트만 허용하고 엑스트라는 지운다. 로그 없음.
 */
object InviteIntent {
  private const val EXTRA_CODE = "code"
  private const val EXTRA_TITLE = "t"
  private const val EXTRA_GREETING = "g"
  private val CODE_RE = Regex("^\\d{6}$")
  private val TITLE_KEYS = setOf("mom", "dad", "mother", "father", "grandma", "grandpa", "parents")
  private val GREETING_KEYS = setOf("morning", "together", "miss_you", "healthy", "thanks", "love_you")

  private fun readAndRemoveExtra(intent: Intent, key: String): String? {
    val value = try {
      intent.getStringExtra(key)
    } catch (_: Exception) {
      null // 다른 앱이 이상한 Parcelable 을 넣은 경우
    }
    intent.removeExtra(key)
    return value
  }

  fun moveCodeExtraToFragment(intent: Intent?) {
    if (intent == null || intent.action != Intent.ACTION_VIEW) return
    val data = intent.data ?: return
    val code = readAndRemoveExtra(intent, EXTRA_CODE)
    val rawTitle = readAndRemoveExtra(intent, EXTRA_TITLE)
    val rawGreeting = readAndRemoveExtra(intent, EXTRA_GREETING)
    if (code == null) return
    if (data.scheme != "https" || (data.path != "/c" && data.path != "/c/") || !data.fragment.isNullOrEmpty()) return
    if (!CODE_RE.matches(code)) return
    val title = rawTitle?.takeIf { it in TITLE_KEYS }
    val greeting = rawGreeting?.takeIf { it in GREETING_KEYS }
    val fragment = if (title == null && greeting == null) {
      code
    } else {
      buildString {
        append("c=").append(code)
        if (title != null) append("&t=").append(title)
        if (greeting != null) append("&g=").append(greeting)
      }
    }
    intent.data = data.buildUpon().encodedFragment(fragment).build()
  }
}
