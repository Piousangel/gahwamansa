// B안 Phase B4-A: 자녀용 9:16 주간 가족 앨범 공유 카드 순수 도메인 빌더 (DB 변경 0 · 신규 npm 0 · $0 OSS).
// - 자녀 화면(ChildHome / ChildReport)이 이미 보유한 주간 요약 데이터로 카드 모델과 안전 공유 텍스트를 생성한다.
// - 절대 금지어(치매/치료/예방/진단/점수/등급/순위/스트릭 압박 N일째·못 했·아직·미완료/감시/효도/어르신) 0건 보장.
// - 프라이버시 가드: 이메일·전화번호·6자리 초대 코드·URL·긴 자유 입력 원문 유출 0건 보장.
// - 호칭 조사 규칙: hasFinalConsonant 기반 '와'/'과' 자동 적용(예: '엄마와', '부모님과', '엄마·아빠와').
import {copy} from '../copy/copy';
import {formatAnswerDate} from '../lib/childFormat';
import {hasFinalConsonant} from '../lib/josa';
import type {ChildParent, ParentHistory} from '../features/types';

const KST_MS = 9 * 3600e3;
const DAY_MS = 86400e3;
const DEFAULT_WINDOW_DAYS = 7;
const DEFAULT_MAX_HIGHLIGHTS = 3;
const MAX_KEYWORD_LEN = 30;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export type WeeklyAlbumEntry = {
  answeredDate: string; // YYYY-MM-DD (KST)
  promptShort?: string | null;
  choiceLabel: string;
};

export type WeeklyAlbumSource = {
  parentId?: string;
  title: string;
  shared: boolean;
  entries: readonly WeeklyAlbumEntry[];
};

export type WeeklyAlbumHighlight = {
  dateLabel: string;
  promptShort: string | null;
  choiceLabel: string;
};

export type WeeklyAlbumCardData = {
  hasRecords: boolean;
  parentTitle: string;
  titleText: string;
  dateRangeLabel: string;
  sharedDays: number;
  daysBadgeText: string;
  summaryLine: string;
  highlights: readonly WeeklyAlbumHighlight[];
  brandHeader: string;
  brandSignature: string;
  shareText: string;
};

/** 카드·공유 텍스트 절대 금지 패턴 (의료·점수·순위·스트릭 압박·감시·효도·죄책감·자녀 화면 '어르신' 금지) */
export const WEEKLY_CARD_BANNED_RE =
  /치매|치료|예방|진단|호전|두뇌|뇌 ?건강|인지 ?기능|기억력|점수|등급|순위|연속|\d+\s*일째|못 ?했|안 ?했|아직|미완료|틀렸|빠진 ?날|감시|이상 ?감지|안부|안심|실시간|지켜|효도|불효|후회|죄책감|자동 ?결제|무료 ?체험|어르신/;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?82[-\s.]?)?(?:0?1[016789]|02|0[3-7]\d)[-\s.]?\d{3,4}[-\s.]?\d{4}/;
const INVITE_CODE_RE = /(?<!\d)\d{3}[\s-]?\d{3}(?!\d)/;
const URL_RE = /https?:\/\/\S+|\bwww\.\S+/i;

export function containsWeeklyCardBanned(text: string): boolean {
  return WEEKLY_CARD_BANNED_RE.test(text);
}

export function containsWeeklyCardPii(text: string): boolean {
  return EMAIL_RE.test(text) || PHONE_RE.test(text) || INVITE_CODE_RE.test(text) || URL_RE.test(text);
}

function isSafeSnippet(raw: unknown): raw is string {
  if (typeof raw !== 'string') {
    return false;
  }
  const s = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s || s.length > MAX_KEYWORD_LEN) {
    return false;
  }
  if (containsWeeklyCardBanned(s) || containsWeeklyCardPii(s)) {
    return false;
  }
  return true;
}

/** 호칭 정규화: '어르신'·금지어·PII·빈 값은 안전한 기본 호칭 '부모님'으로 대체한다 */
export function sanitizeWeeklyTitle(raw: string | null | undefined): string {
  if (typeof raw !== 'string') {
    return '부모님';
  }
  const s = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s || s.length > 16 || containsWeeklyCardBanned(s) || containsWeeklyCardPii(s)) {
    return '부모님';
  }
  return s;
}

