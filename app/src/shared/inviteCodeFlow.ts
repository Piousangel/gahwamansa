/**
 * 가화만사성 첫 60초 가족 초대·연결 순수 헬퍼 모듈.
 * - React/RN 및 자녀·결제 모듈 의존성 0건(순수 TypeScript).
 * - 시니어 입력 정규화, 3+3 시각 그룹핑, 6대 에러 친절 복구 안내, 자녀 공유 문구 포매팅을 제공한다.
 */

export const INVITE_CODE_LENGTH = 6;
export const DEFAULT_INVITE_HOST = 'gahwamansa.com';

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

// XSS·스크립트·HTML·제어문자 Fail-Closed 차단 패턴
const DANGEROUS_INPUT_RE =
  /[<>]|javascript\s*:|vbscript\s*:|data\s*:|\bon[a-z]+\s*=|\u0000/i;

// 허용되는 HTTPS 초대 URL 호스트
const VALID_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

// 한국 전화번호(휴대폰 010/011/016~019, 지역번호 02/031 등, 대표번호 1588 등) 오추출 방지
const PHONE_NUMBER_RE =
  /(?:^|[^\d])(?:01[016789][\s\-·.]?\d{3,4}[\s\-·.]?\d{4}|0[2-6]\d?[\s\-·.]?\d{3,4}[\s\-·.]?\d{4}|1[568]\d{2}[\s\-·.]?\d{4})(?![\d])/g;

// 초대 링크에서 6자리 숫자 추출(HTTPS 전용)
const INVITE_URL_CODE_RE =
  /https:\/\/[a-z0-9.-]+\/c\/?(?:\?[^\s#]*)?#(?:c=)?(\d{3}[\s\-·]?\d{3})(?![0-9])/i;

// 안전하지 않은 HTTP 초대 링크가 단독으로 들어온 경우 오추출 차단
const INSECURE_HTTP_INVITE_RE = /http:\/\/[a-z0-9.-]+\/c\/?/i;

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

/**
 * 시니어 6자리 초대 번호 정규화(Fail-Closed).
 * - 공백, 하이픈, 가운뎃점, 전각 숫자, 카톡 안내 문구, HTTPS 초대 URL에서 6자리 숫자만 안전하게 추출한다.
 * - 010 전화번호(10~11자리), 7자리 이상 숫자, 6자리 미만, 비정상·스크립트 입력은 모두 null 반환.
 */
export function normalizeSeniorInviteCode(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  if (raw.length === 0 || raw.length > MAX_INPUT_LENGTH) {
    return null;
  }
  if (DANGEROUS_INPUT_RE.test(raw)) {
    return null;
  }

  const normalized = toHalfWidthAscii(raw).trim();
  if (!normalized) {
    return null;
  }
  if (INSECURE_HTTP_INVITE_RE.test(normalized)) {
    return null;
  }

  // 1) HTTPS 초대 링크 조각(#123456 또는 #c=123456&...) 우선 추출
  const urlMatch = INVITE_URL_CODE_RE.exec(normalized);
  if (urlMatch) {
    const digits = urlMatch[1].replace(/[\s\-·]/g, '');
    return /^\d{6}$/.test(digits) ? digits : null;
  }

  // 2) 숫자와 구분자만으로 이뤄진 입력은 정확히 6자리일 때만 허용(전화번호·7자리 이상 차단)
  if (/^[\d\s\-·]+$/.test(normalized)) {
    const digits = normalized.replace(/[\s\-·]/g, '');
    return digits.length === INVITE_CODE_LENGTH ? digits : null;
  }

  // 3) 카톡·문자 붙여넣기 본문: 전화번호를 먼저 마스킹해 10~11자리 오추출을 원천 차단
  const withoutPhones = normalized.replace(PHONE_NUMBER_RE, ' ');
  const tokens = withoutPhones.match(/\d+(?:[\s\-·.]\d+)*/g) ?? [];
  const candidates: string[] = [];

  for (const token of tokens) {
    if (token.includes('.')) {
      continue;
    }
    const digits = token.replace(/[\s\-·]/g, '');
    if (digits.length === INVITE_CODE_LENGTH && isCleanSixDigitToken(token)) {
      candidates.push(digits);
    }
  }

  if (candidates.length === 0) {
    return null;
  }
  return candidates[0];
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
  if (typeof raw === 'string' && !DANGEROUS_INPUT_RE.test(raw)) {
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
 * 6대 에러 상태 친절 복구 안내 반환(기술어·영문·죄책감·금지어·감탄부호 0건).
 */
export function formatInviteErrorGuide(kind: InviteErrorKind): InviteErrorGuide {
  return INVITE_ERROR_GUIDES[kind];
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
  const cleaned = rawHost.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return VALID_HOST_RE.test(cleaned) ? cleaned : DEFAULT_INVITE_HOST;
}

function sanitizeParentTitle(rawTitle?: string | null): string {
  if (!rawTitle) {
    return '부모님';
  }
  const trimmed = rawTitle.trim();
  return ALLOWED_PARENT_TITLES.has(trimmed) ? trimmed : '부모님';
}

export interface ChildInviteShareParams {
  readonly code: string;
  readonly parentTitle?: string | null;
  readonly linkHost?: string | null;
  readonly expiryLabel?: string | null;
}

/**
 * 자녀 첫 60초 카톡·문자 1탭 초대 공유 문구 포매터.
 * - 6자리 123-456 번호 + https://gahwamansa.com/c#123456 1탭 링크 + 부모님 안내 1줄.
 * - 금지어, 감탄부호, 개인정보(PII) 0건(닫힌 호칭 목록 외에는 '부모님'으로 안전 폴백).
 */
export function buildChildInviteShareMessage(params: ChildInviteShareParams): string {
  const digits = normalizeSeniorInviteCode(params.code);
  if (!digits) {
    return '';
  }
  const hyphenCode = `${digits.slice(0, 3)}-${digits.slice(3)}`;
  const host = sanitizeInviteHost(params.linkHost);
  const title = sanitizeParentTitle(params.parentTitle);
  const link = `https://${host}/c#${digits}`;

  const lines = [
    `${title}, 우리 집 사진과 목소리를 함께 보는 가화만사성 초대 번호예요.`,
    `연결 번호: ${hyphenCode}`,
    `바로 열기: ${link}`,
    '위 링크를 누르시거나 앱에서 어르신으로 시작을 눌러 6자리 번호를 써 주세요.',
  ];

  const safeExpiry =
    typeof params.expiryLabel === 'string' &&
    params.expiryLabel.trim().length > 0 &&
    !DANGEROUS_INPUT_RE.test(params.expiryLabel) &&
    !/[!@<>]/.test(params.expiryLabel) &&
    /^[\d가-힣\s년월일시분오전후]+$/.test(params.expiryLabel.trim())
      ? `${params.expiryLabel.trim()}까지 쓸 수 있어요.`
      : null;

  if (safeExpiry) {
    lines.push(safeExpiry);
  }
  lines.push('이 앱은 돈이나 통장 번호를 묻지 않아요.');
  return lines.join('\n');
}
