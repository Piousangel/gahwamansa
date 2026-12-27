// 가화만사성 30일치 정품 콘텐츠 팩(96종) 연동 모듈.
// - dailyMemoryQuestions 30 + proverbSongCompletions 30 + childConversationChips 30 + stampSummaries 6 = 96종.
// - KST 기준 결정론적 30일 순환, 속담·민요 결정론적 셔플, questionId+choiceId 1:1 외래키 매핑.
import rawGahwaPack from '../data/gahwa-family-content-30d.json';

export type ProverbSongKind = 'proverb' | 'folk_song';
export type GahwaStampId = 'fresh' | 'calm' | 'joyful' | 'tired' | 'miss_family' | 'course_done';

export interface GahwaCopyGuardrails {
  copyBanCompliant: true;
  noMedicalClaims: true;
  noExamOrScoreTone: true;
  publicDomainProverbsAndFolkSongsOnly: true;
  zeroChildElderWord: true;
  zeroAnbuOrSurveillanceCopy: true;
}

export interface MemoryQuestionChoice {
  choiceId: string;
  label: string;
  warmReply: string;
}

export interface DailyMemoryQuestionItem {
  id: string;
  day: number;
  themeTag: string;
  question: string;
  subPrompt: string;
  choices: MemoryQuestionChoice[];
}

export interface ProverbSongChoice {
  choiceId: string;
  label: string;
  isClassic: boolean;
}

export interface ProverbSongCompletionItem {
  id: string;
  day: number;
  kind: ProverbSongKind;
  promptLine: string;
  hint: string;
  choices: ProverbSongChoice[];
  classicReaction: string;
  playfulReaction: string;
}

export interface ChildOpenerEntry {
  callOpenerChip: string;
  followUpHint: string;
  smsFallback: string;
}

export interface ChildConversationChipSet {
  id: string;
  day: number;
  questionId: string;
  openerByChoiceId: Partial<Record<string, ChildOpenerEntry>>;
}

export interface StampSummaryItem {
  stampId: GahwaStampId;
  seniorButtonLabel: string;
  seniorConfirmMessage: string;
  childHomeSummary: string;
  childToneBadge: string;
  suggestedActionChip: string;
}

export interface GahwaFamilyContentPack {
  schemaVersion: 'gahwa.family.content-pack.v1';
  packId: string;
  locale: 'ko-KR';
  copyGuardrails: GahwaCopyGuardrails;
  dailyMemoryQuestions: DailyMemoryQuestionItem[];
  proverbSongCompletions: ProverbSongCompletionItem[];
  childConversationChips: ChildConversationChipSet[];
  stampSummaries: StampSummaryItem[];
}

export const GAHWA_CONTENT_PACK = rawGahwaPack as GahwaFamilyContentPack;

/** KST 날짜 문자열(YYYY-MM-DD) → 1..30 결정론적 일차 */
export function daySlot30FromKstYmd(kstYmd: string): number {
  const ms = Date.parse(`${kstYmd}T00:00:00Z`);
  if (Number.isNaN(ms)) {
    return 1;
  }
  const epochDay = Math.floor(ms / 86_400_000);
  return (Math.abs(epochDay) % GAHWA_CONTENT_PACK.dailyMemoryQuestions.length) + 1;
}

/** 오늘의 3분 추억 질문 + 옛 속담·노래 1세트 조회 */
export function getTodayGahwaRounds(kstYmd: string): {
  day: number;
  memoryQuestion: DailyMemoryQuestionItem;
  proverbSong: ProverbSongCompletionItem;
} {
  const day = daySlot30FromKstYmd(kstYmd);
  const memoryQuestion = GAHWA_CONTENT_PACK.dailyMemoryQuestions[day - 1] ?? GAHWA_CONTENT_PACK.dailyMemoryQuestions[0];
  const proverbSong = GAHWA_CONTENT_PACK.proverbSongCompletions[day - 1] ?? GAHWA_CONTENT_PACK.proverbSongCompletions[0];
  return {day, memoryQuestion, proverbSong};
}