/** 호칭 + 조사('와'/'과') 조합. 받침 판정 불가 시 기본 '부모님과'로 안전 폴백 */
export function titleWithCompanionParticle(title: string): string {
  const safe = sanitizeWeeklyTitle(title);
  const final = hasFinalConsonant(safe);
  if (final === null) {
    return '부모님과';
  }
  return `${safe}${final ? '과' : '와'}`;
}

function kstYmd(ms: number): string {
  return new Date(ms + KST_MS).toISOString().slice(0, 10);
}

function parseYmdUtcMs(ymd: string): number | null {
  if (!YMD_RE.test(ymd)) {
    return null;
  }
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt.getTime();
}

function formatRangePart(ymd: string, includeYear: boolean): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return includeYear ? `${y}년 ${m}월 ${d}일` : `${m}월 ${d}일`;
}

/** KST 기준 최근 N일(기본 7일, 오늘 포함) 범위와 표시 문자열을 만든다 */
export function kstWindowRange(now: Date = new Date(), days: number = DEFAULT_WINDOW_DAYS): {
  startYmd: string;
  endYmd: string;
  label: string;
} {
  const safeNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const safeDays = Number.isFinite(days) ? Math.max(1, Math.min(31, Math.floor(days))) : DEFAULT_WINDOW_DAYS;
  const endYmd = kstYmd(safeNow.getTime());
  const endMs = parseYmdUtcMs(endYmd)!;
  const startYmd = new Date(endMs - (safeDays - 1) * DAY_MS).toISOString().slice(0, 10);
  const crossYear = startYmd.slice(0, 4) !== endYmd.slice(0, 4);
  const label =
    startYmd === endYmd
      ? formatRangePart(endYmd, false)
      : `${formatRangePart(startYmd, crossYear)} ~ ${formatRangePart(endYmd, crossYear)}`;
  return {startYmd, endYmd, label};
}

/** ChildHome 의 ChildParent[] -> 주간 카드 입력으로 변환 */
export function weeklySourcesFromSummary(parents: readonly ChildParent[]): WeeklyAlbumSource[] {
  return parents.map(p => {
    const entries: WeeklyAlbumEntry[] = [];
    if (Array.isArray(p.month)) {
      for (const m of p.month) {
        entries.push({
          answeredDate: m.answeredDate,
          promptShort: m.promptShort,
          choiceLabel: m.choiceLabel,
        });
      }
    }
    if (p.latest) {
      entries.push({
        answeredDate: p.latest.answeredDate,
        promptShort: p.latest.prompt,
        choiceLabel: p.latest.choiceLabel,
      });
    }
    return {
      parentId: p.parentId,
      title: p.title,
      shared: p.shared,
      entries,
    };
  });
}

/** ChildReport 의 ParentHistory[] -> 주간 카드 입력으로 변환 */
export function weeklySourcesFromHistory(histories: readonly ParentHistory[]): WeeklyAlbumSource[] {
  return histories.map(h => ({
    parentId: h.parentId,
    title: h.title,
    shared: h.shared,
    entries: h.items.map(it => ({
      answeredDate: it.answeredDate,
      promptShort: it.promptShort,
      choiceLabel: it.choiceLabel,
    })),
  }));
}

function joinUniqueTitles(titles: readonly string[]): string {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of titles) {
    const t = sanitizeWeeklyTitle(raw);
    if (!seen.has(t)) {
      seen.add(t);
      clean.push(t);
    }
  }
  if (!clean.length) {
    return '부모님';
  }
  return clean.slice(0, 2).join('·');
}

/**
 * 9:16 주간 가족 앨범 카드 데이터와 RN Share 용 안전 텍스트 요약을 생성한다.
 * - shared=true 인 어르신의 최근 7일(KST) 안전 기록만 집계한다.
 * - 기록이 0일이면 죄책감 없는 첫 주 안내 상태를 반환하고 shareText 는 빈 문자열을 반환한다.
 */
