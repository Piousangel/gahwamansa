/**
 * 가화만사성 v5.0 "이번 주 가족 목소리 추억 엽서" 공유 카드 모델 & 안전 공유 브리지.
 * - 한 주간 주고받은 가족 목소리 수·따뜻한 한마디·계절 동백 낙관을 담은 한지 카드 데이터를 생성한다.
 * - 개인 전화번호·이메일·인증 토큰·서명 링크·초대번호 등 민감 정보(PII/토큰) 노출 0건을 강제한다.
 * - 안전한 React Native Share.share 브리지를 주입/폴백 구조로 제공한다.
 */

export type PostcardSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SeasonalCamelliaSeal {
  readonly season: PostcardSeason;
  readonly sealTitleKo: string;
  readonly sealCharacter: '봄' | '여름' | '가을' | '겨울';
  readonly stampCaptionKo: string;
  readonly paperBgHex: '#F5EFE6';
  readonly camelliaHex: '#B84A39';
  readonly inkHex: '#241F1C';
  readonly pineHex: '#3B4A34';
}

export const SEASONAL_CAMELLIA_SEALS: Readonly<Record<PostcardSeason, SeasonalCamelliaSeal>> = {
  spring: {
    season: 'spring',
    sealTitleKo: '봄 동백 낙관',
    sealCharacter: '봄',
    stampCaptionKo: '봄바람과 함께 피어난 동백',
    paperBgHex: '#F5EFE6',
    camelliaHex: '#B84A39',
    inkHex: '#241F1C',
    pineHex: '#3B4A34',
  },
  summer: {
    season: 'summer',
    sealTitleKo: '여름 동백 낙관',
    sealCharacter: '여름',
    stampCaptionKo: '푸른 잎 사이로 머문 여름 온기',
    paperBgHex: '#F5EFE6',
    camelliaHex: '#B84A39',
    inkHex: '#241F1C',
    pineHex: '#3B4A34',
  },
  autumn: {
    season: 'autumn',
    sealTitleKo: '가을 동백 낙관',
    sealCharacter: '가을',
    stampCaptionKo: '가을 햇살에 익어가는 가족 정담',
    paperBgHex: '#F5EFE6',
    camelliaHex: '#B84A39',
    inkHex: '#241F1C',
    pineHex: '#3B4A34',
  },
  winter: {
    season: 'winter',
    sealTitleKo: '겨울 동백 낙관',
    sealCharacter: '겨울',
    stampCaptionKo: '눈 속에서도 붉게 피어난 겨울 동백',
    paperBgHex: '#F5EFE6',
    camelliaHex: '#B84A39',
    inkHex: '#241F1C',
    pineHex: '#3B4A34',
  },
} as const;

export const WEEKLY_POSTCARD_TITLE_KO = '이번 주 가족 목소리 추억 엽서';
const DEFAULT_WARM_QUOTE_KO = '서로의 목소리가 모여 포근하고 든든한 한 주가 되었어요.';
const DEFAULT_FAMILY_NAME_KO = '우리 가족';

/**
 * 민감 정보(전화번호, 주민등록번호, 이메일, JWT/Bearer/API 토큰, 인증 파라미터 URL) 탐지 패턴.
 */
const SENSITIVE_PII_OR_TOKEN_PATTERNS: readonly RegExp[] = [
  /(?:\+?82[-\s.]?)?0?1[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g,
  /\b0(?:2|[3-6]\d)[-\s.]?\d{3,4}[-\s.]?\d{4}\b/g,
  /\b\d{6}[-\s]?\d{7}\b/g,
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]{6,})?\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\b(?:access_token|refresh_token|id_token|api_key|apikey|secret|token|sig|signature|auth)\s*[:=]\s*[^\s&]+/gi,
  /\b(?:sk|pk|sb|ghp|ya29)_[A-Za-z0-9_-]{8,}\b/g,
  /https?:\/\/[^\s]*?(?:token|auth|sig|key|password)=[^\s]*/gi,
];

