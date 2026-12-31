import {
  STAGE_A_SUNDAY_ARCHIVE,
  type LivingFrameEntry,
  type SundayInterviewArchiveItem,
} from '../data/stageADemoData';
import {
  LIFE_STORY_CHAPTERS,
  SUNDAY_LIFE_QUESTIONS_52,
  type LifeStoryChapterId,
  type SundayLifeQuestion,
} from '../data/sundayLifeQuestions52';
import {
  buildVoiceQrUrl,
  createDefaultMonthlyMagazine,
  MAGAZINE_PAGE_COUNT,
  type MagazineParticipantInput,
  type MagazinePhotoInput,
  type MonthlyMagazineDocument,
} from './magazineLayoutCore';

export type SundaySeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SundaySeasonSpec {
  readonly id: SundaySeasonId;
  readonly chapterId: LifeStoryChapterId;
  readonly label: string;
  readonly shortLabel: string;
  readonly bookletChapterTitle: string;
  readonly weekRange: readonly [number, number];
}

export interface SundayStoryWeekMeta {
  readonly week: number;
  readonly seasonId: SundaySeasonId;
  readonly calendarSeasonId: SundaySeasonId;
  readonly seasonLabel: string;
  readonly chapterId: LifeStoryChapterId;
  readonly chapterTitle: string;
  readonly bookletChapterTitle: string;
  readonly bookletPageNumber: 15;
  readonly holidayTag: string;
  readonly parentQuestion: string;
  readonly hint: string;
  readonly childNotification: string;
}

export interface SundayStoryWeekSelection {
  readonly week: number;
  readonly seasonId: SundaySeasonId;
  readonly calendarSeasonId: SundaySeasonId;
  readonly seasonLabel: string;
  readonly holidayTag: string;
  readonly isSunday: boolean;
  readonly clampedFallback: boolean;
  readonly story: SundayStoryWeekMeta;
}

export interface SundayStorySkipResult {
  readonly week: number;
  readonly skippedWeek: number;
  readonly penaltyCount: 0;
  readonly streakLost: false;
  readonly message: string;
  readonly story: SundayStoryWeekMeta;
}

export interface SundayShelfProgressSummary {
  readonly recordedCount: number;
  readonly totalWeeks: 52;
  readonly seasonsStartedCount: number;
  readonly bySeason: Readonly<Record<SundaySeasonId, number>>;
  readonly headline: string;
  readonly subline: string;
}

export interface SundayChapterBookPreview {
  readonly pageNumber: 15;
  readonly totalPages: 16;
  readonly week: number;
  readonly seasonId: SundaySeasonId;
  readonly seasonLabel: string;
  readonly holidayTag: string;
  readonly chapterTitle: string;
  readonly bookletChapterTitle: string;
  readonly question: string;
  readonly recordedDate: string;
  readonly durationLabel: string;
  readonly largePrintSummary: string;
  readonly voiceQrStatus: 'ready' | 'demo_seed';
  readonly voiceQrLabel: string;
  readonly voiceUrl: string;
  readonly singleCopyOrderNotice: string;
  readonly magazineDocument: MonthlyMagazineDocument;
}

export const MAX_BOOKLET_P15_TRANSCRIPT_CHARS = 280;
export const MAX_LARGE_PRINT_SUMMARY_CHARS = 110;

export const SUNDAY_STORY_SEASONS: readonly SundaySeasonSpec[] = [
  {
    id: 'spring',
    chapterId: 1,
    label: '봄 · 어린 날',
    shortLabel: '봄',
    bookletChapterTitle: '1부 봄 · 어린 날',
    weekRange: [1, 13],
  },
  {
    id: 'summer',
    chapterId: 2,
    label: '여름 · 청춘과 일',
    shortLabel: '여름',
    bookletChapterTitle: '2부 여름 · 청춘과 일',
    weekRange: [14, 26],
  },
  {
    id: 'autumn',
    chapterId: 3,
    label: '가을 · 우리 가족',
    shortLabel: '가을',
    bookletChapterTitle: '3부 가을 · 우리 가족',
    weekRange: [27, 39],
  },
  {
    id: 'winter',
    chapterId: 4,
    label: '겨울 · 남기고 싶은 말',
    shortLabel: '겨울',
    bookletChapterTitle: '4부 겨울 · 남기고 싶은 말',
    weekRange: [40, 52],
  },
] as const;

