import type {ImageSourcePropType} from 'react-native';
import {
  STAGE_A_PHOTOS,
  STAGE_A_SUNDAY_ARCHIVE,
  type LivingFrameEntry,
  type SundayInterviewArchiveItem,
} from '../data/stageADemoData';
import {
  buildMonthlyMagazine,
  MAGAZINE_MAX_PHOTOS,
  MAGAZINE_PAGE_COUNT,
  type MagazineParticipantInput,
  type MagazinePhotoInput,
  type MonthlyMagazineDocument,
} from './magazineLayoutCore';
import {getSundayStoryMeta} from './sundayStoryEngine';
import {
  SUNDAY_EXTRA_FORBIDDEN_TERMS,
  SUNDAY_FORBIDDEN_WORDS_38,
  auditSundayStoryCopy,
} from './sundayStoryPolicy';

export type CalendarSeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type BookletSlotRole = 'cover' | 'opening_letter' | 'photo_spread' | 'sunday_story';
export type BookletSlotStatus = 'curated' | 'editorial_rest';
export type BookletReadinessStage = 'gathering' | 'ready_with_rest' | 'rich_edition';
export type BookletCurationScope = 'month' | 'season';

export interface FamilyCalendarSelection {
  readonly scope: BookletCurationScope;
  readonly seasonId: CalendarSeasonId;
  readonly month: number;
  readonly year?: number;
}

export const BOOKLET_CURATED_SLOT_COUNT = 15;
export const MAX_CALENDAR_CAPTION_CHARS = 180;
export const MAX_CALENDAR_SUMMARY_CHARS = 120;
export const MAX_CALENDAR_SENDER_CHARS = 24;

export interface CalendarSeasonSpec {
  readonly id: CalendarSeasonId;
  readonly label: string;
  readonly periodLabel: string;
  readonly subtitle: string;
  readonly months: readonly [number, number, number];
}

export const CALENDAR_SEASONS: readonly CalendarSeasonSpec[] = [
  {
    id: 'spring',
    label: '봄',
    periodLabel: '3월 · 4월 · 5월',
    subtitle: '꽃잎과 새 바람이 머무는 계절',
    months: [3, 4, 5],
  },
  {
    id: 'summer',
    label: '여름',
    periodLabel: '6월 · 7월 · 8월',
    subtitle: '초록 그늘과 햇살이 깊은 계절',
    months: [6, 7, 8],
  },
  {
    id: 'autumn',
    label: '가을',
    periodLabel: '9월 · 10월 · 11월',
    subtitle: '단풍과 넉넉한 식탁의 계절',
    months: [9, 10, 11],
  },
  {
    id: 'winter',
    label: '겨울',
    periodLabel: '12월 · 1월 · 2월',
    subtitle: '따뜻한 방과 차 한 잔의 계절',
    months: [12, 1, 2],
  },
] as const;

const MONTH_SOLAR_TERM_LABELS: Readonly<Record<number, string>> = {
  1: '소한 · 새해 첫 문장',
  2: '입춘 · 봄을 기다리는 마루',
  3: '춘분 · 꽃망울과 산책',
  4: '청명 · 봄빛 나들이',
  5: '입하 · 어버이 달의 온기',
  6: '망종 · 초여름 바람',
  7: '소서 · 푸른 여름 그늘',
  8: '입추 · 늦여름 저녁 하늘',
  9: '추분 · 한가위 식탁',
  10: '한로 · 단풍 물든 길',
  11: '입동 · 김장과 따뜻한 국',
  12: '동지 · 한 해를 엮는 겨울',
};

const EDITORIAL_REST_TEMPLATES: readonly {readonly title: string; readonly excerpt: string}[] = [
  {
    title: '한지 여백 · 손글씨 메모',
    excerpt: '인쇄된 면지 위에 가족의 짧은 인사나 날짜를 직접 적어 둘 수 있는 쉼표 지면이에요',
  },
  {
    title: '계절의 쉼표 · 짧은 기억',
    excerpt: '사진 사이 숨을 고르는 편집 여백으로, 다음 소식이 모이면 자연스럽게 채워져요',
  },
  {
    title: '여백 지면 · 따뜻한 한 줄',
    excerpt: '여백이 있어 큰 글씨와 사진이 더 편안하게 읽히는 면지 구성이에요',
  },
];

const DEFAULT_KST_OFFSET_MIN = 540;
const MIN_TZ_OFFSET_MIN = -720;
const MAX_TZ_OFFSET_MIN = 840;
const MIN_SAFE_EPOCH_MS = 0; // 1970-01-01T00:00:00Z
const MAX_SAFE_EPOCH_MS = 4_102_444_800_000; // 2100-01-01T00:00:00Z
const FALLBACK_DEFAULT_YEAR = 2026;