export function buildWeeklyAlbumCard(
  sources: readonly WeeklyAlbumSource[],
  opts?: {now?: Date; maxHighlights?: number},
): WeeklyAlbumCardData {
  const rawNow = opts?.now;
  const now = rawNow instanceof Date && Number.isFinite(rawNow.getTime()) ? rawNow : new Date();
  const rawMax = opts?.maxHighlights;
  const maxHighlights =
    typeof rawMax === 'number' && Number.isFinite(rawMax)
      ? Math.max(1, Math.min(5, Math.floor(rawMax)))
      : DEFAULT_MAX_HIGHLIGHTS;
  const w = copy.child.weekly_card;
  const {startYmd, endYmd, label: dateRangeLabel} = kstWindowRange(now, DEFAULT_WINDOW_DAYS);

  const sharedSources = sources.filter(s => s.shared);
  const activeTitles: string[] = [];
  const dedup = new Map<string, {ymd: string; promptShort: string | null; choiceLabel: string}>();

  for (const src of sharedSources) {
    let addedForSrc = false;
    for (const entry of src.entries) {
      if (parseYmdUtcMs(entry.answeredDate) === null) {
        continue;
      }
      if (entry.answeredDate < startYmd || entry.answeredDate > endYmd) {
        continue;
      }
      if (!isSafeSnippet(entry.choiceLabel)) {
        continue;
      }
      const choiceLabel = entry.choiceLabel.normalize('NFC').replace(/\s+/g, ' ').trim();
      const promptShort = isSafeSnippet(entry.promptShort)
        ? entry.promptShort.normalize('NFC').replace(/\s+/g, ' ').trim()
        : null;
      const key = `${entry.answeredDate}|${choiceLabel}`;
      if (!dedup.has(key)) {
        dedup.set(key, {ymd: entry.answeredDate, promptShort, choiceLabel});
      }
      addedForSrc = true;
    }
    if (addedForSrc) {
      activeTitles.push(src.title);
    }
  }

  const allSafeTitles = activeTitles.length ? activeTitles : sharedSources.map(s => s.title);
  const parentTitle = joinUniqueTitles(allSafeTitles);
  const titleText =
    sharedSources.length > 2
      ? w.title_many
      : `${titleWithCompanionParticle(parentTitle)} 함께한 이번 주`;

  const sorted = [...dedup.values()].sort((a, b) => b.ymd.localeCompare(a.ymd));
  const uniqueDates = new Set(sorted.map(x => x.ymd));
  const sharedDays = uniqueDates.size;

  if (sharedDays === 0) {
    return {
      hasRecords: false,
      parentTitle,
      titleText: w.empty_title,
      dateRangeLabel,
      sharedDays: 0,
      daysBadgeText: w.empty_badge,
      summaryLine: w.empty_body,
      highlights: [],
      brandHeader: w.brand_header,
      brandSignature: w.signature,
      shareText: '',
    };
  }

  const highlights: WeeklyAlbumHighlight[] = sorted.slice(0, maxHighlights).map(item => ({
    dateLabel: formatAnswerDate(item.ymd, now),
    promptShort: item.promptShort,
    choiceLabel: item.choiceLabel,
  }));

  const daysBadgeText = w.days_line.split('{n}').join(String(sharedDays));
  const summaryLine = w.summary_line;

  const highlightLines = highlights.map(h =>
    h.promptShort
      ? `· ${h.dateLabel} · ${h.promptShort} 「${h.choiceLabel}」`
      : `· ${h.dateLabel} · 「${h.choiceLabel}」`,
  );

  const shareText = [
    `[${w.brand_header}]`,
    `${titleText} (${dateRangeLabel})`,
    `${daysBadgeText}.`,
    '',
    ...highlightLines,
    '',
    `${summaryLine}.`,
    w.signature,
  ].join('\n');

  return {
    hasRecords: true,
    parentTitle,
    titleText,
    dateRangeLabel,
    sharedDays,
    daysBadgeText,
    summaryLine,
    highlights,
    brandHeader: w.brand_header,
    brandSignature: w.signature,
    shareText,
  };
}
