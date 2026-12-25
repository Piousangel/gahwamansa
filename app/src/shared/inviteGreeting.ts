// B안 Phase B2: 닫힌 6종 초대 인사말 프리셋 · 해시 프래그먼트(#c=123456&t=mom&g=morning) 빌더/파서 · 공유 문구 빌더.
// - 자유 텍스트·PII 입력 금지: 닫힌 6종 인사 키와 닫힌 7종 호칭 키만 허용하며, 알 수 없는 키·HTML·잘못된 값은 안전 무시한다.
// - 기존 단일 숫자 해시(#123456) 100% 하위 호환.
// - URL 조각(#)에만 실어 웹 서버 액세스 로그·Referer에 남지 않는다.
import {buildShareMessage, shareLink, type ShareLines} from '../lib/childFormat';

export const INVITE_GREETING_KEYS = ['morning', 'together', 'miss_you', 'healthy', 'thanks', 'love_you'] as const;
export type InviteGreetingKey = (typeof INVITE_GREETING_KEYS)[number];

export const DEFAULT_INVITE_GREETING: InviteGreetingKey = 'morning';

export const INVITE_GREETINGS: Readonly<Record<InviteGreetingKey, string>> = Object.freeze({
  morning: '매일 아침 인사 나눌게요',
  together: '사진 보며 옛날 얘기 들려주세요',
  miss_you: '보고 싶어서 만들었어요',
  healthy: '오늘도 편안한 하루 보내세요',
  thanks: '늘 고마워요, 자주 소식 전할게요',
  love_you: '사랑해요, 함께 이야기 나눠요',
});

export const INVITE_GREETING_ITEMS: ReadonlyArray<{key: InviteGreetingKey; label: string}> = INVITE_GREETING_KEYS.map(key => ({
  key,
  label: INVITE_GREETINGS[key],
}));

export const INVITE_TITLE_KEYS = ['mom', 'dad', 'mother', 'father', 'grandma', 'grandpa', 'parents'] as const;
export type InviteTitleKey = (typeof INVITE_TITLE_KEYS)[number];

const TITLE_KEY_TO_LABEL: Readonly<Record<InviteTitleKey, string>> = Object.freeze({
  mom: '엄마',
  dad: '아빠',
  mother: '어머니',
  father: '아버지',
  grandma: '할머니',
  grandpa: '할아버지',
  parents: '부모님',
});

const LABEL_TO_TITLE_KEY: Readonly<Record<string, InviteTitleKey>> = Object.freeze({
  엄마: 'mom',
  아빠: 'dad',
  어머니: 'mother',
  아버지: 'father',
  할머니: 'grandma',
  할아버지: 'grandpa',
  부모님: 'parents',
});

const CODE_RE = /^\d{6}$/;
const MAX_HASH_LEN = 256;

export type ParsedInviteHash = {
  code: string;
  titleKey: InviteTitleKey | null;
  greetingKey: InviteGreetingKey | null;
};

export function isInviteGreetingKey(raw: unknown): raw is InviteGreetingKey {
  return typeof raw === 'string' && (INVITE_GREETING_KEYS as readonly string[]).includes(raw);
}

export function isInviteTitleKey(raw: unknown): raw is InviteTitleKey {
  return typeof raw === 'string' && (INVITE_TITLE_KEYS as readonly string[]).includes(raw);
}

export function titleKeyFromLabel(label: string | null | undefined): InviteTitleKey | null {
  if (!label) {
    return null;
  }
  const trimmed = label.trim();
  return Object.prototype.hasOwnProperty.call(LABEL_TO_TITLE_KEY, trimmed) ? LABEL_TO_TITLE_KEY[trimmed] : null;
}

export function titleLabelFromKey(key: InviteTitleKey | null | undefined): string | null {
  if (!key || !isInviteTitleKey(key)) {
    return null;
  }
  return TITLE_KEY_TO_LABEL[key];
}

export function formatInviteGreeting(greetingKey: InviteGreetingKey, titleKey?: InviteTitleKey | null): string {
  const text = INVITE_GREETINGS[greetingKey];
  const titleLabel = titleLabelFromKey(titleKey);
  return titleLabel ? `${titleLabel}, ${text}` : text;
}

function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const s = raw.replace(/[\s-]/g, '');
  return CODE_RE.test(s) ? s : null;
}