// H-2 & L-2: PII 및 외부 링크 전면 차단 패턴 (ASCII 접두어·콜론·한글 직결·무하이픈·외국인 5~8·+82 국제전화·공백/무구분 계좌·카드·이메일·Bare URL 포함)
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+/g;
const PROTOCOL_OR_WWW_URL_RE = /(?:https?:\/\/|www\.)[^\s<>"')]+/gi;
const BARE_DOMAIN_PATH_URL_RE =
  /(^|[^a-zA-Z0-9._%+-])(?:[a-zA-Z0-9-]+\.)+(?:com|net|org|kr|co\.kr|io|ly|me|app|dev|xyz|shop|site|link|info|biz)(?:\/[^\s<>"')]*)?(?=$|[\s.,;:)\]}"'])/gi;
const RRN_HYPHEN_RE = /(^|[^0-9])(\d{6}\s*-\s*[1-8]\d{6})(?![0-9])/g;
const RRN_COMPACT_RE = /(^|[^0-9])(\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[1-8]\d{6})(?![0-9])/g;
const INTL_KR_PHONE_RE =
  /(^|[^0-9+])(?:\+|00)82[-\s.]?(?:0)?(?:1[016789]|2|[3-6]\d)[-\s.]?\d{3,4}[-\s.]?\d{4}(?![0-9])/g;
const KOREAN_MOBILE_RE = /(^|[^0-9])(01[016789][-\s.]?\d{3,4}[-\s.]?\d{4})(?![0-9])/g;
const KOREAN_LANDLINE_RE = /(^|[^0-9])(0(?:2|[3-6]\d)[-\s.]?\d{3,4}[-\s.]?\d{4})(?![0-9])/g;
const CARD_NUMBER_RE = /(^|[^0-9])(\d{4}[-\s]\d{4}[-\s]\d{4}[-\s]\d{4})(?![0-9])/g;
const BANK_DELIMITED_RE = /(^|[^0-9])(\d{3,4}[-\s]\d{2,6}[-\s]\d{4,7}(?:[-\s]\d{1,3})?)(?![0-9])/g;
const BANK_OR_CARD_COMPACT_RE = /(^|[^0-9])(\d{10,16})(?![0-9])/g;

const ALL_FORBIDDEN_TOKENS: readonly string[] = [
  ...SUNDAY_FORBIDDEN_WORDS_38,
  ...SUNDAY_EXTRA_FORBIDDEN_TERMS,
];

export interface FamilyCalendarPhotoInput {
  readonly id?: string;
  readonly senderName?: string;
  readonly senderRoleLabel?: string;
  readonly dateLabel?: string;
  readonly createdAt?: string | number;
  readonly year?: number;
  readonly month?: number;
  readonly caption?: string;
  readonly voiceTranscript?: string;
  readonly voiceDurationSec?: number;
  readonly hasVoice?: boolean;
  readonly photo?: ImageSourcePropType;
  readonly photoAlt?: string;
  readonly thumbLabel?: string;
}

export interface FamilyCalendarVoiceLetterInput {
  readonly id?: string;
  readonly senderName?: string;
  readonly senderRoleLabel?: string;
  readonly dateLabel?: string;
  readonly createdAt?: string | number;
  readonly year?: number;
  readonly month?: number;
  readonly transcript?: string;
  readonly durationSec?: number;
}

export interface FamilySeasonalCalendarInput {
  readonly photos?: readonly (LivingFrameEntry | FamilyCalendarPhotoInput)[] | null;
  readonly voiceLetters?: readonly FamilyCalendarVoiceLetterInput[] | null;
  readonly sundayStories?: readonly SundayInterviewArchiveItem[] | null;
  readonly referenceNowMs?: number;
  readonly tzOffsetMin?: number;
  readonly targetYear?: number;
  readonly familyName?: string;
}

export interface NormalizedCalendarPhoto {
  readonly id: string;
  readonly year: number;
  readonly month: number;
  readonly senderName: string;
  readonly senderRoleLabel: string;
  readonly dateLabel: string;
  readonly caption: string;
  readonly hasVoice: boolean;
  readonly voiceDurationSec: number;
  readonly photo: ImageSourcePropType;
  readonly photoAlt: string;
}

export interface NormalizedCalendarVoiceLetter {
  readonly id: string;
  readonly year: number;
  readonly month: number;
  readonly senderName: string;
  readonly senderRoleLabel: string;
  readonly dateLabel: string;
  readonly transcript: string;
  readonly durationSec: number;
}

export interface NormalizedCalendarSundayStory {
  readonly week: number;
  readonly year: number;
  readonly month: number;
  readonly chapterTitle: string;
  readonly question: string;
  readonly recordedDate: string;
  readonly durationLabel: string;
  readonly editedTranscript: string;
  readonly holidayTag: string;
  readonly seasonLabel: string;
}

export interface FamilyCalendarMonthSummary {
  readonly year: number;
  readonly month: number;
  readonly monthLabel: string;
  readonly seasonId: CalendarSeasonId;
  readonly seasonLabel: string;
  readonly solarTermLabel: string;
  readonly photoCount: number;
  readonly voiceCount: number;
  readonly sundayStoryCount: number;
  readonly totalMoments: number;
  readonly warmSummary: string;
  readonly highlightCaption?: string;
  readonly photos: readonly NormalizedCalendarPhoto[];
  readonly voiceLetters: readonly NormalizedCalendarVoiceLetter[];
  readonly sundayStories: readonly NormalizedCalendarSundayStory[];
}

export interface FamilyCalendarSeasonSummary {
  readonly id: CalendarSeasonId;
  readonly label: string;
  readonly periodLabel: string;
  readonly subtitle: string;
  readonly months: readonly FamilyCalendarMonthSummary[];
  readonly photoCount: number;
  readonly voiceCount: number;
  readonly sundayStoryCount: number;
  readonly totalMoments: number;
  readonly warmSummary: string;
}

export interface FamilySeasonalCalendar {
  readonly familyName: string;
  readonly referenceYear: number;
  readonly referenceMonth: number;
  readonly referenceSeasonId: CalendarSeasonId;
  readonly availableYears: readonly number[];
  readonly seasons: readonly FamilyCalendarSeasonSummary[];
  readonly monthsByNumber: Readonly<Record<number, FamilyCalendarMonthSummary>>;
  readonly allPhotos: readonly NormalizedCalendarPhoto[];
  readonly allVoiceLetters: readonly NormalizedCalendarVoiceLetter[];
  readonly allSundayStories: readonly NormalizedCalendarSundayStory[];
  readonly totalPhotoCount: number;
  readonly totalVoiceCount: number;
  readonly totalSundayStoryCount: number;
  readonly totalMoments: number;
  readonly activeMonthCount: number;
  readonly localDemoNotice: string;
}

export interface BookletCurationSlot {
  readonly pageNumber: number; // 1..15
  readonly role: BookletSlotRole;
  readonly slotLabel: string;
  readonly status: BookletSlotStatus;
  readonly statusLabel: string;
  readonly title: string;
  readonly excerpt: string;
  readonly itemCount: number;
  readonly senderLine?: string;
  readonly dateLabel?: string;
  readonly hasVoiceQr: boolean;
  readonly photo?: ImageSourcePropType;
  readonly photoAlt?: string;
  readonly sundayWeek?: number;
}

export interface MonthlyBookletCuration {
  readonly scope: BookletCurationScope;
  readonly year: number;
  readonly winterEndYear?: number;
  readonly month: number;
  readonly seasonId: CalendarSeasonId;
  readonly seasonLabel: string;
  readonly title: string;
  readonly issueLabel: string;
  readonly totalBookletPages: 16;
  readonly curatedSlotCount: 15;
  readonly curatedCount: number;
  readonly editorialRestCount: number;
  readonly readinessStage: BookletReadinessStage;
  readonly readinessLabel: string;
  readonly readinessDescription: string;
  readonly singleCopyOrderNotice: string;
  readonly backCoverNote: string;
  readonly clampedMonthFallback: boolean;
  readonly slots: readonly BookletCurationSlot[];
  readonly voiceCount: number;
  readonly warmSummary: string;
  readonly sourcePhotos: readonly NormalizedCalendarPhoto[];
  readonly sourceVoiceLetters: readonly NormalizedCalendarVoiceLetter[];
  readonly sourceSundayStories: readonly NormalizedCalendarSundayStory[];
  readonly sourceSundayStory?: NormalizedCalendarSundayStory;
}

export interface FamilyCalendarCopyAuditResult {
  readonly passed: boolean;
  readonly hits: readonly string[];
}

function isBidiOrControlCode(code: number): boolean {
  if ((code >= 0x00 && code <= 0x1f) || (code >= 0x7f && code <= 0x9f)) {
    return true;
  }
  if (
    code === 0x061c ||
    code === 0x200e ||
    code === 0x200f ||
    code === 0xfeff ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069)
  ) {
    return true;
  }
  return false;
}

/**
 * 제어문자·BiDi 제어문자 및 단독 서로게이트(lone surrogate)를 제거한다.
 */
export function stripControlAndBidiChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (isBidiOrControlCode(code)) {
      out += ' ';
      continue;
    }
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += input[i] + input[i + 1];
        i += 1;
      } else {
        out += ' ';
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      out += ' ';
      continue;
    }
    out += input[i];
  }
  return out;
}

/**
 * M-1: 코드포인트(이모지 서로게이트 쌍) 안전 절단.
 * - UTF-16 `.length <= maxUnits`를 지키면서 서로게이트 쌍을 절대 반으로 자르지 않는다.
 */
function truncateCodePointSafe(text: string, maxUnits: number): string {
  const safeMax = Number.isFinite(maxUnits) ? Math.max(2, Math.trunc(maxUnits)) : MAX_CALENDAR_CAPTION_CHARS;
  if (text.length <= safeMax) {
    return text;
  }
  const budget = safeMax - 1; // 말줄임표 '…'(1 unit) 공간 확보
  let acc = '';
  for (const cp of Array.from(text)) {
    if (acc.length + cp.length > budget) {
      break;
    }
    acc += cp;
  }
  const trimmed = acc.trimEnd();
  return trimmed.length > 0 ? `${trimmed}…` : '…';
}

