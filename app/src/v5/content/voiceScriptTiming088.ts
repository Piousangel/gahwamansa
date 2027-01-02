/**
 * 가화만사성 v5.0 42클립 Fun-CosyVoice3 매핑 + Tier-2 0.88x 어르신 맞춤 낭독 스크립트 정교화.
 * - Tier-1: 로컬 번들 42클립 AAC-LC (.m4a) (voicePackRegistry.ts 1:1 정합 + Pod-Bus retro_01..06 별칭 지원).
 * - Tier-2: 동적 텍스트 / 미녹음 항목 0.88x 어르신 맞춤 한국어 낭독 정교화
 *   (호흡 쉼표 삽입 · 난해한 외래어·약어 우리말 발음 표기 변환 · 예상 재생 시간 계산).
 * - 어르신 결제·영어 기술용어·오답 질책 0건.
 */
import {
  VOICEPACK_V1_CLIPS,
  type VoicePackClipCategory,
  type VoicePackClipEntry,
} from '../voice/voicePackRegistry';

export const TIER1_VOICEPACK_MASTER_RATE = 0.9;
export const TIER2_SENIOR_TTS_RATE = 0.88;
export const TIER2_SENIOR_SLOW_RATE = 0.85;
export const VOICEPACK_TOTAL_CLIPS = 42;

export type PodBusRetroKey =
  | 'retro_01'
  | 'retro_02'
  | 'retro_03'
  | 'retro_04'
  | 'retro_05'
  | 'retro_06';

export interface VoiceScriptClipEntry {
  readonly clipId: string;
  readonly category: VoicePackClipCategory;
  readonly retroBusKey?: PodBusRetroKey;
  readonly appEntryId: string;
  readonly appAudioUri: string;
  readonly durationSec: number;
  readonly rawScript: string;
  readonly refinedFallbackScript088: string;
}

export interface SeniorSpeechTimingEstimate {
  readonly estimatedSec: number;
  readonly syllableCount: number;
  readonly pauseCount: number;
  readonly rate: number;
  readonly iosRate: number;
  readonly androidRate: number;
}

export interface RefinedSeniorScriptResult {
  readonly originalText: string;
  readonly refinedText: string;
  readonly replacedTerms: readonly string[];
  readonly insertedPauseCount: number;
  readonly timing: SeniorSpeechTimingEstimate;
}

export interface SeniorVoicePlan {
  readonly tier: 'tier1-studio' | 'tier2-tts-088';
  readonly clipId?: string;
  readonly bundledAssetUri?: string;
  readonly rate: number;
  readonly iosRate: number;
  readonly androidRate: number;
  readonly spokenText: string;
  readonly estimatedSec: number;
}

/**
 * Pod-Bus retro_01..06 키와 Fun-CosyVoice3 번들 레지스트리(vocab_21..26) 1:1 매핑.
 */
export const RETRO_VOICEPACK_ALIAS_MAP: Readonly<Record<PodBusRetroKey, string>> = {
  retro_01: 'vocab_21',
  retro_02: 'vocab_22',
  retro_03: 'vocab_23',
  retro_04: 'vocab_24',
  retro_05: 'vocab_25',
  retro_06: 'vocab_26',
};

const REGISTRY_ID_TO_RETRO_ALIAS: Readonly<Record<string, PodBusRetroKey>> = {
  vocab_21: 'retro_01',
  vocab_22: 'retro_02',
  vocab_23: 'retro_03',
  vocab_24: 'retro_04',
  vocab_25: 'retro_05',
  vocab_26: 'retro_06',
};

/**
 * 어르신 낭독 시 또박또박 우리말로 들리도록 외래어·약어를 순우리말 발음 표기로 변환하는 사전.
 * (긴 패턴을 먼저 배치해 부분 치환 충돌을 방지한다.)
 */