const SEASON_BY_CHAPTER: Readonly<Record<LifeStoryChapterId, SundaySeasonSpec>> = {
  1: SUNDAY_STORY_SEASONS[0],
  2: SUNDAY_STORY_SEASONS[1],
  3: SUNDAY_STORY_SEASONS[2],
  4: SUNDAY_STORY_SEASONS[3],
};

/**
 * 52주 한국 양력 달력 계절·명절·기념일 태그 매핑 (1~52주차 계절 순 100% 정합).
 * - 1~13주(1~3월): 새해·입춘(5주)·설날(6주)·정월 대보름(7주)·새 학기(9주)·봄소풍(13주)
 * - 14~26주(4~6월): 봄꽃(14주)·어버이날(19주)·스승의 날(20주)·여름장마(25주)·초복(26주)
 * - 27~39주(7~9월): 한여름 추억·입추(32주)·처서(34주)·백로(36주)·추석(38주)
 * - 40~52주(10~12월): 한로(41주)·단풍(43주)·입동(45주)·김장(46주)·소설(47주)·동지(51주)·연말(52주)
 */
const SUNDAY_HOLIDAY_TAGS_52: readonly string[] = [
  // 1부 봄 · 어린 날 (1~13주, 1월~3월 말)
  '새해 첫 주 · 골목 추억',
  '어머니 부엌 · 집밥',
  '어린 날 도시락 추억',
  '옛날 시골 냇가 추억',
  '입춘 · 연탄불 간식',
  '설날',
  '정월 대보름 · 골목놀이',
  '온 식구 마당 추억',
  '새 학기 · 은사님 기억',
  '초봄 마루 · 첫 라디오',
  '봄 장날 풍경',
  '춘분 · 형제자매 정',
  '봄소풍 · 고향 풍경',
  // 2부 여름 · 청춘과 일 (14~26주, 4월~6월 말)
  '봄꽃 · 라디오 노래',
  '첫 월급의 마음',
  '타지 첫걸음',
  '청춘 단골집',
  '가정의 달 · 옛날 극장',
  '어버이날 · 첫 일터',
  '스승의 날 · 기차여행',
  '초여름 · 스무 살 꿈',
  '유월 · 멋 부린 날',
  '고마운 동료',
  '월급날 저녁 밥상',
  '여름장마 · 어른의 첫날',
  '초복 · 청춘의 기록',
  // 3부 가을 · 우리 가족 (27~39주, 7월~9월 말)
  '첫 만남의 기억',
  '결혼식 날 장면',
  '신혼 살림 보물',
  '첫 보금자리',
  '아이 첫 품',
  '입추 · 첫 걸음마',
  '늦여름 비 오는 저녁',
  '처서 · 아이 키운 날',
  '초가을 가족 여행',
  '백로 · 단골 반찬',
  '입학 · 졸업식 기억',
  '추석 · 함께 넘은 고비',
  '가을 햇살 · 배우자 곁',
  // 4부 겨울 · 남기고 싶은 말 (40~52주, 10월~12월 말)
  '가을 산책 · 인생 선택',
  '한로 · 편안한 찻잔',
  '제철 가을 밥상',
  '단풍 · 기다리는 풍경',
  '늦가을 오랜 친구',
  '입동 · 자식에게 고마움',
  '김장 · 따뜻한 당부',
  '소설 · 손주에게 한마디',
  '초겨울 · 우리 집 가풍',
  '대설 · 올해 함께할 일',
  '세월 한 문장',
  '동지 · 내 인생 책 제목',
  '연말 · 나에게 인사',
] as const;

const CALENDAR_SEASON_SHORT: Readonly<Record<SundaySeasonId, string>> = {
  spring: '봄',
  summer: '여름',
  autumn: '가을',
  winter: '겨울',
};

const CHAPTER_THEME_SHORT: Readonly<Record<LifeStoryChapterId, string>> = {
  1: '어린 날',
  2: '청춘과 일',
  3: '우리 가족',
  4: '남기고 싶은 말',
};