export function maskCalendarPii(input: string): string {
  return input
    .replace(EMAIL_RE, '[이메일 보호]')
    .replace(PROTOCOL_OR_WWW_URL_RE, '[외부 링크 보호]')
    .replace(BARE_DOMAIN_PATH_URL_RE, '$1[외부 링크 보호]')
    .replace(RRN_HYPHEN_RE, '$1[개인정보 보호]')
    .replace(RRN_COMPACT_RE, '$1[개인정보 보호]')
    .replace(INTL_KR_PHONE_RE, '$1[연락처 보호]')
    .replace(KOREAN_MOBILE_RE, '$1[연락처 보호]')
    .replace(KOREAN_LANDLINE_RE, '$1[연락처 보호]')
    .replace(CARD_NUMBER_RE, '$1[계좌 보호]')
    .replace(BANK_DELIMITED_RE, '$1[계좌 보호]')
    .replace(BANK_OR_CARD_COMPACT_RE, '$1[계좌 보호]');
}

function scrubForbiddenTokens(input: string): string {
  let cleaned = input.replace(/[\u0021\uFF01]+/g, '.');
  for (const token of ALL_FORBIDDEN_TOKENS) {
    if (cleaned.includes(token)) {
      cleaned = cleaned.split(token).join(' ');
    }
  }
  return cleaned;
}

export function sanitizeCalendarText(
  raw: unknown,
  fallback: string,
  maxChars: number = MAX_CALENDAR_CAPTION_CHARS,
): string {
  const safeMax = Number.isFinite(maxChars) ? Math.max(2, Math.trunc(maxChars)) : MAX_CALENDAR_CAPTION_CHARS;
  const safeFallback = scrubForbiddenTokens(maskCalendarPii(stripControlAndBidiChars(fallback)))
    .replace(/\s+/g, ' ')
    .trim();

  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return truncateCodePointSafe(safeFallback, safeMax);
  }

  const cleaned = scrubForbiddenTokens(maskCalendarPii(stripControlAndBidiChars(raw)))
    .replace(/\s+/g, ' ')
    .trim();

  const resolved = cleaned.length > 0 ? cleaned : safeFallback;
  return truncateCodePointSafe(resolved, safeMax);
}

/**
 * 계절 달력·소책자 출력 문구 전수 정책 감사기.
 * - 레포 38종 금지어 + 추가 정책 금지어 + 감탄부호 + 주민/외국인번호·국내/국제전화·계좌/카드·이메일·외부 URL·제어/BiDi/서로게이트 차단.
 */
export function auditFamilyCalendarCopy(text: string): FamilyCalendarCopyAuditResult {
  const baseAudit = auditSundayStoryCopy(text);
  const hits: string[] = [...baseAudit.hits];

  if (new RegExp(EMAIL_RE.source).test(text)) {
    hits.push('pii:email');
  }
  if (
    new RegExp(PROTOCOL_OR_WWW_URL_RE.source, 'i').test(text) ||
    new RegExp(BARE_DOMAIN_PATH_URL_RE.source, 'i').test(text)
  ) {
    hits.push('pii:url');
  }
  if (new RegExp(RRN_HYPHEN_RE.source).test(text) || new RegExp(RRN_COMPACT_RE.source).test(text)) {
    hits.push('pii:rrn');
  }
  if (
    new RegExp(INTL_KR_PHONE_RE.source).test(text) ||
    new RegExp(KOREAN_MOBILE_RE.source).test(text) ||
    new RegExp(KOREAN_LANDLINE_RE.source).test(text)
  ) {
    hits.push('pii:phone');
  }
  if (
    new RegExp(CARD_NUMBER_RE.source).test(text) ||
    new RegExp(BANK_DELIMITED_RE.source).test(text) ||
    new RegExp(BANK_OR_CARD_COMPACT_RE.source).test(text)
  ) {
    hits.push('pii:bank_account');
  }
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (isBidiOrControlCode(code)) {
      hits.push('control_or_bidi');
      break;
    }
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) {
        hits.push('lone_surrogate');
        break;
      }
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      hits.push('lone_surrogate');
      break;
    }
  }

  return {
    passed: hits.length === 0,
    hits,
  };
}

export function getSeasonForMonth(month: number): CalendarSeasonSpec {
  const safe = Number.isFinite(month) ? Math.max(1, Math.min(12, Math.trunc(month))) : 12;
  const found = CALENDAR_SEASONS.find(s => s.months.includes(safe));
  return found ?? CALENDAR_SEASONS[3];
}

function resolveSafeTzOffset(tzOffsetMin?: number): number {
  if (typeof tzOffsetMin !== 'number' || !Number.isFinite(tzOffsetMin)) {
    return DEFAULT_KST_OFFSET_MIN;
  }
  return Math.max(MIN_TZ_OFFSET_MIN, Math.min(MAX_TZ_OFFSET_MIN, Math.trunc(tzOffsetMin)));
}

function resolveReferenceYearMonth(
  referenceNowMs?: number,
  tzOffsetMin?: number,
): {readonly year: number; readonly month: number} {
  const safeTz = resolveSafeTzOffset(tzOffsetMin);
  const rawNow = referenceNowMs === undefined ? Date.now() : referenceNowMs;
  if (typeof rawNow !== 'number' || !Number.isFinite(rawNow)) {
    return {year: FALLBACK_DEFAULT_YEAR, month: 12};
  }
  if (rawNow < MIN_SAFE_EPOCH_MS || rawNow > MAX_SAFE_EPOCH_MS) {
    return {year: FALLBACK_DEFAULT_YEAR, month: 12};
  }
  const shifted = new Date(rawNow + safeTz * 60_000);
  if (Number.isNaN(shifted.getTime())) {
    return {year: FALLBACK_DEFAULT_YEAR, month: 12};
  }
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
  };
}

function parseIsoYearMonth(
  raw: string,
  tzOffsetMin: number,
): {readonly year: number; readonly month: number} | null {
  const trimmed = stripControlAndBidiChars(raw).trim();
  if (!trimmed || /^invalid\s*date$/i.test(trimmed)) {
    return null;
  }
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})(?:([T\s])(.+))?$/.exec(trimmed);
  if (!isoDateMatch) {
    return null;
  }
  const year = Number(isoDateMatch[1]);
  const month = Number(isoDateMatch[2]);
  const day = Number(isoDateMatch[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  if (!isoDateMatch[5]) {
    return {year, month};
  }
  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs) || parsedMs < MIN_SAFE_EPOCH_MS || parsedMs > MAX_SAFE_EPOCH_MS) {
    return null;
  }
  const shifted = new Date(parsedMs + tzOffsetMin * 60_000);
  if (Number.isNaN(shifted.getTime())) {
    return null;
  }
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
  };
}