const LOANWORD_PRONUNCIATION_RULES: ReadonlyArray<readonly [RegExp, string, string]> = [
  [/\bQR\s*코드/gi, '큐알 코드', 'QR코드'],
  [/\bQR\b/gi, '큐알', 'QR'],
  [/\bWi-?Fi\b/gi, '와이파이', 'Wi-Fi'],
  [/\bMBTI\b/gi, '엠비티아이', 'MBTI'],
  [/\bTMI\b/gi, '티엠아이', 'TMI'],
  [/\bKTX\b/gi, '케이티엑스', 'KTX'],
  [/\bSRT\b/gi, '에스알티', 'SRT'],
  [/\bMRI\b/gi, '엠알아이', 'MRI'],
  [/\bCCTV\b/gi, '씨씨티비', 'CCTV'],
  [/\bATM\b/gi, '현금인출기', 'ATM'],
  [/\bSNS\b/gi, '에스엔에스', 'SNS'],
  [/\bGPS\b/gi, '지피에스', 'GPS'],
  [/\bUSB\b/gi, '유에스비', 'USB'],
  [/\bLED\b/gi, '엘이디', 'LED'],
  [/\bVIP\b/gi, '브이아이피', 'VIP'],
  [/\bCT\b/gi, '씨티', 'CT'],
  [/\bDM\b/gi, '디엠', 'DM'],
  [/\bLP\b/gi, '엘피', 'LP'],
  [/\bTV\b/gi, '텔레비전', 'TV'],
  [/\bOK\b/gi, '오케이', 'OK'],
  [/\bAI\b/gi, '에이아이', 'AI'],
  [/(\d+)\s*%/g, '$1 퍼센트', '%'],
  [/(\d+)\s*(?:℃|°C)/gi, '$1도', '℃'],
  [/(19\d0)\s*~\s*(\d0)년대/g, '$1년대에서 $2년대', '연대 물결'],
  [/(\d+)\s*~\s*(\d+)/g, '$1에서 $2', '숫자 물결'],
];

const CLAUSE_BREAK_RE =
  /(는데|니까|면서|지만|하고|으면|거나|다면|더니|도록|어서|아서|여서|네요|어요|에요|지요|세요)\s+/g;

const BASE_SYLLABLES_PER_SEC_AT_1X = 4.6;
const COMMA_PAUSE_SEC_AT_1X = 0.28;
const SENTENCE_PAUSE_SEC_AT_1X = 0.48;
const ELLIPSIS_PAUSE_SEC_AT_1X = 0.42;

/**
 * 난해한 외래어·약어·기호를 어르신이 듣기 편한 우리말 발음 표기로 변환한다.
 */
export function replaceLoanwordsForSeniorSpeech(rawText: string): {
  readonly text: string;
  readonly replacedTerms: readonly string[];
} {
  let result = rawText;
  const replaced: string[] = [];

  for (const [pattern, replacement, label] of LOANWORD_PRONUNCIATION_RULES) {
    pattern.lastIndex = 0;
    if (pattern.test(result)) {
      pattern.lastIndex = 0;
      result = result.replace(pattern, replacement);
      replaced.push(label);
    }
  }

  // 빈칸 표기 '(   )' 는 낭독 시 자연스럽게 '빈칸'으로 읽도록 정리한다
  if (/\(\s+\)/.test(result)) {
    result = result.replace(/\(\s+\)/g, '빈칸');
    replaced.push('빈칸 표기');
  }

  return {text: result, replacedTerms: replaced};
}

/**
 * 긴 한국어 문장에 어르신이 숨 고르며 듣기 편하도록 자연스러운 호흡 쉼표를 삽입한다.
 */
export function insertSeniorBreathingPauses(text: string): {
  readonly text: string;
  readonly insertedPauseCount: number;
} {
  const normalized = text
    .replace(/\s+/g, ' ')
    .replace(/\s*·\s*/g, ', ')
    .trim();

  if (normalized.length === 0) {
    return {text: '', insertedPauseCount: 0};
  }

  let inserted = 0;
  const sentences = normalized.split(/(?<=[.!?])\s+/);

  const processed = sentences.map(sentence => {
    const trimmed = sentence.trim();
    if (trimmed.length === 0) {
      return '';
    }
    const hangulCount = (trimmed.match(/[가-힣]/g) ?? []).length;
    if (hangulCount < 14 || trimmed.includes(',')) {
      return trimmed;
    }

    let lastBreakIdx = 0;
    CLAUSE_BREAK_RE.lastIndex = 0;
    const withPauses = trimmed.replace(CLAUSE_BREAK_RE, (match, ending: string, offset: number) => {
      const segmentHangul = (trimmed.slice(lastBreakIdx, offset + ending.length).match(/[가-힣]/g) ?? [])
        .length;
      if (segmentHangul >= 7) {
        lastBreakIdx = offset + match.length;
        inserted += 1;
        return `${ending}, `;
      }
      return match;
    });

    return withPauses;
  });

  let joined = processed
    .filter(s => s.length > 0)
    .join(' ')
    .replace(/,\s*,+/g, ',')
    .replace(/\s+,/g, ',')
    .replace(/\s+/g, ' ')
    .trim();

  if (joined.length > 0 && !/[.!?]$/.test(joined)) {
    joined = `${joined}.`;
  }

  return {text: joined, insertedPauseCount: inserted};
}