/**
 * 양력 주차(1~52)를 실제 한국 양력 절기 계절로 매핑한다.
 * - 9~20주(2월 말~5월 중순): 봄 (새 학기·봄꽃·어버이날·스승의 날)
 * - 21~34주(5월 말~8월 말): 여름 (초여름·여름장마·초복·늦여름·처서)
 * - 35~47주(8월 말~11월 말): 가을 (초가을·추석·단풍·늦가을·김장)
 * - 48~52주·1~8주(11월 말~2월 말): 겨울 (초겨울·동지·연말·새해·설날)
 */
function resolveSolarCalendarSeasonId(week: number): SundaySeasonId {
  if (week >= 9 && week <= 20) {
    return 'spring';
  }
  if (week >= 21 && week <= 34) {
    return 'summer';
  }
  if (week >= 35 && week <= 47) {
    return 'autumn';
  }
  return 'winter';
}

export const SUNDAY_STORIES_52: readonly SundayStoryWeekMeta[] = SUNDAY_LIFE_QUESTIONS_52.map(
  (q: SundayLifeQuestion, idx: number): SundayStoryWeekMeta => {
    const season = SEASON_BY_CHAPTER[q.chapterId];
    const calendarSeasonId = resolveSolarCalendarSeasonId(q.week);
    const seasonLabel = `${CALENDAR_SEASON_SHORT[calendarSeasonId]} · ${CHAPTER_THEME_SHORT[q.chapterId]}`;
    return {
      week: q.week,
      seasonId: season.id,
      calendarSeasonId,
      seasonLabel,
      chapterId: q.chapterId,
      chapterTitle: q.chapter,
      bookletChapterTitle: `${q.chapterId}부 · ${CHAPTER_THEME_SHORT[q.chapterId]}`,
      bookletPageNumber: 15,
      holidayTag: SUNDAY_HOLIDAY_TAGS_52[idx] ?? seasonLabel,
      parentQuestion: q.parentQuestion,
      hint: q.hint,
      childNotification: q.childNotification,
    };
  },
);

const DEFAULT_KST_OFFSET_MIN = 540;
const MIN_TZ_OFFSET_MIN = -720;
const MAX_TZ_OFFSET_MIN = 840;
const MIN_SAFE_EPOCH_MS = 0; // 1970-01-01T00:00:00Z
const MAX_SAFE_EPOCH_MS = 4_102_444_800_000; // 2100-01-01T00:00:00Z
const MS_PER_DAY = 86_400_000;

const KOREAN_RRN_RE = /\b\d{6}\s*-\s*[1-4]\d{6}\b/g;
const KOREAN_MOBILE_RE = /\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/g;
const KOREAN_LANDLINE_RE = /\b0(?:2|[3-6]\d)[-\s.]?\d{3,4}[-\s.]?\d{4}\b/g;

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if ((code >= 0 && code <= 31) || (code >= 127 && code <= 159)) {
      out += ' ';
    } else {
      out += input[i];
    }
  }
  return out;
}

export function getSundayStoryMeta(week: number): SundayStoryWeekMeta {
  if (!Number.isFinite(week)) {
    return SUNDAY_STORIES_52[0];
  }
  const clamped = Math.max(1, Math.min(SUNDAY_STORIES_52.length, Math.trunc(week)));
  return SUNDAY_STORIES_52[clamped - 1];
}

export function getSundayStoriesBySeason(seasonId: SundaySeasonId): readonly SundayStoryWeekMeta[] {
  return SUNDAY_STORIES_52.filter(item => item.seasonId === seasonId);
}

export function getSeasonByChapterId(chapterId: LifeStoryChapterId): SundaySeasonSpec {
  return SEASON_BY_CHAPTER[chapterId] ?? SUNDAY_STORY_SEASONS[0];
}

/**
 * 결정론적 현재 주차 선택기 (윤년·연말연초·NaN·Infinity·음수·1e16 완전 안전 클램핑).
 */