function resolveSafeCalendarYearMonth(
  source: {
    readonly year?: unknown;
    readonly month?: unknown;
    readonly createdAt?: unknown;
    readonly dateLabel?: unknown;
    readonly recordedDate?: unknown;
  },
  fallbackYear: number,
  fallbackMonth: number,
  tzOffsetMin: number = DEFAULT_KST_OFFSET_MIN,
  referenceMonthForWinterSpan?: number,
): {readonly year: number; readonly month: number; readonly normalizedFallback: boolean} {
  const safeFallbackYear =
    Number.isInteger(fallbackYear) && fallbackYear >= 1970 && fallbackYear <= 2100
      ? fallbackYear
      : FALLBACK_DEFAULT_YEAR;
  const safeFallbackMonth =
    Number.isFinite(fallbackMonth) && Math.trunc(fallbackMonth) >= 1 && Math.trunc(fallbackMonth) <= 12
      ? Math.trunc(fallbackMonth)
      : 12;
  const safeWinterRefMonth =
    referenceMonthForWinterSpan !== undefined &&
    Number.isFinite(referenceMonthForWinterSpan) &&
    Math.trunc(referenceMonthForWinterSpan) >= 1 &&
    Math.trunc(referenceMonthForWinterSpan) <= 12
      ? Math.trunc(referenceMonthForWinterSpan)
      : safeFallbackMonth;
  const safeTz = resolveSafeTzOffset(tzOffsetMin);

  const explicitYear =
    typeof source.year === 'number' &&
    Number.isInteger(source.year) &&
    source.year >= 1970 &&
    source.year <= 2100
      ? source.year
      : undefined;

  if (typeof source.month === 'number' && Number.isInteger(source.month) && source.month >= 1 && source.month <= 12) {
    const inferredYear =
      explicitYear ??
      (source.month === 12 && safeWinterRefMonth <= 2
        ? Math.max(1970, safeFallbackYear - 1)
        : safeFallbackYear);
    return {
      year: inferredYear,
      month: source.month,
      normalizedFallback: false,
    };
  }

  if (typeof source.createdAt === 'number') {
    if (
      Number.isFinite(source.createdAt) &&
      source.createdAt >= MIN_SAFE_EPOCH_MS &&
      source.createdAt <= MAX_SAFE_EPOCH_MS
    ) {
      const shifted = new Date(source.createdAt + safeTz * 60_000);
      if (!Number.isNaN(shifted.getTime())) {
        return {
          year: explicitYear ?? shifted.getUTCFullYear(),
          month: shifted.getUTCMonth() + 1,
          normalizedFallback: false,
        };
      }
    }
  } else if (typeof source.createdAt === 'string') {
    const isoYM = parseIsoYearMonth(source.createdAt, safeTz);
    if (isoYM !== null) {
      return {
        year: explicitYear ?? isoYM.year,
        month: isoYM.month,
        normalizedFallback: false,
      };
    }
  }

  const labelCandidate =
    typeof source.dateLabel === 'string'
      ? source.dateLabel
      : typeof source.recordedDate === 'string'
        ? source.recordedDate
        : '';

  if (labelCandidate) {
    const cleanLabel = stripControlAndBidiChars(labelCandidate).trim();
    const korYearMatch = /(\d{4})\s*년/.exec(cleanLabel);
    const parsedYear = korYearMatch ? Number(korYearMatch[1]) : undefined;
    const validLabelYear =
      parsedYear !== undefined && Number.isInteger(parsedYear) && parsedYear >= 1970 && parsedYear <= 2100
        ? parsedYear
        : undefined;

    const korMonth = /(\d{1,2})\s*월/.exec(cleanLabel);
    if (korMonth) {
      const parsed = Number(korMonth[1]);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 12) {
        const inferredYear =
          explicitYear ??
          validLabelYear ??
          (parsed === 12 && safeWinterRefMonth <= 2
            ? Math.max(1970, safeFallbackYear - 1)
            : safeFallbackYear);
        return {
          year: inferredYear,
          month: parsed,
          normalizedFallback: false,
        };
      }
    }
    if (/(?:방금|오늘|어제|이번\s*주)/.test(cleanLabel)) {
      return {
        year: explicitYear ?? validLabelYear ?? safeFallbackYear,
        month: safeFallbackMonth,
        normalizedFallback: false,
      };
    }
  }

  return {
    year: explicitYear ?? safeFallbackYear,
    month: safeFallbackMonth,
    normalizedFallback: true,
  };
}

export function resolveSafeCalendarMonth(
  source: {
    readonly month?: unknown;
    readonly createdAt?: unknown;
    readonly dateLabel?: unknown;
    readonly recordedDate?: unknown;
  },
  fallbackMonth: number,
  tzOffsetMin: number = DEFAULT_KST_OFFSET_MIN,
): {readonly month: number; readonly normalizedFallback: boolean} {
  const resolved = resolveSafeCalendarYearMonth(source, FALLBACK_DEFAULT_YEAR, fallbackMonth, tzOffsetMin);
  return {month: resolved.month, normalizedFallback: resolved.normalizedFallback};
}

function monthFromSundayWeek(week: number): number {
  const clamped = Math.max(1, Math.min(52, Math.trunc(week)));
  return Math.max(1, Math.min(12, Math.ceil((clamped * 12) / 52)));
}

function buildMonthWarmSummary(
  photoCount: number,
  voiceCount: number,
  sundayStoryCount: number,
): string {
  const parts: string[] = [];
  if (photoCount > 0) {
    parts.push(`사진 ${photoCount}장`);
  }
  if (voiceCount > 0) {
    parts.push(`목소리 ${voiceCount}편`);
  }
  if (sundayStoryCount > 0) {
    parts.push(`일요 구술 ${sundayStoryCount}편`);
  }
  if (parts.length === 0) {
    return '펼쳐둘 계절의 첫 장면을 천천히 기다리고 있어요';
  }
  return `${parts.join(' · ')}이 차분히 모였어요`;
}

function buildSeasonWarmSummary(
  seasonLabel: string,
  photoCount: number,
  voiceCount: number,
  sundayStoryCount: number,
): string {
  const total = photoCount + voiceCount + sundayStoryCount;
  if (total === 0) {
    return `${seasonLabel}의 빛을 천천히 담아 둘 여백이 열려 있어요`;
  }
  const parts: string[] = [];
  if (photoCount > 0) {
    parts.push(`사진 ${photoCount}장`);
  }
  if (voiceCount > 0) {
    parts.push(`목소리 ${voiceCount}편`);
  }
  if (sundayStoryCount > 0) {
    parts.push(`일요 구술 ${sundayStoryCount}편`);
  }
  return `${seasonLabel} 책장에 ${parts.join(' · ')}이 쌓였어요`;
}

/**
 * 4계절·12개월 가족 기록 통합 달력 빌더.
 * - 사진, 음성 편지, 52주 일요일 구술 이야기를 한국 4계절(봄 3~5 / 여름 6~8 / 가을 9~11 / 겨울 12~2)로 묶는다.
 * - 항목별 연도를 보존하고 `targetYear`(기본 `referenceYear`) 기준으로 연도 경계를 분리해 다연도 혼선을 방지한다.
 * - 0건인 달/계절에도 죄책감·압박 표현 0건을 보장한다.
 */