export function clampSeniorSpeechRate(rate: number = TIER2_SENIOR_TTS_RATE): number {
  if (!Number.isFinite(rate)) {
    return TIER2_SENIOR_TTS_RATE;
  }
  return Number(Math.max(0.5, Math.min(1.2, rate)).toFixed(3));
}

/**
 * 0.88x 어르신 맞춤 한국어 낭독 예상 재생 시간을 계산한다.
 * - iOS AVSpeechUtterance(0.5 = 보통) 기준 0.88 -> 0.44 / Android 0.88을 함께 산출한다.
 */
export function estimateSeniorSpeechDurationSec(
  text: string,
  rate: number = TIER2_SENIOR_TTS_RATE,
): SeniorSpeechTimingEstimate {
  const safeRate = clampSeniorSpeechRate(rate);
  const clean = text.trim();
  const hangulCount = (clean.match(/[가-힣]/g) ?? []).length;
  const digitCount = (clean.match(/\d/g) ?? []).length;
  const latinCount = (clean.match(/[A-Za-z]/g) ?? []).length;
  const syllableCount = hangulCount + digitCount + Math.ceil(latinCount * 0.5);

  const ellipsisCount = (clean.match(/…|\.\.\./g) ?? []).length;
  const withoutEllipsis = clean.replace(/…|\.\.\./g, '');
  const commaCount = (withoutEllipsis.match(/[,·]/g) ?? []).length;
  const sentenceBreakCount = (withoutEllipsis.match(/[.!?]/g) ?? []).length;
  const pauseCount = commaCount + sentenceBreakCount + ellipsisCount;

  const speechSec = syllableCount / (BASE_SYLLABLES_PER_SEC_AT_1X * safeRate);
  const pauseSec =
    (commaCount * COMMA_PAUSE_SEC_AT_1X +
      sentenceBreakCount * SENTENCE_PAUSE_SEC_AT_1X +
      ellipsisCount * ELLIPSIS_PAUSE_SEC_AT_1X) /
    safeRate;

  const estimatedSec =
    syllableCount === 0 ? 0 : Number(Math.max(0.8, speechSec + pauseSec).toFixed(2));

  return {
    estimatedSec,
    syllableCount,
    pauseCount,
    rate: safeRate,
    iosRate: Number((safeRate * 0.5).toFixed(3)),
    androidRate: safeRate,
  };
}

/**
 * Tier-2 0.88x 어르신 맞춤 낭독 스크립트 정교화 통합 함수.
 */
export function refineSeniorSpeechScript088(
  rawText: string,
  rate: number = TIER2_SENIOR_TTS_RATE,
): RefinedSeniorScriptResult {
  const {text: loanwordSafe, replacedTerms} = replaceLoanwordsForSeniorSpeech(rawText);
  const {text: pausedText, insertedPauseCount} = insertSeniorBreathingPauses(loanwordSafe);
  const timing = estimateSeniorSpeechDurationSec(pausedText, rate);

  return {
    originalText: rawText,
    refinedText: pausedText,
    replacedTerms,
    insertedPauseCount,
    timing,
  };
}

