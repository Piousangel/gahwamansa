import {STAGE_A_SUNDAY_ARCHIVE, type SundayInterviewArchiveItem} from '../data/stageADemoData';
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
 * 52주 한국 계절·명절·기념일 태그 매핑 (1~52주차 1:1 완결).
 */
const SUNDAY_HOLIDAY_TAGS_52: readonly string[] = [
  // 1부 봄 · 어린 날 (1~13주)
  '입춘 · 골목 추억',
  '봄 부엌 · 집밥',
  '봄소풍',
  '물놀이 · 여름나기',
  '겨울밤 간식',
  '설날',
  '봄날 골목놀이',
  '추석 달밤',
  '스승의 날',
  '동네 마루 저녁',
  '시골 장날',
  '형제자매의 정',
  '고향 풍경',
  // 2부 여름 · 청춘과 일 (14~26주)
  '여름 라디오',
  '어버이날 · 첫 월급',
  '타지 첫걸음',
  '여름장마 · 단골집',
  '동네 극장',
  '첫 일터의 아침',
  '여름 기차여행',
  '초복 · 청춘의 꿈',
  '멋 부린 날',
  '고마운 동료',
  '월급날 저녁 밥상',
  '어른의 첫날',
  '청춘의 기록',
  // 3부 가을 · 우리 가족 (27~39주)
  '첫 만남',
  '가을 결혼식',
  '신혼 살림',
  '첫 보금자리',
  '아이 첫 품',
  '첫 걸음마',
  '가을비 저녁',
  '아이 키운 날',
  '단풍 · 가족 여행',
  '김장 · 단골 반찬',
  '입학 · 졸업식',
  '함께 넘은 고비',
  '배우자의 곁',
  // 4부 겨울 · 남기고 싶은 말 (40~52주)
  '인생의 선택',
  '겨울 찻잔',
  '동지 · 제철 밥상',
  '사계절 풍경',
  '오랜 친구',
  '자식에게 고마움',
  '따뜻한 당부',
  '손주에게 한마디',
  '우리 집 가풍',
  '올해 함께할 일',
  '세월 한 문장',
  '내 인생 책 제목',
  '연말 · 나에게 인사',
] as const;

export const SUNDAY_STORIES_52: readonly SundayStoryWeekMeta[] = SUNDAY_LIFE_QUESTIONS_52.map(
  (q: SundayLifeQuestion, idx: number): SundayStoryWeekMeta => {
    const season = SEASON_BY_CHAPTER[q.chapterId];
    return {
      week: q.week,
      seasonId: season.id,
      seasonLabel: season.label,
      chapterId: q.chapterId,
      chapterTitle: q.chapter,
      bookletChapterTitle: season.bookletChapterTitle,
      bookletPageNumber: 15,
      holidayTag: SUNDAY_HOLIDAY_TAGS_52[idx] ?? season.label,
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
  const safeTz = Number.isFinite(tzOffsetMin)
    ? Math.max(MIN_TZ_OFFSET_MIN, Math.min(MAX_TZ_OFFSET_MIN, Math.trunc(tzOffsetMin)))
    : DEFAULT_KST_OFFSET_MIN;

  const rawNow = nowMs === undefined ? Date.now() : nowMs;
  if (!Number.isFinite(rawNow)) {
    const story = SUNDAY_STORIES_52[0];
    return {
      week: story.week,
      seasonId: story.seasonId,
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

/**
 * 가족 앨범·지난 기록용 무죄책감 4계절 책장 진행 요약.
 */
export function summarizeSundayShelfProgress(
  archiveItems: readonly SundayInterviewArchiveItem[],
): SundayShelfProgressSummary {
  const seenWeeks = new Set<number>();
  const bySeason: Record<SundaySeasonId, number> = {
    spring: 0,
    summer: 0,
    autumn: 0,
    winter: 0,
  };

  for (const item of archiveItems) {
    if (!Number.isFinite(item.week)) {
      continue;
    }
    const wk = Math.trunc(item.week);
    if (wk < 1 || wk > SUNDAY_STORIES_52.length || seenWeeks.has(wk)) {
      continue;
    }
    seenWeeks.add(wk);
    const meta = getSundayStoryMeta(wk);
    bySeason[meta.seasonId] += 1;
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

function buildLargePrintSummary(transcript: string, maxChars = 110): string {
  const cleaned = transcript.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  const sliced = cleaned.slice(0, maxChars - 1).trimEnd();
  return `${sliced}…`;
}

/**
 * 16쪽 코튼 한지 책자 15쪽 챕터 미리보기 매퍼.
 * - 실제 저장된 일요일 구술 기록(또는 데모 시드)을 16쪽 펼침면(15쪽) 모델과 음성 QR로 직결한다.
 * - 순수 단권 제작 안내만 포함하며 정기 청구·혼합 상품 표현 0건을 유지한다.
 */
export function buildSundayChapterBookPreview(
  archiveItems: readonly SundayInterviewArchiveItem[],
  options?: {
    readonly selectedWeek?: number;
    readonly familyName?: string;
    readonly issueLabel?: string;
  },
): SundayChapterBookPreview {
  const hasRealArchive = archiveItems.length > 0;
  const requestedWeek =
    options?.selectedWeek !== undefined && Number.isFinite(options.selectedWeek)
      ? Math.trunc(options.selectedWeek)
      : undefined;

  const matched =
    requestedWeek !== undefined
      ? archiveItems.find(item => item.week === requestedWeek)
      : undefined;
  const sourceStory = matched ?? archiveItems[0] ?? STAGE_A_SUNDAY_ARCHIVE[0];
  const meta = getSundayStoryMeta(sourceStory.week);
  const voiceToken = `sunday-w${String(meta.week).padStart(2, '0')}-2612`;
  const voiceUrl = buildVoiceQrUrl(voiceToken);

  const magazineDocument = createDefaultMonthlyMagazine({
    familyName: options?.familyName,
    issueLabel: options?.issueLabel,
    sundayHighlight: {
      week: meta.week,
      chapterTitle: sourceStory.chapterTitle || meta.chapterTitle,
      seasonLabel: meta.seasonLabel,
      holidayTag: meta.holidayTag,
      question: sourceStory.question || meta.parentQuestion,
      recordedDate: sourceStory.recordedDate,
      durationLabel: sourceStory.durationLabel,
      editedTranscript: sourceStory.editedTranscript,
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
    chapterTitle: sourceStory.chapterTitle || meta.chapterTitle,
    bookletChapterTitle: meta.bookletChapterTitle,
    question: sourceStory.question || meta.parentQuestion,
    recordedDate: sourceStory.recordedDate,
    durationLabel: sourceStory.durationLabel,
    largePrintSummary: buildLargePrintSummary(sourceStory.editedTranscript),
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