export function buildFamilySeasonalCalendar(
  input?: FamilySeasonalCalendarInput | null,
): FamilySeasonalCalendar {
  const safeInput: FamilySeasonalCalendarInput = input && typeof input === 'object' ? input : {};
  const tzOffsetMin = resolveSafeTzOffset(safeInput.tzOffsetMin);
  const refYM = resolveReferenceYearMonth(safeInput.referenceNowMs, tzOffsetMin);
  const referenceYear =
    typeof safeInput.targetYear === 'number' &&
    Number.isInteger(safeInput.targetYear) &&
    safeInput.targetYear >= 1970 &&
    safeInput.targetYear <= 2100
      ? safeInput.targetYear
      : refYM.year;
  const referenceMonth = refYM.month;
  const referenceSeasonId = getSeasonForMonth(referenceMonth).id;
  const familyName = sanitizeCalendarText(safeInput.familyName, '우리 집', 32);

  const allPhotos: NormalizedCalendarPhoto[] = [];
  const allVoiceLetters: NormalizedCalendarVoiceLetter[] = [];
  const allSundayStories: NormalizedCalendarSundayStory[] = [];
  const yearsSet = new Set<number>([referenceYear]);

  const seenPhotoIds = new Set<string>();
  const rawPhotos = Array.isArray(safeInput.photos) ? safeInput.photos : [];
  rawPhotos.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      return;
    }
    const candidate = item as FamilyCalendarPhotoInput;
    const id =
      typeof candidate.id === 'string' && candidate.id.trim().length > 0
        ? stripControlAndBidiChars(candidate.id).trim().slice(0, 64)
        : `photo-${idx + 1}`;
    if (seenPhotoIds.has(id)) {
      return;
    }
    seenPhotoIds.add(id);

    const {year, month, normalizedFallback} = resolveSafeCalendarYearMonth(
      {
        year: candidate.year,
        month: candidate.month,
        createdAt: candidate.createdAt,
        dateLabel: candidate.dateLabel,
      },
      referenceYear,
      referenceMonth,
      tzOffsetMin,
    );

    const rawDuration = candidate.voiceDurationSec;
    const safeDuration =
      typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration > 0
        ? Math.min(300, Math.round(rawDuration))
        : 0;
    const hasVoice = Boolean(candidate.hasVoice) || safeDuration > 0;
    const fallbackDateLabel = `${month}월의 가족 기록`;
    const dateLabel = normalizedFallback
      ? fallbackDateLabel
      : sanitizeCalendarText(candidate.dateLabel, fallbackDateLabel, 24);

    yearsSet.add(year);
    allPhotos.push({
      id,
      year,
      month,
      senderName: sanitizeCalendarText(candidate.senderName, '가족', MAX_CALENDAR_SENDER_CHARS),
      senderRoleLabel: sanitizeCalendarText(candidate.senderRoleLabel, '식구', MAX_CALENDAR_SENDER_CHARS),
      dateLabel,
      caption: sanitizeCalendarText(
        candidate.caption ?? candidate.voiceTranscript,
        '가족의 따뜻한 하루를 담았어요',
        MAX_CALENDAR_CAPTION_CHARS,
      ),
      hasVoice,
      voiceDurationSec: safeDuration,
      photo: candidate.photo ?? STAGE_A_PHOTOS.ginkgoPark,
      photoAlt: sanitizeCalendarText(candidate.photoAlt, '가족의 하루가 담긴 사진', 80),
    });
  });

  const seenVoiceIds = new Set<string>();
  const rawVoices = Array.isArray(safeInput.voiceLetters) ? safeInput.voiceLetters : [];
  rawVoices.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      return;
    }
    const candidate = item as FamilyCalendarVoiceLetterInput;
    const id =
      typeof candidate.id === 'string' && candidate.id.trim().length > 0
        ? stripControlAndBidiChars(candidate.id).trim().slice(0, 64)
        : `voice-${idx + 1}`;
    if (seenVoiceIds.has(id) || seenPhotoIds.has(id)) {
      return;
    }
    seenVoiceIds.add(id);

    const {year, month, normalizedFallback} = resolveSafeCalendarYearMonth(
      {
        year: candidate.year,
        month: candidate.month,
        createdAt: candidate.createdAt,
        dateLabel: candidate.dateLabel,
      },
      referenceYear,
      referenceMonth,
      tzOffsetMin,
    );
    const rawDuration = candidate.durationSec;
    const safeDuration =
      typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration > 0
        ? Math.min(300, Math.round(rawDuration))
        : 15;
    const fallbackDateLabel = `${month}월의 목소리`;
    const dateLabel = normalizedFallback
      ? fallbackDateLabel
      : sanitizeCalendarText(candidate.dateLabel, fallbackDateLabel, 24);

    yearsSet.add(year);
    allVoiceLetters.push({
      id,
      year,
      month,
      senderName: sanitizeCalendarText(candidate.senderName, '가족', MAX_CALENDAR_SENDER_CHARS),
      senderRoleLabel: sanitizeCalendarText(candidate.senderRoleLabel, '식구', MAX_CALENDAR_SENDER_CHARS),
      dateLabel,
      transcript: sanitizeCalendarText(
        candidate.transcript,
        '목소리로 마음을 전해 드렸어요',
        MAX_CALENDAR_CAPTION_CHARS,
      ),
      durationSec: safeDuration,
    });
  });

  const seenSundayKeys = new Set<string>();
  const rawSundays = Array.isArray(safeInput.sundayStories) ? safeInput.sundayStories : [];
  rawSundays.forEach(item => {
    if (!item || typeof item !== 'object') {
      return;
    }
    const candidate = item as Partial<SundayInterviewArchiveItem>;
    if (typeof candidate.week !== 'number' || !Number.isFinite(candidate.week)) {
      return;
    }
    const wk = Math.trunc(candidate.week);
    if (wk < 1 || wk > 52) {
      return;
    }
    if (typeof candidate.editedTranscript !== 'string' || candidate.editedTranscript.trim().length === 0) {
      return;
    }

    const meta = getSundayStoryMeta(wk);
    const weekFallbackMonth = monthFromSundayWeek(wk);
    const {year, month, normalizedFallback} = resolveSafeCalendarYearMonth(
      {recordedDate: candidate.recordedDate},
      referenceYear,
      weekFallbackMonth,
      tzOffsetMin,
      referenceMonth,
    );
    const dedupKey = `${year}-${wk}`;
    if (seenSundayKeys.has(dedupKey)) {
      return;
    }
    seenSundayKeys.add(dedupKey);
    const fallbackDateLabel = `${month}월 일요일`;

    yearsSet.add(year);
    allSundayStories.push({
      week: wk,
      year,
      month,
      chapterTitle: sanitizeCalendarText(candidate.chapterTitle, meta.chapterTitle, 48),
      question: sanitizeCalendarText(candidate.question, meta.parentQuestion, 60),
      recordedDate: normalizedFallback
        ? fallbackDateLabel
        : sanitizeCalendarText(candidate.recordedDate, fallbackDateLabel, 24),
      durationLabel: sanitizeCalendarText(candidate.durationLabel, '1분 00초', 16),
      editedTranscript: sanitizeCalendarText(
        candidate.editedTranscript,
        STAGE_A_SUNDAY_ARCHIVE[0].editedTranscript,
        MAX_CALENDAR_CAPTION_CHARS,
      ),
      holidayTag: sanitizeCalendarText(meta.holidayTag, meta.seasonLabel, 36),
      seasonLabel: sanitizeCalendarText(meta.seasonLabel, '우리 가족 이야기', 36),
    });
  });

  // M-2-R2: 겨울(12·1·2월)은 단일 진행 겨울 스팬(winterStartYear 12월 + winterStartYear+1 1~2월)으로 집계해
  // 상단 activeSeason 메트릭과 하단 15쪽 겨울 전체 큐레이션이 12월·1월·2월 전 시점에서 100% 일치한다.
  const winterStartYear = resolveDefaultWinterStartYear(referenceYear, referenceMonth);
  const monthsByNumber: Record<number, FamilyCalendarMonthSummary> = {};
  let totalPhotoCount = 0;
  let totalVoiceCount = 0;
  let totalSundayStoryCount = 0;
  let totalMoments = 0;
  let activeMonthCount = 0;

  for (let m = 1; m <= 12; m += 1) {
    const season = getSeasonForMonth(m);
    const monthYear =
      m === 12 ? winterStartYear : m === 1 || m === 2 ? winterStartYear + 1 : referenceYear;
    const mPhotos = allPhotos.filter(p => p.year === monthYear && p.month === m);
    const mVoices = allVoiceLetters.filter(v => v.year === monthYear && v.month === m);
    const mSundays = allSundayStories.filter(s => s.year === monthYear && s.month === m);

    const photoCount = mPhotos.length;
    const voiceCount = mPhotos.filter(p => p.hasVoice).length + mVoices.length;
    const sundayStoryCount = mSundays.length;
    const monthMoments = photoCount + mVoices.length + sundayStoryCount;

    totalPhotoCount += photoCount;
    totalVoiceCount += voiceCount;
    totalSundayStoryCount += sundayStoryCount;
    totalMoments += monthMoments;
    if (monthMoments > 0) {
      activeMonthCount += 1;
    }

    const highlightSource =
      mPhotos[0]?.caption ?? mSundays[0]?.editedTranscript ?? mVoices[0]?.transcript;

    monthsByNumber[m] = {
      year: monthYear,
      month: m,
      monthLabel: `${m}월`,
      seasonId: season.id,
      seasonLabel: season.label,
      solarTermLabel: MONTH_SOLAR_TERM_LABELS[m] ?? `${season.label}의 기록`,
      photoCount,
      voiceCount,
      sundayStoryCount,
      totalMoments: monthMoments,
      warmSummary: buildMonthWarmSummary(photoCount, voiceCount, sundayStoryCount),
      highlightCaption: highlightSource
        ? sanitizeCalendarText(highlightSource, '', MAX_CALENDAR_SUMMARY_CHARS)
        : undefined,
      photos: mPhotos,
      voiceLetters: mVoices,
      sundayStories: mSundays,
    };
  }

  const seasons: readonly FamilyCalendarSeasonSummary[] = CALENDAR_SEASONS.map(spec => {
    const seasonMonths = spec.months.map(m => monthsByNumber[m]);
    const photoCount = seasonMonths.reduce((acc, item) => acc + item.photoCount, 0);
    const voiceCount = seasonMonths.reduce((acc, item) => acc + item.voiceCount, 0);
    const sundayStoryCount = seasonMonths.reduce((acc, item) => acc + item.sundayStoryCount, 0);
    const seasonMoments = seasonMonths.reduce((acc, item) => acc + item.totalMoments, 0);

    return {
      id: spec.id,
      label: spec.label,
      periodLabel: spec.periodLabel,
      subtitle: spec.subtitle,
      months: seasonMonths,
      photoCount,
      voiceCount,
      sundayStoryCount,
      totalMoments: seasonMoments,
      warmSummary: buildSeasonWarmSummary(spec.label, photoCount, voiceCount, sundayStoryCount),
    };
  });

  const availableYears = Array.from(yearsSet).sort((a, b) => a - b);

  return {
    familyName,
    referenceYear,
    referenceMonth,
    referenceSeasonId,
    availableYears,
    seasons,
    monthsByNumber,
    allPhotos,
    allVoiceLetters,
    allSundayStories,
    totalPhotoCount,
    totalVoiceCount,
    totalSundayStoryCount,
    totalMoments,
    activeMonthCount,
    localDemoNotice: '모인 사진과 일요일 이야기를 계절별로 차곡차곡 엮어 드려요',
  };
}