const CLIP_RAW_SCRIPTS_42: Readonly<Record<string, string>> = {
  vocab_01: '갓생. 부지런하고 보람차게 보내는 아주 멋진 하루를 말해요.',
  vocab_02: '소확행. 일상 속에서 작지만 확실하게 느끼는 기쁨을 뜻해요.',
  vocab_03: '억까. 이유 없이 억지로 트집 잡거나 탓하는 걸 줄인 말이에요.',
  vocab_04: '알잘딱깔센. 알아서 잘 딱 깔끔하고 재치 있게 척척 해낸다는 뜻이에요.',
  vocab_05: '티엠아이. 굳이 묻지 않은 것까지 아주 세세하게 들려주는 이야기를 말해요.',
  vocab_06: '꾸안꾸. 꾸민 듯 안 꾸민 듯 자연스럽게 단정하고 멋스러운 차림이에요.',
  vocab_07: '오운완. 오늘 운동 완료를 줄여서 반갑게 알리는 말이에요.',
  vocab_08: '점메추. 오늘 점심 메뉴 추천해 달라는 귀여운 줄임말이에요.',
  vocab_09: '완내스. 완전 내 취향이라는 뜻으로 마음에 쏙 들 때 써요.',
  vocab_10: '별다줄. 별걸 다 줄여 말한다는 뜻으로 웃으며 쓰는 표현이에요.',
  vocab_11: '키오스크. 식당이나 찻집에서 화면을 눌러 직접 주문하는 무인 기계예요.',
  vocab_12: '와이파이. 집 안에서 따로 부담 없이 편하게 쓰는 무선 인터넷이에요.',
  vocab_13: '혈당 스파이크. 식사 뒤에 혈당이 갑자기 확 올라갔다가 내려가는 현상이에요.',
  vocab_14: '큐알 무늬표. 사진기로 비추면 바로 연결되는 네모난 흑백 무늬 표식이에요.',
  vocab_15: '블루투스. 선 없이 휴대폰과 이어폰이나 소리통을 연결해 주는 기능이에요.',
  vocab_16: '새 단장. 쓰던 화면을 더 편하고 안전한 새 모습으로 갈아입히는 일이에요.',
  vocab_17: '저속노화. 규칙적인 식사와 걷기로 몸을 천천히 건강하게 가꾸는 생활이에요.',
  vocab_18: '근력 저축. 허벅지와 종아리 힘을 매일 조금씩 길러 두는 건강한 습관이에요.',
  vocab_19: '스미싱 문자. 택배나 가족인 척 속여 수상한 주소를 누르게 하는 문자예요.',
  vocab_20: '수분 보충. 목이 마르기 전에 미지근한 물을 조금씩 자주 마시는 습관이에요.',
  vocab_21: '호롱불. 옛날 전기가 귀하던 시절 심지에 기름을 적셔 밝히던 작은 등불이에요.',
  vocab_22: '연탄집게. 아궁이나 난로에 구멍 뚫린 연탄을 갈아 넣을 때 쓰던 쇠집게예요.',
  vocab_23: '양은도시락. 겨울 교실 난로 위에 층층이 올려 따뜻하게 데워 먹던 노란 도시락이에요.',
  vocab_24: '뻥튀기. 장날 아저씨가 큰 소리를 내며 쌀이나 옥수수를 바삭하게 튀겨 주던 간식이에요.',
  vocab_25: '흰 고무신. 명절이나 소풍날 새하얗게 빨아 신던 정겨운 옛날 신발이에요.',
  vocab_26: '장독대. 볕 잘 드는 마당 한쪽에 된장과 고추장 항아리를 정갈하게 모아 둔 자리예요.',
  vocab_27: '아궁이. 가마솥에 밥을 짓고 온돌방을 데우기 위해 불을 지피던 부엌 자리예요.',
  vocab_28: '전축. 까만 동그란 음반에 바늘을 올려 음악을 듣던 옛날 축음기예요.',
  vocab_29: '뽑기 달고나. 연탄불 국자에 설탕과 소다를 녹여 별 모양을 찍어 먹던 골목 간식이에요.',
  vocab_30: '공기놀이. 다섯 개의 작은 돌을 던지고 받으며 마루에서 놀던 옛놀이예요.',
  greet_01: '어머니, 봄바람처럼 포근하고 상쾌한 아침이에요.',
  greet_02: '어머니, 시원한 물 한 잔으로 건강하게 시작하는 아침이에요.',
  greet_03: '어머니, 맑은 가을 하늘처럼 평안하고 기분 좋은 아침이에요.',
  greet_04: '어머니, 따뜻한 차 한 잔과 함께 포근한 아침 맞이하세요.',
  greet_05: '어머니, 포근한 오후예요. 잠깐 기지개 한 번 켜시고 물도 한 모금 드세요.',
  greet_06: '어머니, 오늘 하루도 참 수고 많으셨어요. 편안하고 따뜻한 저녁 보내세요.',
  praise_01: '어머나, 딱 맞히셨어요. 흥겨운 아리랑 가락이 절로 떠오르네요.',
  praise_02: '눈썰미가 정말 대단하세요. 아궁이 옆 연탄집게를 단번에 찾으셨어요.',
  praise_03: '정답이에요. 이제 손주와 요즘 말로도 척척 통하시겠어요.',
  praise_04: '멋지게 맞히셨어요. 향긋한 백도라지 나물 냄새가 나는 듯해요.',
  praise_05: '역시 지혜가 가득하세요. 정겨운 속담을 척척 맞히셨어요.',
  praise_06: '딱 맞히셨어요. 오늘도 따뜻한 소확행이 가득하시길 바라요.',
};