export function containsSensitivePiiOrToken(text: string): boolean {
  return SENSITIVE_PII_OR_TOKEN_PATTERNS.some(pattern => {
    pattern.lastIndex = 0;
    return pattern.test(text);
  });
}

export function sanitizePostcardShareText(raw: string, fallback: string = ''): string {
  let cleaned = raw;
  for (const pattern of SENSITIVE_PII_OR_TOKEN_PATTERNS) {
    pattern.lastIndex = 0;
    cleaned = cleaned.replace(pattern, '');
  }
  cleaned = cleaned.replace(/\s{2,}/g, ' ').trim();
  if (!cleaned) {
    return fallback;
  }
  return cleaned;
}

export function resolvePostcardSeason(date: Date = new Date()): PostcardSeason {
  const month = date.getMonth() + 1;
  if (month >= 3 && month <= 5) {
    return 'spring';
  }
  if (month >= 6 && month <= 8) {
    return 'summer';
  }
  if (month >= 9 && month <= 11) {
    return 'autumn';
  }
  return 'winter';
}

export function formatKoreanDurationSummary(totalSeconds: number): string {
  const safeSec = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  if (safeSec === 0) {
    return '따뜻한 목소리를 기다리고 있어요';
  }
  const minutes = Math.floor(safeSec / 60);
  const seconds = safeSec % 60;
  if (minutes === 0) {
    return `총 ${seconds}초의 목소리`;
  }
  if (seconds === 0) {
    return `총 ${minutes}분의 목소리`;
  }
  return `총 ${minutes}분 ${seconds}초의 목소리`;
}

export interface BuildWeeklyPostcardInput {
  readonly familyName?: string;
  readonly weekLabelKo?: string;
  readonly parentVoiceCount: number;
  readonly childVoiceCount: number;
  readonly totalDurationSec?: number;
  readonly warmHighlightQuote?: string;
  readonly season?: PostcardSeason;
  readonly referenceDate?: Date;
}

export interface WeeklyPostcardSharePayload {
  readonly title: string;
  readonly message: string;
}

export interface WeeklyFamilyPostcardData {
  readonly cardTitleKo: string;
  readonly familyNameKo: string;
  readonly weekLabelKo: string;
  readonly parentVoiceCount: number;
  readonly childVoiceCount: number;
  readonly totalVoiceCount: number;
  readonly totalDurationLabelKo: string;
  readonly warmHighlightQuoteKo: string;
  readonly seal: SeasonalCamelliaSeal;
  readonly piiVerifiedClean: true;
  readonly sharePayload: WeeklyPostcardSharePayload;
}