function safeDecode(s: string): string | null {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

/**
 * 해시 프래그먼트 생성.
 * - titleKey·greetingKey 둘 다 없으면 기존 `#123456` 단일 숫자 해시(100% 하위 호환).
 * - 둘 중 하나라도 유효하면 `#c=123456&t=mom&g=morning` 형태로 생성.
 */
export function buildInviteHash(
  code: string,
  opts?: {titleKey?: InviteTitleKey | null; greetingKey?: InviteGreetingKey | null},
): string | null {
  const normalized = normalizeCode(code);
  if (!normalized) {
    return null;
  }
  const t = opts?.titleKey && isInviteTitleKey(opts.titleKey) ? opts.titleKey : null;
  const g = opts?.greetingKey && isInviteGreetingKey(opts.greetingKey) ? opts.greetingKey : null;
  if (!t && !g) {
    return `#${normalized}`;
  }
  const parts = [`c=${normalized}`];
  if (t) {
    parts.push(`t=${t}`);
  }
  if (g) {
    parts.push(`g=${g}`);
  }
  return `#${parts.join('&')}`;
}

/** https://<도메인>/c 해시 초대 링크 생성 */
export function buildInviteUrl(
  base: string,
  code: string,
  opts?: {titleKey?: InviteTitleKey | null; greetingKey?: InviteGreetingKey | null},
): string | null {
  if (!/^https:\/\/[^\s#?]+$/.test(base)) {
    return null;
  }
  const t = opts?.titleKey && isInviteTitleKey(opts.titleKey) ? opts.titleKey : null;
  const g = opts?.greetingKey && isInviteGreetingKey(opts.greetingKey) ? opts.greetingKey : null;
  if (!t && !g) {
    return shareLink(base, code);
  }
  const hash = buildInviteHash(code, {titleKey: t, greetingKey: g});
  return hash ? `${base.replace(/\/+$/, '')}${hash}` : null;
}

/**
 * 초대 해시 파싱.
 * - 기존 `#123456`, `123 456`, `123-456` 100% 지원.
 * - 신규 `#c=123456&t=mom&g=morning` 지원.
 * - 알 수 없는 키, 잘못된 t/g 값, HTML/스크립트 조각은 안전 무시하고 닫힌 키만 채택.
 */
export function parseInviteHash(rawHash: unknown): ParsedInviteHash | null {
  if (typeof rawHash !== 'string') {
    return null;
  }
  const stripped = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  if (!stripped || stripped.length > MAX_HASH_LEN) {
    return null;
  }
  const decoded = safeDecode(stripped);
  if (decoded === null) {
    return null;
  }
  const legacy = normalizeCode(decoded);
  if (legacy) {
    return {code: legacy, titleKey: null, greetingKey: null};
  }
  const query = stripped.includes('=') ? stripped : decoded;
  if (!query.includes('=')) {
    return null;
  }
  let code: string | null = null;
  let titleKey: InviteTitleKey | null = null;
  let greetingKey: InviteGreetingKey | null = null;
  for (const part of query.split('&')) {
    const eq = part.indexOf('=');
    if (eq <= 0) {
      continue;
    }
    const k = safeDecode(part.slice(0, eq));
    const v = safeDecode(part.slice(eq + 1));
    if (k === null || v === null) {
      continue;
    }
    if (k === 'c') {
      code = normalizeCode(v);
    } else if (k === 't' && isInviteTitleKey(v)) {
      titleKey = v;
    } else if (k === 'g' && isInviteGreetingKey(v)) {
      greetingKey = v;
    }
  }
  if (!code) {
    return null;
  }
  return {code, titleKey, greetingKey};
}

/** 카톡·문자 초대 공유 문구 조립(인사말 프리셋 선택 시 첫 줄에 따뜻한 인용문 포함) */
export function buildInviteShareMessage(params: {
  share: ShareLines;
  safe: string;
  code: string;
  expiry: string | null;
  link: string | null;
  greetingKey?: InviteGreetingKey | null;
  titleLabel?: string | null;
}): string {
  const base = buildShareMessage(params.share, params.safe, params.code, params.expiry, params.link);
  if (!params.greetingKey || !isInviteGreetingKey(params.greetingKey)) {
    return base;
  }
  const tKey = titleKeyFromLabel(params.titleLabel);
  const line = formatInviteGreeting(params.greetingKey, tKey);
  return `“${line}”\n${base}`;
}
