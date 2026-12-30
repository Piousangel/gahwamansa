/**
 * 가화만사성 첫 60초 가족 초대·연결 순수 헬퍼 모듈.
 * - React/RN 및 자녀·결제 모듈 의존성 0건(순수 TypeScript).
 * - 시니어 입력 정규화(허용 도메인 화이트리스트 + Fail-Closed), 3+3 시각 그룹핑,
 *   6대 에러 친절 복구 안내, 자녀 공유 문구 포매팅을 제공한다.
 */
import {
  buildInviteHash,
  formatInviteGreeting,
  isInviteGreetingKey,
  titleKeyFromLabel,
  type InviteGreetingKey,
} from './inviteGreeting';

export const INVITE_CODE_LENGTH = 6;
export const DEFAULT_INVITE_HOST = 'gahwamansa.com';
export const ALLOWED_INVITE_HOSTS: ReadonlySet<string> = new Set([
  'gahwamansa.com',
  'www.gahwamansa.com',
]);

const MAX_INPUT_LENGTH = 2000;
const ALLOWED_PARENT_TITLES = new Set([
  '엄마',
  '아빠',
  '어머니',
  '아버지',
  '할머니',
  '할아버지',
  '부모님',
]);

// XSS·스크립트·HTML Fail-Closed 차단 패턴(널 바이트는 문자열 검사로 분리해 no-control-regex 경고 0건)
const DANGEROUS_INPUT_RE = /[<>]|javascript\s*:|vbscript\s*:|data\s*:|\bon[a-z]+\s*=/i;