function buildClipEntry(clip: VoicePackClipEntry): VoiceScriptClipEntry {
  const rawScript = CLIP_RAW_SCRIPTS_42[clip.clipId] ?? clip.appEntryId;
  const refined = refineSeniorSpeechScript088(rawScript, TIER2_SENIOR_TTS_RATE);
  const retroBusKey = REGISTRY_ID_TO_RETRO_ALIAS[clip.clipId];
  return {
    clipId: clip.clipId,
    category: clip.category,
    ...(retroBusKey ? {retroBusKey} : {}),
    appEntryId: clip.appEntryId,
    appAudioUri: clip.appAudioUri,
    durationSec: clip.durationSec,
    rawScript,
    refinedFallbackScript088: refined.refinedText,
  };
}

export const VOICE_SCRIPT_CLIPS_42: readonly VoiceScriptClipEntry[] =
  VOICEPACK_V1_CLIPS.map(buildClipEntry);

const VOICE_SCRIPT_BY_KEY: ReadonlyMap<string, VoiceScriptClipEntry> = (() => {
  const map = new Map<string, VoiceScriptClipEntry>();
  for (const entry of VOICE_SCRIPT_CLIPS_42) {
    map.set(entry.clipId, entry);
    map.set(entry.appAudioUri, entry);
    if (entry.retroBusKey) {
      map.set(entry.retroBusKey, entry);
    }
  }
  return map;
})();

/**
 * 42클립 Fun-CosyVoice3 보이스팩 키 조회:
 * - 정식 레지스트리 키(vocab_01..30, greet_01..06, praise_01..06)
 * - Pod-Bus 별칭 키(retro_01..06 -> vocab_21..26)
 * - 번들 파일명(v5_word_*.m4a 등) 모두 지원한다.
 */
export function resolveVoiceScriptClip(
  keyOrUri: string | null | undefined,
): VoiceScriptClipEntry | undefined {
  if (typeof keyOrUri !== 'string') {
    return undefined;
  }
  const clean = keyOrUri.trim();
  if (clean.length === 0) {
    return undefined;
  }
  return VOICE_SCRIPT_BY_KEY.get(clean);
}

/**
 * Tier-1 로컬 42클립(.m4a) 우선 -> 미매핑·동적 문구는 Tier-2 0.88x 어르신 맞춤 낭독 계획을 반환한다.
 */
export function buildSeniorVoicePlan(input: {
  readonly clipKey?: string | null;
  readonly rawText: string;
  readonly slow?: boolean;
}): SeniorVoicePlan {
  const matched = resolveVoiceScriptClip(input.clipKey);
  const refined = refineSeniorSpeechScript088(
    input.rawText,
    input.slow ? TIER2_SENIOR_SLOW_RATE : TIER2_SENIOR_TTS_RATE,
  );

  if (matched) {
    const targetRate = input.slow ? TIER2_SENIOR_SLOW_RATE : TIER1_VOICEPACK_MASTER_RATE;
    return {
      tier: 'tier1-studio',
      clipId: matched.clipId,
      bundledAssetUri: matched.appAudioUri,
      rate: targetRate,
      iosRate: Number((targetRate * 0.5).toFixed(3)),
      androidRate: targetRate,
      spokenText: refined.refinedText || matched.refinedFallbackScript088,
      estimatedSec: matched.durationSec,
    };
  }

  return {
    tier: 'tier2-tts-088',
    rate: refined.timing.rate,
    iosRate: refined.timing.iosRate,
    androidRate: refined.timing.androidRate,
    spokenText: refined.refinedText,
    estimatedSec: refined.timing.estimatedSec,
  };
}