function clampCount(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

function buildDefaultWeekLabel(date: Date): string {
  const month = date.getMonth() + 1;
  const weekOfMonth = Math.min(5, Math.floor((date.getDate() - 1) / 7) + 1);
  const ordinals = ['첫째', '둘째', '셋째', '넷째', '다섯째'] as const;
  return `${month}월 ${ordinals[weekOfMonth - 1]} 주`;
}

export function buildWeeklyFamilyPostcard(
  input: BuildWeeklyPostcardInput,
): WeeklyFamilyPostcardData {
  const referenceDate = input.referenceDate ?? new Date();
  const season = input.season ?? resolvePostcardSeason(referenceDate);
  const seal = SEASONAL_CAMELLIA_SEALS[season];

  const parentVoiceCount = clampCount(input.parentVoiceCount);
  const childVoiceCount = clampCount(input.childVoiceCount);
  const totalVoiceCount = parentVoiceCount + childVoiceCount;

  const familyNameKo = sanitizePostcardShareText(
    input.familyName ?? '',
    DEFAULT_FAMILY_NAME_KO,
  );
  const weekLabelKo = sanitizePostcardShareText(
    input.weekLabelKo ?? '',
    buildDefaultWeekLabel(referenceDate),
  );
  const warmHighlightQuoteKo = sanitizePostcardShareText(
    input.warmHighlightQuote ?? '',
    DEFAULT_WARM_QUOTE_KO,
  );
  const totalDurationLabelKo = formatKoreanDurationSummary(input.totalDurationSec ?? 0);

  const countLine =
    totalVoiceCount > 0
      ? `이번 주에 주고받은 가족 목소리 ${totalVoiceCount}통 (${totalDurationLabelKo})`
      : '이번 주 첫 가족 목소리 엽서를 함께 열어 보세요';

  const rawMessage = [
    `[${WEEKLY_POSTCARD_TITLE_KO}]`,
    `${weekLabelKo} · ${familyNameKo} (${seal.sealTitleKo})`,
    countLine,
    `따뜻한 한마디: "${warmHighlightQuoteKo}"`,
    '가화만사성에서 온 가족의 따뜻한 목소리를 오래오래 간직해요.',
  ].join('\n');

  const safeMessage = sanitizePostcardShareText(rawMessage, WEEKLY_POSTCARD_TITLE_KO);

  return {
    cardTitleKo: WEEKLY_POSTCARD_TITLE_KO,
    familyNameKo,
    weekLabelKo,
    parentVoiceCount,
    childVoiceCount,
    totalVoiceCount,
    totalDurationLabelKo,
    warmHighlightQuoteKo,
    seal,
    piiVerifiedClean: true,
    sharePayload: {
      title: WEEKLY_POSTCARD_TITLE_KO,
      message: safeMessage,
    },
  };
}

export interface NativeShareActionResult {
  readonly action?: string;
}

export type PostcardShareBridge = (payload: {
  readonly title?: string;
  readonly message: string;
}) => Promise<NativeShareActionResult>;

export interface ShareWeeklyPostcardResult {
  readonly status: 'shared' | 'dismissed' | 'unavailable';
  readonly payload: WeeklyPostcardSharePayload;
  readonly feedbackKo: string;
}

async function defaultReactNativeShare(payload: {
  readonly title?: string;
  readonly message: string;
}): Promise<NativeShareActionResult> {
  // Node 단독 테스트 환경에서도 import 오류 없이 안전하게 동작하도록 지연 로드한다.
  const rn = require('react-native') as {
    Share?: {
      share(content: {title?: string; message: string}): Promise<NativeShareActionResult>;
    };
  };
  if (!rn.Share?.share) {
    throw new Error('share_unavailable');
  }
  return rn.Share.share(payload);
}

/**
 * 1탭 공유 실행 브리지.
 * - 호출 직전 민감 정보(전화번호/토큰) 재검증을 수행해 유출 0건을 보장한다.
 */
export async function shareWeeklyFamilyPostcard(
  card: WeeklyFamilyPostcardData,
  shareBridge: PostcardShareBridge = defaultReactNativeShare,
): Promise<ShareWeeklyPostcardResult> {
  const safeTitle = sanitizePostcardShareText(
    card.sharePayload.title,
    WEEKLY_POSTCARD_TITLE_KO,
  );
  const safeMessage = sanitizePostcardShareText(
    card.sharePayload.message,
    WEEKLY_POSTCARD_TITLE_KO,
  );
  const payload: WeeklyPostcardSharePayload = {
    title: safeTitle,
    message: safeMessage,
  };

  try {
    const res = await shareBridge(payload);
    if (res?.action === 'dismissedAction') {
      return {
        status: 'dismissed',
        payload,
        feedbackKo: '공유를 잠시 멈췄어요. 원하실 때 언제든 다시 나눌 수 있어요.',
      };
    }
    return {
      status: 'shared',
      payload,
      feedbackKo: '가족에게 이번 주 추억 엽서를 나누었어요.',
    };
  } catch {
    return {
      status: 'unavailable',
      payload,
      feedbackKo: '지금은 공유 창을 열기 어려워요. 잠시 뒤 다시 눌러 주세요.',
    };
  }
}