// 본문 내 모든 스킴 URL·프로토콜 상대 URL·스킴 생략 URL 토큰 탐지(비허용 도메인·비-HTTPS 즉시 Fail-Closed)
const ANY_URL_RE = /[a-z][a-z0-9+.-]*:\/\/[^\s]+/gi;
const HAS_URL_RE = /[a-z][a-z0-9+.-]*:\/\//i;
const PROTOCOL_RELATIVE_URL_RE = /(?:^|[\s(「『"'<])\/\/[^\s]+/;
const HTTPS_URL_PARTS_RE = /^https:\/\/([^/?#:@]+)(?::\d+)?(\/[^\s#]*)?(?:#([^\s]*))?$/i;
const SCHEMELESS_URL_RE =
  /(?:^|[^\w./-])((?:[^\s/@]+@)?(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?::\d+)?(?:[/?#][^\s]*)?|\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?[/?#][^\s]*))/gi;
const SCHEMELESS_URL_PARTS_RE = /^([^/?#:@]+)(?::\d+)?(\/[^\s#]*)?(?:#([^\s]*))?$/i;

// 한국 전화번호(휴대폰, 국제 +82, 인터넷전화 070, 안심번호 050x, 무료 080, 지역번호, 대표번호) 오추출 방지
const PHONE_NUMBER_RE =
  /(?:^|[^\d+])(?:\+?82[\s\-·.]*0?(?:1[016789]|70|80|50\d|[2-6]\d?)[\s\-·.]*\d{3,4}[\s\-·.]*\d{4}|(?:01[016789]|070|080|050\d|0[2-6]\d?)[\s\-·.]*\d{3,4}[\s\-·.]*\d{4}|1[568]\d{2}[\s\-·.]*\d{4})(?![\d])/g;

// 엄격한 만료 시각 화이트리스트(formatExpiry 출력 포맷과 정확히 일치 — 범용 한글·금지어·PII 원천 차단)
const STRICT_EXPIRY_LABEL_RE =
  /^(?:(?:20\d{2}년\s+)?(?:(?:오늘|내일)\s+)?(?:\d{1,2}월\s*\d{1,2}일\s*)?(?:오전|오후)\s*\d{1,2}시(?:\s*\d{1,2}분)?|(?:20\d{2}년\s+)?\d{1,2}월\s*\d{1,2}일)$/;

export const INVITE_ERROR_KINDS = [
  'invalid_length',
  'invalid_code',
  'expired_code',
  'already_linked',
  'network_offline',
  'rate_limited',
] as const;

export type InviteErrorKind = (typeof INVITE_ERROR_KINDS)[number];

export type InviteRecoveryActionType =
  | 'retry_input'
  | 'request_new_code'
  | 'open_living_frame'
  | 'retry_connection'
  | 'return_preview';

export interface InviteRecoveryAction {
  readonly type: InviteRecoveryActionType;
  readonly label: string;
}

export interface InviteErrorGuide {
  readonly kind: InviteErrorKind;
  readonly title: string;
  readonly body: string;
  readonly primaryAction: InviteRecoveryAction;
  readonly secondaryAction: InviteRecoveryAction;
}

export type ParseSeniorInviteResult =
  | {readonly ok: true; readonly code: string; readonly formatted: string}
  | {readonly ok: false; readonly code: null; readonly error: InviteErrorKind};

function toHalfWidthAscii(raw: string): string {
  return raw
    .replace(/[\uFF10-\uFF19]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[\u2010-\u2015\u2212\uFF0D\u30FC]/g, '-')
    .replace(/[\u00B7\u2022\u2027\u30FB]/g, '·')
    .replace(/[\u00A0\u2000-\u200B\u3000]/g, ' ');
}

function isCleanSixDigitToken(token: string): boolean {
  if (/^\d{6}$/.test(token)) {
    return true;
  }
  if (/^\d{3}[\s\-·]+\d{3}$/.test(token)) {
    return true;
  }
  if (/^(?:\d[\s\-·]+){5}\d$/.test(token)) {
    return true;
  }
  return false;
}

function extractCodeFromInviteHash(rawHash: string): string | null {
  const hash = rawHash.trim();
  if (!hash) {
    return null;
  }
  if (/^[\d\s\-·]+$/.test(hash)) {
    const digits = hash.replace(/[\s\-·]/g, '');
    return digits.length === INVITE_CODE_LENGTH && isCleanSixDigitToken(hash) ? digits : null;
  }
  if (hash.includes('=')) {
    for (const part of hash.split('&')) {
      const eq = part.indexOf('=');
      if (eq <= 0) {
        continue;
      }
      if (part.slice(0, eq) === 'c') {
        const val = part.slice(eq + 1);
        if (/^[\d\s\-·]+$/.test(val)) {
          const digits = val.replace(/[\s\-·]/g, '');
          return digits.length === INVITE_CODE_LENGTH && isCleanSixDigitToken(val) ? digits : null;
        }
        return null;
      }
    }
  }
  return null;
}

/**
 * 시니어 6자리 초대 번호 정규화(Fail-Closed).
 * - 허용 호스트(ALLOWED_INVITE_HOSTS)의 HTTPS 초대 URL, 공백·하이픈·가운뎃점·전각 숫자·카톡 안내 문구에서 6자리 숫자만 추출한다.
 * - 스푸핑/비허용 도메인 URL, 비-HTTPS URL, 전화번호(010/+82/070/050x/080/지역번호), 공백 결합 주민번호·계좌번호,
 *   다중 서로 다른 6자리 모호 입력, XSS·널바이트 입력은 모두 null 반환(Fail-Closed).
 */
export function normalizeSeniorInviteCode(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  if (raw.length === 0 || raw.length > MAX_INPUT_LENGTH) {
    return null;
  }
  if (raw.includes('\0') || DANGEROUS_INPUT_RE.test(raw)) {
    return null;
  }

  const normalized = toHalfWidthAscii(raw).trim();
  if (!normalized) {
    return null;
  }

  // 1) 본문 내 모든 URL 토큰(스킴 포함·프로토콜 상대·스킴 생략)을 먼저 검사: 비허용 호스트 또는 비-HTTPS가 단 1개라도 있으면 즉시 null(Fail-Closed)
  if (PROTOCOL_RELATIVE_URL_RE.test(normalized)) {
    return null;
  }

  const urlTokens = normalized.match(ANY_URL_RE) ?? [];
  const urlCodes: string[] = [];

  for (const urlToken of urlTokens) {
    const cleanedUrl = urlToken.replace(/[),.;]+$/, '');
    const m = HTTPS_URL_PARTS_RE.exec(cleanedUrl);
    if (!m) {
      return null;
    }
    const host = m[1].toLowerCase();
    if (!ALLOWED_INVITE_HOSTS.has(host)) {
      return null;
    }
    const pathPart = m[2] ?? '';
    const hashPart = m[3] ?? '';
    if (/^\/c\/?(?:\?.*)?$/i.test(pathPart) && hashPart) {
      const extracted = extractCodeFromInviteHash(hashPart);
      if (extracted) {
        urlCodes.push(extracted);
      }
    }
  }

  const bodyWithoutSchemeUrls = normalized.replace(ANY_URL_RE, ' ');
  let schemelessCount = 0;
  SCHEMELESS_URL_RE.lastIndex = 0;
  let schemelessMatch: RegExpExecArray | null;
  while ((schemelessMatch = SCHEMELESS_URL_RE.exec(bodyWithoutSchemeUrls)) !== null) {
    schemelessCount += 1;
    const cleanedUrl = schemelessMatch[1].replace(/[),.;]+$/, '');
    const m = SCHEMELESS_URL_PARTS_RE.exec(cleanedUrl);
    if (!m) {
      return null;
    }
    const host = m[1].toLowerCase();
    if (!ALLOWED_INVITE_HOSTS.has(host)) {
      return null;
    }
    const pathPart = m[2] ?? '';
    const hashPart = m[3] ?? '';
    if (/^\/c\/?(?:\?.*)?$/i.test(pathPart) && hashPart) {
      const extracted = extractCodeFromInviteHash(hashPart);
      if (extracted) {
        urlCodes.push(extracted);
      }
    }
  }

  // 2) URL이 없는 순수 숫자+구분자 입력은 정확히 6자리일 때만 허용
  if (urlTokens.length === 0 && schemelessCount === 0 && /^[\d\s\-·]+$/.test(normalized)) {
    const digits = normalized.replace(/[\s\-·]/g, '');
    return digits.length === INVITE_CODE_LENGTH && isCleanSixDigitToken(normalized) ? digits : null;
  }

  // 3) 허용 URL 토큰을 제거한 본문에서 전화번호 마스킹 후 다자리(주민번호·계좌 등) 결합 토큰 차단
  const bodyWithoutUrls =
    schemelessCount > 0
      ? bodyWithoutSchemeUrls.replace(
          SCHEMELESS_URL_RE,
          (full, urlPart: string) => `${full.slice(0, full.length - urlPart.length)} `,
        )
      : bodyWithoutSchemeUrls;
  const withoutPhones = bodyWithoutUrls.replace(PHONE_NUMBER_RE, ' ');
  const tokens = withoutPhones.match(/\d+(?:[\s\-·.]+\d+)*/g) ?? [];
  const bodyCodes: string[] = [];

  for (const token of tokens) {
    if (token.includes('.')) {
      continue;
    }
    const digits = token.replace(/[\s\-·]/g, '');
    if (digits.length === INVITE_CODE_LENGTH && isCleanSixDigitToken(token)) {
      bodyCodes.push(digits);
    }
  }

  const allCandidates = [...urlCodes, ...bodyCodes];
  const unique = new Set(allCandidates);
  if (unique.size !== 1) {
    return null;
  }
  return allCandidates[0];
}

/**
 * 시니어 오독 방지를 위한 3+3 시각적 그룹핑 포맷("123 · 456").
 */
export function formatSeniorInviteCode(raw: string): string {
  const digits = toHalfWidthAscii(raw).replace(/\D/g, '').slice(0, INVITE_CODE_LENGTH);
  if (digits.length <= 3) {
    return digits;
  }
  return `${digits.slice(0, 3)} · ${digits.slice(3)}`;
}

/**
 * 카톡·문자 공유용 하이픈 3+3 포맷("123-456").
 */
export function formatHyphenInviteCode(raw: string): string {
  const digits = normalizeSeniorInviteCode(raw);
  if (!digits) {
    return '';
  }
  return `${digits.slice(0, 3)}-${digits.slice(3)}`;
}

/**
 * 붙여넣기·입력값 파싱 및 6대 에러 분류.
 */
export function parseSeniorInviteInput(raw: unknown): ParseSeniorInviteResult {
  const code = normalizeSeniorInviteCode(raw);
  if (code) {
    return {
      ok: true,
      code,
      formatted: formatSeniorInviteCode(code),
    };
  }
  if (typeof raw === 'string' && !raw.includes('\0') && !DANGEROUS_INPUT_RE.test(raw)) {
    const normalized = toHalfWidthAscii(raw).trim();
    if (/^[\d\s\-·]+$/.test(normalized)) {
      const digits = normalized.replace(/[\s\-·]/g, '');
      if (digits.length > 0 && digits.length < INVITE_CODE_LENGTH) {
        return {ok: false, code: null, error: 'invalid_length'};
      }
    }
  }
  return {ok: false, code: null, error: 'invalid_code'};
}

const INVITE_ERROR_GUIDES: Readonly<Record<InviteErrorKind, InviteErrorGuide>> = Object.freeze({
  invalid_length: {
    kind: 'invalid_length',
    title: '숫자 6자리를 모두 채워 주세요',
    body: '가족에게 받은 6자리 숫자를 천천히 눌러 주시면 바로 확인해요',
    primaryAction: {type: 'retry_input', label: '번호 다시 입력하기'},
    secondaryAction: {type: 'return_preview', label: '먼저 펼쳐보기로 돌아가기'},
  },
  invalid_code: {
    kind: 'invalid_code',
    title: '이 번호는 잠시 맞지 않아요',
    body: '숫자 한 자리를 천천히 다시 보시거나 자녀에게 새 번호를 부탁해 보세요',
    primaryAction: {type: 'retry_input', label: '번호 다시 입력하기'},
    secondaryAction: {type: 'request_new_code', label: '자녀에게 새 번호 부탁하기'},
  },
  expired_code: {
    kind: 'expired_code',
    title: '번호를 쓸 수 있는 시간이 지났어요',
    body: '자녀에게 새 6자리 번호를 부탁하시면 바로 이어서 연결해요',
    primaryAction: {type: 'request_new_code', label: '자녀에게 새 번호 부탁하기'},
    secondaryAction: {type: 'return_preview', label: '먼저 펼쳐보기로 돌아가기'},
  },
  already_linked: {
    kind: 'already_linked',
    title: '이미 가족과 연결돼 있어요',
    body: '지금 바로 거실 액자에서 가족 사진과 목소리를 열어 보세요',
    primaryAction: {type: 'open_living_frame', label: '가족 액자 열기'},
    secondaryAction: {type: 'return_preview', label: '먼저 펼쳐보기로 돌아가기'},
  },
  network_offline: {
    kind: 'network_offline',
    title: '인터넷이 잠깐 쉬고 있어요',
    body: '와이파이나 데이터가 켜지면 같은 번호로 바로 다시 연결해요',
    primaryAction: {type: 'retry_connection', label: '번호 다시 입력하기'},
    secondaryAction: {type: 'return_preview', label: '먼저 펼쳐보기로 돌아가기'},
  },
  rate_limited: {
    kind: 'rate_limited',
    title: '잠깐 숨을 고른 뒤 이어 해요',
    body: '조금만 기다리셨다가 천천히 번호를 다시 눌러 주시면 돼요',
    primaryAction: {type: 'retry_input', label: '번호 다시 입력하기'},
    secondaryAction: {type: 'return_preview', label: '먼저 펼쳐보기로 돌아가기'},
  },
});

/**
 * 6대 에러 상태 친절 복구 안내 반환(미지 키·프로토타입 키 입력 시 invalid_code 안전 폴백).
 */
export function formatInviteErrorGuide(kind: InviteErrorKind): InviteErrorGuide {
  if (typeof kind === 'string' && Object.prototype.hasOwnProperty.call(INVITE_ERROR_GUIDES, kind)) {
    return INVITE_ERROR_GUIDES[kind];
  }
  return INVITE_ERROR_GUIDES.invalid_code;
}

/**
 * 연결 상태 머신 실패 사유를 6대 에러 안내 키로 매핑한다.
 */
export function mapConnectFailToInviteError(reason: string): InviteErrorKind {
  switch (reason) {
    case 'expired':
    case 'used':
      return 'expired_code';
    case 'already_linked':
      return 'already_linked';
    case 'offline':
      return 'network_offline';
    case 'locked':
    case 'rate_limited':
    case 'busy':
      return 'rate_limited';
    case 'invalid_length':
      return 'invalid_length';
    default:
      return 'invalid_code';
  }
}

function sanitizeInviteHost(rawHost?: string | null): string {
  if (!rawHost) {
    return DEFAULT_INVITE_HOST;
  }
  const cleaned = rawHost.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
  return ALLOWED_INVITE_HOSTS.has(cleaned) ? cleaned : DEFAULT_INVITE_HOST;
}

function sanitizeParentTitle(rawTitle?: string | null): string {
  if (!rawTitle) {
    return '부모님';
  }
  const trimmed = rawTitle.trim();
  return ALLOWED_PARENT_TITLES.has(trimmed) ? trimmed : '부모님';
}

function sanitizeExpiryLabel(rawExpiry?: string | null): string | null {
  if (typeof rawExpiry !== 'string') {
    return null;
  }
  if (rawExpiry.includes('\0') || DANGEROUS_INPUT_RE.test(rawExpiry)) {
    return null;
  }
  const trimmed = rawExpiry.trim();
  if (!trimmed || !STRICT_EXPIRY_LABEL_RE.test(trimmed)) {
    return null;
  }
  return `${trimmed}까지 쓸 수 있어요.`;
}

export interface ChildInviteShareParams {
  readonly code: string;
  readonly parentTitle?: string | null;
  readonly linkHost?: string | null;
  readonly expiryLabel?: string | null;
  readonly greetingKey?: InviteGreetingKey | null;
}

/**
 * 자녀 첫 60초 카톡·문자 1탭 초대 공유 문구 포매터.
 * - 허용 호스트 화이트리스트(ALLOWED_INVITE_HOSTS) 강제, 스푸핑 URL 입력 시 즉시 빈 문자열 반환.
 * - 6자리 123-456 번호 + 1탭 링크 + 선택 인사말(greetingKey) + 부모님 안내 1줄.
 * - 금지어, 감탄부호, 개인정보(PII) 0건(닫힌 호칭·엄격 만료 시각 화이트리스트 외 전면 차단).
 */
export function buildChildInviteShareMessage(params: ChildInviteShareParams): string {
  if (typeof params.code !== 'string' || HAS_URL_RE.test(params.code)) {
    return '';
  }
  const digits = normalizeSeniorInviteCode(params.code);
  if (!digits) {
    return '';
  }
  const hyphenCode = `${digits.slice(0, 3)}-${digits.slice(3)}`;
  const host = sanitizeInviteHost(params.linkHost);
  const title = sanitizeParentTitle(params.parentTitle);
  const validGreeting =
    params.greetingKey && isInviteGreetingKey(params.greetingKey) ? params.greetingKey : null;
  const titleKey = titleKeyFromLabel(title);
  const hash = validGreeting
    ? buildInviteHash(digits, {titleKey, greetingKey: validGreeting}) ?? `#${digits}`
    : `#${digits}`;
  const link = `https://${host}/c${hash}`;

  const lines: string[] = [];
  if (validGreeting) {
    lines.push(`“${formatInviteGreeting(validGreeting, titleKey)}”`);
  }
  lines.push(
    `${title}, 우리 집 사진과 목소리를 함께 보는 가화만사성 초대 번호예요.`,
    `연결 번호: ${hyphenCode}`,
    `바로 열기: ${link}`,
    '위 링크를 누르시거나 앱에서 어르신으로 시작을 눌러 6자리 번호를 써 주세요.',
  );

  const safeExpiry = sanitizeExpiryLabel(params.expiryLabel);
  if (safeExpiry) {
    lines.push(safeExpiry);
  }
  lines.push('이 앱은 돈이나 통장 번호를 묻지 않아요.');
  return lines.join('\n');
}
