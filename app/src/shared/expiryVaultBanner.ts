// Studio OS v5 Wave 5 Stage 2: 자녀 전용(ChildReport) D-7 만료 보관 안내 배너 순수 판정 모듈.
// - 기본 31일 보관 기간 중 만료 7일 전(1 <= daysRemaining <= 7)에만 노출한다.
// - 8일 이상 숨김, 0일 이하·음수·NaN·미래·비정상 날짜는 fail-closed(숨김).
// - ParentStack 0% 침투(layerBaseline.test.ts 정적·동적 import BFS 가드 강제).
// - 공포 마케팅·인질극·불효·의료 금지어·PII 0건.
import {copy, withTitle} from '../copy/copy';
import type {ParentHistory} from '../features/types';

export const DEFAULT_RETENTION_DAYS = 31;
export const EXPIRY_BANNER_MIN_DAYS = 1;
export const EXPIRY_BANNER_MAX_DAYS = 7;

const KST_OFFSET_MS = 9 * 3600e3;
const DAY_MS = 86_400_000;
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})$/;

const MAX_TITLE_LEN = 16;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?82[-\s.]?)?(?:0?1[016789]|02|0[3-7]\d)[-\s.]?\d{3,4}[-\s.]?\d{4}/;
const INVITE_CODE_RE = /(?<!\d)\d{3}[\s-]?\d{3}(?!\d)/;
const URL_RE = /https?:\/\/\S+|\bwww\.\S+/i;

/** 배너 문구·호칭 절대 금지 패턴 (의료·공포·인질극·감시·불효·어르신) */
export const EXPIRY_BANNER_BANNED_RE =
  /치매|치료|예방|진단|호전|기억력|인지 ?기능|인지 ?개선|감시|추적|불효|후회|안심|자동 ?결제|무료 ?체험|영원히 ?사라|지금 ?결제|마지막 ?기회|놓치지|어르신|아직|못 ?했|미완료|\d+\s*일째|틀렸/;

export type ExpiryVaultInput =
  | {
      daysRemaining: number | null | undefined;
      retentionDays?: number;
      parentTitle?: string | null;
    }
  | {
      createdAtIso: string | null | undefined;
      nowMs?: number;
      retentionDays?: number;
      parentTitle?: string | null;
    };

export type ExpiryVaultCandidate = {
  daysRemaining: number;
  parentTitle: string | null;
};

export type ExpiryVaultBannerModel = {
  visible: boolean;
  daysRemaining: number | null;
  dDayLabel: string | null;
  badgeText: string;
  title: string;
  body: string;
  ctaLabel: string;
  a11yLabel: string;
};

const HIDDEN_MODEL: ExpiryVaultBannerModel = Object.freeze({
  visible: false,
  daysRemaining: null,
  dDayLabel: null,
  badgeText: '',
  title: '',
  body: '',
  ctaLabel: '',
  a11yLabel: '',
});

export function containsExpiryBannerPii(text: string): boolean {
  return EMAIL_RE.test(text) || PHONE_RE.test(text) || INVITE_CODE_RE.test(text) || URL_RE.test(text);
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return false;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidRetentionDays(retentionDays: number): boolean {
  return Number.isInteger(retentionDays) && retentionDays >= EXPIRY_BANNER_MIN_DAYS;
}

/**
 * 생성 시각(YYYY-MM-DD KST 날짜 또는 ISO-8601 타임스탬프)과 현재 시각(nowMs)으로
 * 기본 보관 기간(31일) 만료까지 남은 일수를 계산한다.
 * - 날짜 형식이 깨졌거나 존재하지 않는 달력 날짜, 미래 시각, 비정상 retentionDays 는 null(fail-closed).
 */
export function computeDaysRemaining(
  createdAtIso: string | null | undefined,
  nowMs: number = Date.now(),
  retentionDays: number = DEFAULT_RETENTION_DAYS,
): number | null {
  if (typeof createdAtIso !== 'string' || !Number.isFinite(nowMs) || !isValidRetentionDays(retentionDays)) {
    return null;
  }
  const trimmed = createdAtIso.trim();
  if (!trimmed) {
    return null;
  }

  const ymd = YMD_RE.exec(trimmed);
  if (ymd) {
    const y = Number(ymd[1]);
    const m = Number(ymd[2]);
    const d = Number(ymd[3]);
    if (!isValidCalendarDate(y, m, d)) {
      return null;
    }
    const createdDayNum = Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
    const nowKstDayNum = Math.floor((nowMs + KST_OFFSET_MS) / DAY_MS);
    const elapsedDays = nowKstDayNum - createdDayNum;
    if (elapsedDays < 0) {
      return null;
    }
    return retentionDays - elapsedDays;
  }

  const iso = ISO_DATETIME_RE.exec(trimmed);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (!isValidCalendarDate(y, m, d)) {
      return null;
    }
    const createdMs = Date.parse(trimmed);
    if (!Number.isFinite(createdMs) || createdMs > nowMs) {
      return null;
    }
    const remainingMs = createdMs + retentionDays * DAY_MS - nowMs;
    if (remainingMs <= 0) {
      return 0;
    }
    return Math.ceil(remainingMs / DAY_MS);
  }

  return null;
}