function resolveReadiness(curatedCount: number): {
  readonly stage: BookletReadinessStage;
  readonly label: string;
  readonly description: string;
} {
  if (curatedCount >= 10) {
    return {
      stage: 'rich_edition',
      label: '풍성한 한 권이 완성됐어요',
      description: '사진과 목소리, 일요일 이야기가 고르게 채워진 16쪽 A5 한지 소책자예요',
    };
  }
  if (curatedCount >= 3) {
    return {
      stage: 'ready_with_rest',
      label: '여백과 함께 한 권 엮을 수 있어요',
      description: '모인 장면과 손글씨 한지 여백을 나란히 배치해 단정한 한 권으로 인쇄할 수 있어요',
    };
  }
  return {
    stage: 'gathering',
    label: '천천히 모으는 중',
    description: '사진이나 목소리 한 편부터 편하게 모아 보세요. 서두르지 않아도 괜찮아요',
  };
}

function resolveDefaultWinterStartYear(referenceYear: number, referenceMonth: number): number {
  return referenceMonth <= 2 ? referenceYear - 1 : referenceYear;
}

function matchesWinterSpan(year: number, month: number, winterStartYear: number): boolean {
  if (month === 12) {
    return year === winterStartYear;
  }
  if (month === 1 || month === 2) {
    return year === winterStartYear + 1;
  }
  return false;
}

/**
 * 월간(또는 계절) 15쪽 A5 면지 소책자 자동 큐레이션 엔진.
 * - 기존 16쪽 면지 소책자(표지 1쪽 + 여는 차례 2쪽 + 사진·편지 펼침면 3~14쪽 + 일요일 구술 15쪽 + 뒤표지 16쪽)와 1:1 정합.
 * - 동적 연도(`calendar.referenceYear` / `options.year`)로 `issueLabel`을 산출하고 겨울(12·1·2월) 다연도 경계를 분리한다.
 * - 빈 슬롯은 실패·결핍이 아닌 의도된 편집 여백(`editorial_rest`)으로 아름답게 마감한다.
 */