/** 속담·민요 보기 표시용 결정론적 셔플 (같은 날짜에는 같은 순서, 날짜가 바뀌면 분산) */
export function shuffleProverbChoicesForDay(
  item: ProverbSongCompletionItem,
  kstYmd: string,
): ProverbSongChoice[] {
  const list = [...item.choices];
  let seed = (item.day * 2654435761) >>> 0;
  for (let i = 0; i < kstYmd.length; i += 1) {
    seed = Math.imul(seed ^ kstYmd.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  for (let i = list.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/** 부모님이 고르신 choiceId → 자녀 홈 전화 첫마디 칩 조회 (1:1 외래키 매핑) */
export function getChildOpenerForChoice(
  questionId: string,
  choiceId: string,
): ChildOpenerEntry | null {
  const pair = GAHWA_CONTENT_PACK.childConversationChips.find(
    item => item.questionId === questionId,
  );
  const opener = pair?.openerByChoiceId[choiceId];
  return opener ?? null;
}

/**
 * 부모님이 고르신 선택지 라벨 또는 오늘 날짜 기반으로 자녀 홈 맞춤 대화 소재 칩 2~3개를 반환.
 * - 선택지 라벨이 30일 팩의 choice.label 과 정확히 일치하면 해당 questionId+choiceId 외래키 엔트리를 1순위로 배치.
 * - 매칭이 없더라도 오늘 일차(kstYmd)의 모든 선택지 대화 소재를 반환해 빈 공간 0% 보장.
 */
export function getChildConversationChipsForAnswer(
  kstYmd: string,
  chosenLabel?: string | null,
  maxCount = 3,
): {key: string; entry: ChildOpenerEntry}[] {
  const out: {key: string; entry: ChildOpenerEntry}[] = [];
  const seen = new Set<string>();
  const push = (key: string, entry: ChildOpenerEntry | null | undefined) => {
    if (!entry || seen.has(entry.callOpenerChip) || out.length >= maxCount) {
      return;
    }
    seen.add(entry.callOpenerChip);
    out.push({key, entry});
  };

  if (chosenLabel) {
    const trimmed = chosenLabel.trim();
    for (const q of GAHWA_CONTENT_PACK.dailyMemoryQuestions) {
      const matched = q.choices.find(ch => ch.label === trimmed || ch.label.includes(trimmed) || trimmed.includes(ch.label));
      if (matched) {
        push(`${q.id}-${matched.choiceId}`, getChildOpenerForChoice(q.id, matched.choiceId));
        for (const sibling of q.choices) {
          if (sibling.choiceId !== matched.choiceId) {
            push(`${q.id}-${sibling.choiceId}`, getChildOpenerForChoice(q.id, sibling.choiceId));
          }
        }
        break;
      }
    }
  }

  const {memoryQuestion} = getTodayGahwaRounds(kstYmd);
  for (const ch of memoryQuestion.choices) {
    push(`${memoryQuestion.id}-${ch.choiceId}`, getChildOpenerForChoice(memoryQuestion.id, ch.choiceId));
  }
  return out;
}

/** 도장 ID → 어르신 확인 문구 & 자녀 홈 상태 요약 조회 */
export function getStampSummary(stampId: GahwaStampId): StampSummaryItem {
  return (
    GAHWA_CONTENT_PACK.stampSummaries.find(s => s.stampId === stampId) ??
    GAHWA_CONTENT_PACK.stampSummaries[0]
  );
}

/** 어르신 홈 1탭 인사 도장 기본 선택지 3종(상쾌해요 · 평온해요 · 조금 피곤해요) + 확장 조회 */
export const ELDER_PRIMARY_STAMP_IDS: readonly GahwaStampId[] = ['fresh', 'calm', 'tired'];

/** 30일 정품 질문(GMQ-01..GMQ-30)별 시각 주제 100% 정합 번들 사진 URI 매핑 */
export const GAHWA_QUESTION_PHOTO_URI: Readonly<Record<string, string>> = {
  'GMQ-01': 'bundled://topic-winter-hearth',
  'GMQ-02': 'bundled://topic-season-tree',
  'GMQ-03': 'bundled://topic-market',
  'GMQ-04': 'bundled://topic-meal-table',
  'GMQ-05': 'bundled://topic-meal-table',
  'GMQ-06': 'bundled://topic-radio-room',
  'GMQ-07': 'bundled://topic-steam-pot',
  'GMQ-08': 'bundled://topic-meal-table',
  'GMQ-09': 'bundled://topic-season-tree',
  'GMQ-10': 'bundled://topic-market',
  'GMQ-11': 'bundled://topic-picnic-grass',
  'GMQ-12': 'bundled://topic-picnic-grass',
  'GMQ-13': 'bundled://topic-season-tree',
  'GMQ-14': 'bundled://topic-persimmon-yard',
  'GMQ-15': 'bundled://topic-winter-hearth',
  'GMQ-16': 'bundled://topic-steam-pot',
  'GMQ-17': 'bundled://topic-persimmon-yard',
  'GMQ-18': 'bundled://topic-meal-table',
  'GMQ-19': 'bundled://topic-persimmon-yard',
  'GMQ-20': 'bundled://topic-meal-table',
  'GMQ-21': 'bundled://topic-steam-pot',
  'GMQ-22': 'bundled://topic-radio-room',
  'GMQ-23': 'bundled://topic-season-tree',
  'GMQ-24': 'bundled://topic-winter-hearth',
  'GMQ-25': 'bundled://topic-radio-room',
  'GMQ-26': 'bundled://topic-steam-pot',
  'GMQ-27': 'bundled://topic-persimmon-yard',
  'GMQ-28': 'bundled://topic-meal-table',
  'GMQ-29': 'bundled://topic-season-tree',
  'GMQ-30': 'bundled://topic-picnic-grass',
};

/** 질문 ID 또는 선택지·테마 문자열에 대응하는 정합 번들 사진 URI 를 반환한다. */
export function getBundledTopicUriForQuestion(questionIdOrHint?: string | null): string {
  if (questionIdOrHint) {
    const direct = GAHWA_QUESTION_PHOTO_URI[questionIdOrHint.trim().toUpperCase()];
    if (direct) {
      return direct;
    }
    const needle = questionIdOrHint.trim();
    const matched = GAHWA_CONTENT_PACK.dailyMemoryQuestions.find(
      q =>
        q.id === needle ||
        q.themeTag === needle ||
        q.question === needle ||
        q.choices.some(ch => ch.label === needle || ch.label.includes(needle) || needle.includes(ch.label)),
    );
    if (matched && GAHWA_QUESTION_PHOTO_URI[matched.id]) {
      return GAHWA_QUESTION_PHOTO_URI[matched.id];
    }
  }
  return 'bundled://topic-season-tree';
}