export function selectSundayStoryWeek(
  nowMs?: number,
  tzOffsetMin: number = DEFAULT_KST_OFFSET_MIN,
): SundayStoryWeekSelection {
  const safeTz =
    typeof tzOffsetMin === 'number' && Number.isFinite(tzOffsetMin)
      ? Math.max(MIN_TZ_OFFSET_MIN, Math.min(MAX_TZ_OFFSET_MIN, Math.trunc(tzOffsetMin)))
      : DEFAULT_KST_OFFSET_MIN;

  const rawNow = nowMs === undefined ? Date.now() : nowMs;
  if (typeof rawNow !== 'number' || !Number.isFinite(rawNow)) {
    const story = SUNDAY_STORIES_52[0];
    return {
      week: story.week,
      seasonId: story.seasonId,
      calendarSeasonId: story.calendarSeasonId,
      seasonLabel: story.seasonLabel,
      holidayTag: story.holidayTag,
      isSunday: false,
      clampedFallback: true,
      story,
    };
  }

  let clampedFallback = false;
  let safeNow = rawNow;
  if (safeNow < MIN_SAFE_EPOCH_MS) {
    safeNow = MIN_SAFE_EPOCH_MS;
    clampedFallback = true;
  } else if (safeNow > MAX_SAFE_EPOCH_MS) {
    safeNow = MAX_SAFE_EPOCH_MS;
    clampedFallback = true;
  }

  const shiftedDate = new Date(safeNow + safeTz * 60_000);
  if (Number.isNaN(shiftedDate.getTime())) {
    const story = SUNDAY_STORIES_52[0];
    return {
      week: story.week,
      seasonId: story.seasonId,
      calendarSeasonId: story.calendarSeasonId,
      seasonLabel: story.seasonLabel,
      holidayTag: story.holidayTag,
      isSunday: false,
      clampedFallback: true,
      story,
    };
  }

  const year = shiftedDate.getUTCFullYear();
  const month = shiftedDate.getUTCMonth();
  const day = shiftedDate.getUTCDate();
  const isSunday = shiftedDate.getUTCDay() === 0;

  const startOfYearMs = Date.UTC(year, 0, 1);
  const currentDayMs = Date.UTC(year, month, day);
  const dayOfYear = Math.floor((currentDayMs - startOfYearMs) / MS_PER_DAY) + 1;
  const rawWeek = Math.floor((Math.max(1, dayOfYear) - 1) / 7) + 1;
  const week = Math.max(1, Math.min(SUNDAY_STORIES_52.length, rawWeek));
  const story = getSundayStoryMeta(week);

  return {
    week: story.week,
    seasonId: story.seasonId,
    calendarSeasonId: story.calendarSeasonId,
    seasonLabel: story.seasonLabel,
    holidayTag: story.holidayTag,
    isSunday,
    clampedFallback,
    story,
  };
}

/**
 * 무죄책감 건너뛰기 및 자유 주차 탐색.
 * 어떤 주차를 건너뛰어도 패널티 0건·스트릭 손실 0건이며 1~52주를 자유롭게 오간다.
 */
export function resolveNextSundayStoryWeek(
  currentWeek: number,
  direction: 'next' | 'prev' | 'skip',
): SundayStorySkipResult {
  const safeCurrent = getSundayStoryMeta(currentWeek).week;
  const total = SUNDAY_STORIES_52.length;
  const nextWeek =
    direction === 'prev'
      ? safeCurrent <= 1
        ? total
        : safeCurrent - 1
      : safeCurrent >= total
        ? 1
        : safeCurrent + 1;

  const story = getSundayStoryMeta(nextWeek);
  return {
    week: story.week,
    skippedWeek: safeCurrent,
    penaltyCount: 0,
    streakLost: false,
    message: '어느 질문이든 건너뛰고 편한 계절부터 들려주세요',
    story,
  };
}

function isValidArchiveRecord(item: unknown): item is SundayInterviewArchiveItem {
  if (!item || typeof item !== 'object') {
    return false;
  }
  const candidate = item as Record<string, unknown>;
  if (typeof candidate.week !== 'number' || !Number.isFinite(candidate.week)) {
    return false;
  }
  const wk = Math.trunc(candidate.week);
  if (wk < 1 || wk > SUNDAY_STORIES_52.length) {
    return false;
  }
  return typeof candidate.editedTranscript === 'string' && candidate.editedTranscript.trim().length > 0;
}

function extractValidArchiveItems(archiveItems: unknown): readonly SundayInterviewArchiveItem[] {
  if (!Array.isArray(archiveItems)) {
    return [];
  }
  return archiveItems.filter(isValidArchiveRecord);
}