export function buildMonthlyBookletCuration(
  calendar: FamilySeasonalCalendar,
  options?: {
    readonly scope?: BookletCurationScope;
    readonly month?: number;
    readonly seasonId?: CalendarSeasonId;
    readonly year?: number;
  },
): MonthlyBookletCuration {
  const scope: BookletCurationScope = options?.scope === 'season' ? 'season' : 'month';

  let clampedMonthFallback = false;
  let targetMonth = calendar.referenceMonth;
  if (options?.month !== undefined) {
    if (
      typeof options.month === 'number' &&
      Number.isInteger(options.month) &&
      options.month >= 1 &&
      options.month <= 12
    ) {
      targetMonth = options.month;
    } else if (typeof options.month === 'number' && Number.isFinite(options.month)) {
      targetMonth = Math.max(1, Math.min(12, Math.trunc(options.month)));
      clampedMonthFallback = true;
    } else {
      targetMonth = calendar.referenceMonth;
      clampedMonthFallback = true;
    }
  }

  const seasonSpec = options?.seasonId
    ? CALENDAR_SEASONS.find(s => s.id === options.seasonId) ?? getSeasonForMonth(targetMonth)
    : getSeasonForMonth(targetMonth);

  if (scope === 'season' && options?.month === undefined) {
    targetMonth = seasonSpec.months[0];
  }

  const explicitYear =
    typeof options?.year === 'number' &&
    Number.isInteger(options.year) &&
    options.year >= 1970 &&
    options.year <= 2100
      ? options.year
      : undefined;

  const baseYear = explicitYear ?? calendar.referenceYear;
  const isWinterSeason = scope === 'season' && seasonSpec.id === 'winter';
  const winterStartYear = isWinterSeason
    ? explicitYear !== undefined
      ? explicitYear
      : resolveDefaultWinterStartYear(baseYear, calendar.referenceMonth)
    : baseYear;

  const filterItem = <T extends {readonly year: number; readonly month: number}>(
    items: readonly T[],
  ): readonly T[] => {
    if (scope === 'month') {
      return items.filter(it => it.year === baseYear && it.month === targetMonth);
    }
    if (isWinterSeason) {
      return items.filter(it => matchesWinterSpan(it.year, it.month, winterStartYear));
    }
    return items.filter(it => it.year === baseYear && seasonSpec.months.includes(it.month));
  };

  const photos = filterItem(calendar.allPhotos);
  const voiceLetters = filterItem(calendar.allVoiceLetters);
  const sundayStories = filterItem(calendar.allSundayStories);
  const primaryMonth = calendar.monthsByNumber[targetMonth];

  const titlePrefix = scope === 'season' ? `${seasonSpec.label} 계절` : `${targetMonth}월`;
  const issueLabel = isWinterSeason
    ? `${winterStartYear}–${winterStartYear + 1}년 겨울호`
    : scope === 'season'
      ? `${baseYear}년 ${seasonSpec.label}호`
      : `${baseYear}년 ${targetMonth}월호`;
  const slots: BookletCurationSlot[] = [];

  // 1쪽: 표지
  const coverPhoto = photos[0];
  if (coverPhoto) {
    slots.push({
      pageNumber: 1,
      role: 'cover',
      slotLabel: '1쪽 · 표지',
      status: 'curated',
      statusLabel: '수록됨',
      title: `${titlePrefix} 대표 사진 표지`,
      excerpt: sanitizeCalendarText(
        coverPhoto.caption,
        '가족의 계절을 여는 표지 사진이에요',
        MAX_CALENDAR_SUMMARY_CHARS,
      ),
      itemCount: 1,
      senderLine: `${coverPhoto.senderRoleLabel} ${coverPhoto.senderName}`,
      dateLabel: coverPhoto.dateLabel,
      hasVoiceQr: coverPhoto.hasVoice,
      photo: coverPhoto.photo,
      photoAlt: coverPhoto.photoAlt,
    });
  } else {
    slots.push({
      pageNumber: 1,
      role: 'cover',
      slotLabel: '1쪽 · 표지',
      status: 'editorial_rest',
      statusLabel: '한지 여백',
      title: `${primaryMonth.solarTermLabel} 표지`,
      excerpt: '단정한 면지 타이포 표지로 시작하거나 가족 사진이 모이면 표지에 자동 배치돼요',
      itemCount: 0,
      hasVoiceQr: false,
    });
  }

  // 2쪽: 여는 차례 & 가족 목소리
  const totalCount = photos.length + voiceLetters.length + sundayStories.length;
  if (totalCount > 0) {
    const senderNames = Array.from(
      new Set([
        ...photos.map(p => `${p.senderRoleLabel} ${p.senderName}`),
        ...voiceLetters.map(v => `${v.senderRoleLabel} ${v.senderName}`),
      ]),
    ).slice(0, 4);
    const participantsLine = senderNames.length > 0 ? senderNames.join(', ') : '부모님과 가족';
    slots.push({
      pageNumber: 2,
      role: 'opening_letter',
      slotLabel: '2쪽 · 여는 차례',
      status: 'curated',
      statusLabel: '수록됨',
      title: `${titlePrefix} 함께한 가족 차례`,
      excerpt: sanitizeCalendarText(
        `${participantsLine}의 기록을 큰 글씨 차례와 함께 엮었어요`,
        '가족의 기록을 큰 글씨 차례로 정리했어요',
        MAX_CALENDAR_SUMMARY_CHARS,
      ),
      itemCount: Math.max(1, senderNames.length),
      hasVoiceQr: voiceLetters.length > 0 || photos.some(p => p.hasVoice),
    });
  } else {
    slots.push({
      pageNumber: 2,
      role: 'opening_letter',
      slotLabel: '2쪽 · 여는 차례',
      status: 'editorial_rest',
      statusLabel: '한지 여백',
      title: '여는 인사 · 손글씨 차례 면',
      excerpt: '책장을 열며 전하고 싶은 가족의 짧은 인사를 손글씨로 남길 수 있어요',
      itemCount: 0,
      hasVoiceQr: false,
    });
  }

  // 3~14쪽 (12쪽): 가족 사진 및 단독 음성 편지 균형 배분 (최대 24건, magazineLayoutCore 1:1 정합)
  type SpreadMediaItem = {
    readonly kind: 'photo' | 'voice';
    readonly title: string;
    readonly excerpt: string;
    readonly senderLine: string;
    readonly dateLabel: string;
    readonly hasVoiceQr: boolean;
    readonly photo?: ImageSourcePropType;
    readonly photoAlt?: string;
  };
  const mediaCards: readonly SpreadMediaItem[] = [
    ...photos.map(
      (p, idx): SpreadMediaItem => ({
        kind: 'photo',
        title: `${idx + 1}번째 가족 사진 펼침면`,
        excerpt: sanitizeCalendarText(p.caption, '가족의 따뜻한 하루예요', MAX_CALENDAR_SUMMARY_CHARS),
        senderLine: `${p.senderRoleLabel} ${p.senderName}`,
        dateLabel: p.dateLabel,
        hasVoiceQr: p.hasVoice,
        photo: p.photo,
        photoAlt: p.photoAlt,
      }),
    ),
    ...voiceLetters.map(
      (v): SpreadMediaItem => ({
        kind: 'voice',
        title: '목소리 편지 & QR 지면',
        excerpt: sanitizeCalendarText(v.transcript, '목소리로 전한 편지예요', MAX_CALENDAR_SUMMARY_CHARS),
        senderLine: `${v.senderRoleLabel} ${v.senderName}`,
        dateLabel: v.dateLabel,
        hasVoiceQr: true,
      }),
    ),
  ].slice(0, MAGAZINE_MAX_PHOTOS);

  const pageBuckets: SpreadMediaItem[][] = Array.from({length: 12}, () => []);
  mediaCards.forEach((item, idx) => {
    const pageIdx = idx < 12 ? idx : idx - 12;
    pageBuckets[pageIdx].push(item);
  });

  for (let i = 0; i < 12; i += 1) {
    const pageNumber = i + 3;
    const bucket = pageBuckets[i];
    if (bucket.length > 0) {
      const primary = bucket[0];
      const slotTitle =
        bucket.length > 1
          ? `${i + 1}번째 펼침면 (${bucket.length}편 수록)`
          : primary.title;
      slots.push({
        pageNumber,
        role: 'photo_spread',
        slotLabel: `${pageNumber}쪽 · 펼침면`,
        status: 'curated',
        statusLabel: '수록됨',
        title: slotTitle,
        excerpt: primary.excerpt,
        itemCount: bucket.length,
        senderLine: primary.senderLine,
        dateLabel: primary.dateLabel,
        hasVoiceQr: bucket.some(b => b.hasVoiceQr),
        photo: primary.photo,
        photoAlt: primary.photoAlt,
      });
    } else {
      const restTemplate = EDITORIAL_REST_TEMPLATES[i % EDITORIAL_REST_TEMPLATES.length];
      slots.push({
        pageNumber,
        role: 'photo_spread',
        slotLabel: `${pageNumber}쪽 · 여백`,
        status: 'editorial_rest',
        statusLabel: '한지 여백',
        title: restTemplate.title,
        excerpt: restTemplate.excerpt,
        itemCount: 0,
        hasVoiceQr: false,
      });
    }
  }

  // 15쪽: 일요일 구술 이야기
  const primarySunday = sundayStories[0];
  if (primarySunday) {
    slots.push({
      pageNumber: 15,
      role: 'sunday_story',
      slotLabel: '15쪽 · 일요 구술',
      status: 'curated',
      statusLabel: '수록됨',
      title: sanitizeCalendarText(
        `${primarySunday.week}주차 · ${primarySunday.question}`,
        '이달의 일요일 인생 이야기',
        64,
      ),
      excerpt: sanitizeCalendarText(
        primarySunday.editedTranscript,
        '부모님의 일요일 구술 이야기가 큰 글씨로 실려요',
        MAX_CALENDAR_SUMMARY_CHARS,
      ),
      itemCount: 1,
      dateLabel: primarySunday.recordedDate,
      hasVoiceQr: true,
      sundayWeek: primarySunday.week,
    });
  } else {
    slots.push({
      pageNumber: 15,
      role: 'sunday_story',
      slotLabel: '15쪽 · 일요 구술',
      status: 'editorial_rest',
      statusLabel: '한지 여백',
      title: '일요일 인생 이야기 자리',
      excerpt: '부모님이 편한 일요일에 들려주신 이야기가 15쪽에 큰 글씨와 음성 QR로 실려요',
      itemCount: 0,
      hasVoiceQr: false,
    });
  }

  const curatedCount = slots.filter(s => s.status === 'curated').length;
  const editorialRestCount = BOOKLET_CURATED_SLOT_COUNT - curatedCount;
  const readiness = resolveReadiness(curatedCount);
  const voiceCount = photos.filter(p => p.hasVoice).length + voiceLetters.length;
  const warmSummary =
    scope === 'season'
      ? buildSeasonWarmSummary(seasonSpec.label, photos.length, voiceCount, sundayStories.length)
      : buildMonthWarmSummary(photos.length, voiceCount, sundayStories.length);

  return {
    scope,
    year: isWinterSeason ? winterStartYear : baseYear,
    winterEndYear: isWinterSeason ? winterStartYear + 1 : undefined,
    month: targetMonth,
    seasonId: seasonSpec.id,
    seasonLabel: seasonSpec.label,
    title: `${titlePrefix} 16쪽 A5 한지 소책자`,
    issueLabel,
    totalBookletPages: MAGAZINE_PAGE_COUNT,
    curatedSlotCount: BOOKLET_CURATED_SLOT_COUNT,
    curatedCount,
    editorialRestCount,
    readinessStage: readiness.stage,
    readinessLabel: readiness.label,
    readinessDescription: readiness.description,
    singleCopyOrderNotice: '원하실 때 한 권씩 인쇄해 우편으로 보내드리는 단권 주문형 A5 면지 소책자예요',
    backCoverNote: '16쪽 뒤표지에는 3대 영구 가족 약속과 판권이 단정하게 마감돼요',
    clampedMonthFallback,
    slots,
    voiceCount,
    warmSummary,
    sourcePhotos: photos,
    sourceVoiceLetters: voiceLetters,
    sourceSundayStories: sundayStories,
    sourceSundayStory: primarySunday,
  };
}