function normalizeDaysRemaining(daysRemaining: number | null | undefined): number | null {
  if (typeof daysRemaining !== 'number' || !Number.isFinite(daysRemaining) || daysRemaining <= 0) {
    return null;
  }
  return Math.ceil(daysRemaining);
}

/** 만료 7일 전(1 <= daysRemaining <= 7)인지 순수 판정. 8일 이상·0 이하·NaN 은 false(fail-closed). */
export function shouldShowExpiryVaultBanner(daysRemaining: number | null | undefined): boolean {
  const normalized = normalizeDaysRemaining(daysRemaining);
  if (normalized === null) {
    return false;
  }
  return normalized >= EXPIRY_BANNER_MIN_DAYS && normalized <= EXPIRY_BANNER_MAX_DAYS;
}

/** 호칭 정규화: PII·금지어·'어르신'·기본 호칭('부모님')·빈 값은 null 로 폴백해 기본 문구를 쓴다. */
export function sanitizeBannerParentTitle(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const s = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s || s === '부모님' || s.length > MAX_TITLE_LEN) {
    return null;
  }
  if (EXPIRY_BANNER_BANNED_RE.test(s) || containsExpiryBannerPii(s)) {
    return null;
  }
  return s;
}

/**
 * 자녀 지난 날(ParentHistory[])에서 공개 중인(shared=true) 기록 중
 * D-7~D-1 구간에 들어온 가장 임박한 기록 1건의 잔여 일수와 호칭을 찾는다.
 * - 비공개(shared=false), 만료됨(<=0), 여유 있음(>=8), 깨진 날짜는 모두 제외(fail-closed).
 */
export function resolveExpiryCandidateFromHistory(
  list: readonly ParentHistory[],
  nowMs: number = Date.now(),
  retentionDays: number = DEFAULT_RETENTION_DAYS,
): ExpiryVaultCandidate | null {
  if (!Array.isArray(list) || list.length === 0 || !Number.isFinite(nowMs) || !isValidRetentionDays(retentionDays)) {
    return null;
  }
  let best: ExpiryVaultCandidate | null = null;
  const multipleParents = list.length > 1;
  for (const h of list) {
    if (!h || !h.shared || !Array.isArray(h.items) || h.items.length === 0) {
      continue;
    }
    for (const item of h.items) {
      if (!item) {
        continue;
      }
      const days = computeDaysRemaining(item.answeredDate, nowMs, retentionDays);
      if (!shouldShowExpiryVaultBanner(days)) {
        continue;
      }
      const normalized = normalizeDaysRemaining(days)!;
      if (!best || normalized < best.daysRemaining) {
        best = {
          daysRemaining: normalized,
          parentTitle: multipleParents ? null : sanitizeBannerParentTitle(h.title),
        };
      }
    }
  }
  return best;
}

export function resolveExpiryDaysFromHistory(
  list: readonly ParentHistory[],
  nowMs: number = Date.now(),
  retentionDays: number = DEFAULT_RETENTION_DAYS,
): number | null {
  return resolveExpiryCandidateFromHistory(list, nowMs, retentionDays)?.daysRemaining ?? null;
}

const fillN = (tpl: string, n: number) => tpl.split('{n}').join(String(n));

/**
 * D-7 만료 보관 안내 배너 렌더링 모델을 생성한다.
 * - 노출 조건(1 <= daysRemaining <= 7) 미충족 시 visible=false 모델을 반환한다.
 */
export function evaluateExpiryVaultBanner(input: ExpiryVaultInput | null | undefined): ExpiryVaultBannerModel {
  if (!input) {
    return HIDDEN_MODEL;
  }
  const retentionDays = input.retentionDays ?? DEFAULT_RETENTION_DAYS;
  if (!isValidRetentionDays(retentionDays)) {
    return HIDDEN_MODEL;
  }
  const rawDays =
    'daysRemaining' in input
      ? input.daysRemaining
      : computeDaysRemaining(input.createdAtIso, input.nowMs ?? Date.now(), retentionDays);

  if (!shouldShowExpiryVaultBanner(rawDays)) {
    return HIDDEN_MODEL;
  }

  const days = normalizeDaysRemaining(rawDays)!;
  const eb = copy.child.expiry_banner;
  const safeTitle = sanitizeBannerParentTitle(input.parentTitle);
  const badgeText = fillN(eb.badge, days);
  const title = safeTitle ? fillN(withTitle(eb.title_named, safeTitle), days) : fillN(eb.title, days);
  const body = eb.body;
  const ctaLabel = eb.cta;
  const a11yLabel = eb.a11y.split('{제목}').join(title).split('{본문}').join(body).split('{버튼}').join(ctaLabel);

  return {
    visible: true,
    daysRemaining: days,
    dDayLabel: `D-${days}`,
    badgeText,
    title,
    body,
    ctaLabel,
    a11yLabel,
  };
}