function sanitizeBookletText(raw: unknown, fallback: string, maxChars: number): string {
  const base = typeof raw === 'string' && raw.trim().length > 0 ? raw : fallback;
  const cleaned = stripControlChars(base)
    .replace(KOREAN_RRN_RE, '[개인정보 보호]')
    .replace(KOREAN_MOBILE_RE, '[연락처 보호]')
    .replace(KOREAN_LANDLINE_RE, '[연락처 보호]')
    .replace(/[!！]+/g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length === 0) {
    return fallback;
  }
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}…`;
}

/**
 * 가족 앨범·지난 기록용 무죄책감 4계절 책장 진행 요약.
 * - null/undefined/손상 레코드 입력에서도 예외 없이 유효 주차만 집계한다.
 */
export function summarizeSundayShelfProgress(
  archiveItems: readonly SundayInterviewArchiveItem[],
): SundayShelfProgressSummary {
  const validItems = extractValidArchiveItems(archiveItems);
  const seenWeeks = new Set<number>();
  const bySeason: Record<SundaySeasonId, number> = {
    spring: 0,
    summer: 0,
    autumn: 0,
    winter: 0,
  };

  for (const item of validItems) {
    const wk = Math.trunc(item.week);
    if (seenWeeks.has(wk)) {
      continue;
    }
    seenWeeks.add(wk);
    const meta = getSundayStoryMeta(wk);
    bySeason[meta.calendarSeasonId] += 1;
  }

  const recordedCount = seenWeeks.size;
  const seasonsStartedCount = (Object.values(bySeason) as number[]).filter(n => n > 0).length;

  const headline =
    recordedCount > 0
      ? `4계절 중 ${recordedCount}편의 이야기가 책장에 모였어요`
      : '4계절 52주 이야기를 천천히 채워 갈 책장이 준비됐어요';

  const subline =
    recordedCount > 0
      ? '어느 계절부터 남겨도 괜찮아요. 모인 이야기는 16쪽 코튼 한지 책자 15쪽에 담겨요'
      : '편한 일요일에 한 편씩 남기시면 16쪽 코튼 한지 책자 15쪽에 정성껏 엮어 드려요';

  return {
    recordedCount,
    totalWeeks: 52,
    seasonsStartedCount,
    bySeason,
    headline,
    subline,
  };
}

/**
 * 16쪽 코튼 한지 책자 15쪽 챕터 미리보기 매퍼.
 * - 손상/비유효 입력을 필터링해 실제 유효 기록이 있을 때만 'ready'로 표기하고, 없으면 'demo_seed'로 정직 폴백한다.
 * - 15쪽 인쇄 본문은 제어문자·민감 PII(주민번호·전화번호)·감탄부호 정제 및 280자 안전 상한을 강제한다.
 */
export function buildSundayChapterBookPreview(
  archiveItems: readonly SundayInterviewArchiveItem[],
  options?: {
    readonly selectedWeek?: number;
    readonly familyName?: string;
    readonly issueLabel?: string;
    readonly photos?: readonly LivingFrameEntry[];
  },
): SundayChapterBookPreview {
  const validItems = extractValidArchiveItems(archiveItems);
  const hasRealArchive = validItems.length > 0;
  const requestedWeek =
    options?.selectedWeek !== undefined &&
    typeof options.selectedWeek === 'number' &&
    Number.isFinite(options.selectedWeek) &&
    Math.trunc(options.selectedWeek) >= 1 &&
    Math.trunc(options.selectedWeek) <= SUNDAY_STORIES_52.length
      ? Math.trunc(options.selectedWeek)
      : undefined;

  const matched =
    requestedWeek !== undefined
      ? validItems.find(item => Math.trunc(item.week) === requestedWeek)
      : undefined;
  const sourceStory = matched ?? validItems[0] ?? STAGE_A_SUNDAY_ARCHIVE[0];
  const meta = getSundayStoryMeta(sourceStory.week);
  const voiceToken = `sunday-w${String(meta.week).padStart(2, '0')}-2612`;
  const voiceUrl = buildVoiceQrUrl(voiceToken);

  const safeChapterTitle = sanitizeBookletText(sourceStory.chapterTitle, meta.chapterTitle, 48);
  const safeQuestion = sanitizeBookletText(sourceStory.question, meta.parentQuestion, 48);
  const safeRecordedDate = sanitizeBookletText(sourceStory.recordedDate, '최근 일요일', 24);
  const safeDurationLabel = sanitizeBookletText(sourceStory.durationLabel, '1분 00초', 16);
  const safePrintTranscript = sanitizeBookletText(
    sourceStory.editedTranscript,
    STAGE_A_SUNDAY_ARCHIVE[0].editedTranscript,
    MAX_BOOKLET_P15_TRANSCRIPT_CHARS,
  );
  const safeLargePrintSummary = sanitizeBookletText(
    safePrintTranscript,
    safePrintTranscript,
    MAX_LARGE_PRINT_SUMMARY_CHARS,
  );

  const hasCustomPhotos = Boolean(options?.photos && options.photos.length > 0);
  const mappedPhotos: readonly MagazinePhotoInput[] | undefined = hasCustomPhotos
    ? options!.photos!.map((entry, idx) => ({
        id: entry.id || `family-photo-${idx + 1}`,
        senderName: entry.senderName,
        senderRoleLabel: entry.senderRoleLabel,
        dateLabel: entry.dateLabel,
        caption: entry.caption.replace(/\n/g, ' '),
        photo: entry.photo,
        photoAlt: entry.photoAlt,
        voiceToken: entry.voiceDurationSec > 0 ? `letter-${entry.id || idx + 1}` : undefined,
        voiceDurationSec: entry.voiceDurationSec > 0 ? entry.voiceDurationSec : undefined,
      }))
    : undefined;

  const derivedParticipants: readonly MagazineParticipantInput[] | undefined = hasCustomPhotos
    ? (() => {
        const list: MagazineParticipantInput[] = [
          {
            id: 'p-elder-mother',
            name: '박영자',
            roleLabel: '어머니',
            contributionNote: `일요일 구술 ${Math.max(1, validItems.length)}편`,
          },
        ];
        const bySender = new Map<
          string,
          {name: string; roleLabel: string; photos: number; hasVoice: boolean}
        >();
        for (const entry of options!.photos!) {
          const roleLabel = entry.senderRoleLabel.trim() || '식구';
          const name = entry.senderName.trim() || '가족';
          const key = `${roleLabel}|${name}`;
          const cur = bySender.get(key) ?? {name, roleLabel, photos: 0, hasVoice: false};
          cur.photos += 1;
          if (entry.voiceDurationSec > 0) {
            cur.hasVoice = true;
          }
          bySender.set(key, cur);
        }
        let idx = 1;
        for (const info of bySender.values()) {
          list.push({
            id: `p-sender-${idx}`,
            name: info.name,
            roleLabel: info.roleLabel,
            contributionNote: info.hasVoice
              ? `사진 ${info.photos}장 · 목소리`
              : `사진 ${info.photos}장`,
          });
          idx += 1;
        }
        return list;
      })()
    : undefined;

  const magazineDocument = createDefaultMonthlyMagazine({
    familyName: options?.familyName,
    issueLabel: options?.issueLabel,
    photos: mappedPhotos,
    participants: derivedParticipants,
    sundayHighlight: {
      week: meta.week,
      chapterTitle: safeChapterTitle,
      seasonLabel: meta.seasonLabel,
      holidayTag: meta.holidayTag,
      question: safeQuestion,
      recordedDate: safeRecordedDate,
      durationLabel: safeDurationLabel,
      editedTranscript: safePrintTranscript,
      voiceToken,
    },
  });

  return {
    pageNumber: 15,
    totalPages: MAGAZINE_PAGE_COUNT,
    week: meta.week,
    seasonId: meta.seasonId,
    seasonLabel: meta.seasonLabel,
    holidayTag: meta.holidayTag,
    chapterTitle: safeChapterTitle,
    bookletChapterTitle: meta.bookletChapterTitle,
    question: safeQuestion,
    recordedDate: safeRecordedDate,
    durationLabel: safeDurationLabel,
    largePrintSummary: safeLargePrintSummary,
    voiceQrStatus: hasRealArchive ? 'ready' : 'demo_seed',
    voiceQrLabel: hasRealArchive
      ? '종이 위 음성 QR로 부모님 육성 바로 재생'
      : '예시 음성 QR · 이야기 남기면 실제 QR로 자동 교체',
    voiceUrl,
    singleCopyOrderNotice:
      '원하실 때 한 권씩 인쇄해 우편으로 보내드리는 16쪽 코튼 한지 책자 15쪽에 담겨요',
    magazineDocument,
  };
}

export {LIFE_STORY_CHAPTERS};