/**
 * H-3: 큐레이션된 월간/계절 소책자 구성을 16쪽 실제 조판 문서(MonthlyMagazineDocument)로 정직하게 변환한다.
 * - 사진과 단독 음성 편지(QR 포함)를 모두 보존한다.
 * - 기록이 없는 달에는 데모 참여자나 1주차 데모 구술을 합성하지 않고 한지 여백으로 마감한다.
 * - 선택한 계절(`seasonId`)에 맞는 펼침면 제목을 적용한다.
 */
export function buildCuratedMagazineDocument(
  curation: MonthlyBookletCuration,
  options?: {readonly familyName?: string},
): MonthlyMagazineDocument {
  const familyName = sanitizeCalendarText(options?.familyName, '우리 집', 32);

  const photoItems: readonly MagazinePhotoInput[] = curation.sourcePhotos.map((p, idx) => ({
    id: p.id,
    senderName: p.senderName,
    senderRoleLabel: p.senderRoleLabel,
    dateLabel: p.dateLabel,
    caption: p.caption,
    photo: p.photo,
    photoAlt: p.photoAlt,
    voiceToken: p.hasVoice ? `cal-m${String(curation.month).padStart(2, '0')}-p${idx + 1}` : undefined,
    voiceDurationSec: p.hasVoice ? Math.max(10, p.voiceDurationSec) : undefined,
  }));

  const voiceItems: readonly MagazinePhotoInput[] = curation.sourceVoiceLetters.map((v, idx) => ({
    id: v.id,
    senderName: v.senderName,
    senderRoleLabel: v.senderRoleLabel,
    dateLabel: v.dateLabel,
    caption: v.transcript,
    photo: STAGE_A_PHOTOS.sundayMorningTeacup,
    photoAlt: `${v.senderRoleLabel} ${v.senderName} 목소리 편지 정물`,
    voiceToken: `cal-m${String(curation.month).padStart(2, '0')}-v${idx + 1}`,
    voiceDurationSec: Math.max(10, v.durationSec),
  }));

  const combinedMedia = [...photoItems, ...voiceItems].slice(0, MAGAZINE_MAX_PHOTOS);

  // 실제 해당 월/계절 참여자만 집계 (0건이면 빈 배열 전달 -> 데모 참여자 허위 합성 차단)
  const participantMap = new Map<
    string,
    {name: string; roleLabel: string; photos: number; voices: number; sunday: number}
  >();
  for (const p of curation.sourcePhotos) {
    const key = `${p.senderRoleLabel}|${p.senderName}`;
    const entry = participantMap.get(key) ?? {
      name: p.senderName,
      roleLabel: p.senderRoleLabel,
      photos: 0,
      voices: 0,
      sunday: 0,
    };
    entry.photos += 1;
    if (p.hasVoice) {
      entry.voices += 1;
    }
    participantMap.set(key, entry);
  }
  for (const v of curation.sourceVoiceLetters) {
    const key = `${v.senderRoleLabel}|${v.senderName}`;
    const entry = participantMap.get(key) ?? {
      name: v.senderName,
      roleLabel: v.senderRoleLabel,
      photos: 0,
      voices: 0,
      sunday: 0,
    };
    entry.voices += 1;
    participantMap.set(key, entry);
  }
  if (curation.sourceSundayStory) {
    const key = '부모님|어머니';
    const entry = participantMap.get(key) ?? {
      name: '어머니',
      roleLabel: '부모님',
      photos: 0,
      voices: 0,
      sunday: 0,
    };
    entry.sunday += 1;
    participantMap.set(key, entry);
  }

  const participants: readonly MagazineParticipantInput[] = Array.from(participantMap.entries()).map(
    ([, info], idx) => {
      const notes: string[] = [];
      if (info.photos > 0) {
        notes.push(`사진 ${info.photos}장`);
      }
      if (info.voices > 0) {
        notes.push(`목소리 ${info.voices}편`);
      }
      if (info.sunday > 0) {
        notes.push(`일요 구술 ${info.sunday}편`);
      }
      return {
        id: `curated-p-${idx + 1}`,
        name: info.name,
        roleLabel: info.roleLabel,
        contributionNote: notes.join(' · '),
      };
    },
  );

  const sunday = curation.sourceSundayStory;
  const sundayHighlight = sunday
    ? (() => {
        const meta = getSundayStoryMeta(sunday.week);
        return {
          week: sunday.week,
          chapterTitle: sunday.chapterTitle || meta.chapterTitle,
          seasonLabel: sunday.seasonLabel || meta.seasonLabel,
          holidayTag: sunday.holidayTag || meta.holidayTag,
          question: sunday.question || meta.parentQuestion,
          recordedDate: sunday.recordedDate,
          durationLabel: sunday.durationLabel,
          editedTranscript: sunday.editedTranscript,
          voiceToken: `sunday-w${String(sunday.week).padStart(2, '0')}-m${String(curation.month).padStart(2, '0')}`,
        };
      })()
    : null;

  return buildMonthlyMagazine({
    familyName,
    issueLabel: curation.issueLabel,
    seasonId: curation.seasonId,
    photos: combinedMedia,
    participants,
    sundayHighlight,
  });
}
