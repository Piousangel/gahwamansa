/**
 * 가화만사성 v4.3 — 10대 예외상황(G-E01~G-E10) 순수 도메인 가드 모듈.
 * - React/RN 및 상업 모듈 의존성 0건(ParentStack/ChildStack 공용 안전).
 * - 금지어 및 감탄부호 0건 준수.
 */
import {parseSeniorInviteInput, type InviteErrorKind} from './inviteCodeFlow';

export const MIN_VOICE_RECORDING_SEC = 2;
export const MIN_PRINT_BOOKLET_PHOTOS = 6;
export const STANDBY_SLIDE_INTERVALS_SEC = [30, 60, 300] as const;
export type StandBySlideIntervalSec = (typeof STANDBY_SLIDE_INTERVALS_SEC)[number];

export interface RecordingQualityInput {
  readonly durationSec: number;
  readonly isSilent?: boolean;
  readonly peakLevel?: number;
  readonly minDurationSec?: number;
}

export type RecordingQualityResult =
  | {readonly ok: true; readonly reason: null; readonly message: null}
  | {
      readonly ok: false;
      readonly reason: 'too_short' | 'silent';
      readonly message: string;
    };

/**
 * G-E04: 0~1초 실수 녹음 및 완전 무음 녹음 전송 전 차단 가드.
 */
export function validateRecordingQuality(input: RecordingQualityInput): RecordingQualityResult {
  const minSec = input.minDurationSec ?? MIN_VOICE_RECORDING_SEC;
  const safeDuration = Number.isFinite(input.durationSec) ? input.durationSec : 0;
  if (safeDuration < minSec) {
    return {
      ok: false,
      reason: 'too_short',
      message: '조금 더 길게 말씀해 주실래요?',
    };
  }
  const silentByPeak =
    typeof input.peakLevel === 'number' && Number.isFinite(input.peakLevel) && input.peakLevel <= 0.01;
  if (input.isSilent || silentByPeak) {
    return {
      ok: false,
      reason: 'silent',
      message: '조금 더 길게 말씀해 주실래요?',
    };
  }
  return {ok: true, reason: null, message: null};
}

export interface InviteJoinValidationInput {
  readonly rawInput: string;
  readonly expectedCode?: string;
  readonly alreadyJoinedCodes?: readonly string[];
  readonly expiresAtMs?: number;
  readonly nowMs?: number;
}

export type InviteJoinActionType =
  | 'retry_input'
  | 'reissue_code'
  | 'open_living_frame'
  | 'return_preview';

export interface InviteJoinAction {
  readonly type: InviteJoinActionType;
  readonly label: string;
}

export type InviteJoinValidationResult =
  | {readonly ok: true; readonly code: string; readonly formatted: string}
  | {
      readonly ok: false;
      readonly errorKind: InviteErrorKind;
      readonly title: string;
      readonly body: string;
      readonly primaryAction: InviteJoinAction;
      readonly secondaryAction: InviteJoinAction;
    };

/**
 * G-E08: 초대 코드 만료 / 오입력 / 이미 합류한 가족 중복 입력 검증기.
 */
export function validateInviteCodeForJoin(
  input: InviteJoinValidationInput,
): InviteJoinValidationResult {
  const parsed = parseSeniorInviteInput(input.rawInput);
  if (!parsed.ok) {
    if (parsed.error === 'invalid_length') {
      return {
        ok: false,
        errorKind: 'invalid_length',
        title: '숫자 6자리를 모두 눌러 주세요',
        body: '자녀가 보내 준 6자리 숫자를 천천히 다시 입력해 보세요',
        primaryAction: {type: 'retry_input', label: '번호 다시 입력하기'},
        secondaryAction: {type: 'reissue_code', label: '새 초대 번호 받기'},
      };
    }
    return {
      ok: false,
      errorKind: 'invalid_code',
      title: '초대 번호가 맞지 않아요',
      body: '숫자를 한 자리씩 천천히 확인하시거나 새 번호를 다시 받아 보세요',
      primaryAction: {type: 'retry_input', label: '번호 다시 입력하기'},
      secondaryAction: {type: 'reissue_code', label: '새 초대 번호 받기'},
    };
  }

  const joinedSet = new Set(
    (input.alreadyJoinedCodes ?? []).map(c => c.replace(/\D/g, '')),
  );
  if (joinedSet.has(parsed.code)) {
    return {
      ok: false,
      errorKind: 'already_linked',
      title: '이미 합류한 우리 가족 방이에요',
      body: '새로 연결하지 않아도 바로 거실 액자에서 가족 사진을 볼 수 있어요',
      primaryAction: {type: 'open_living_frame', label: '우리 가족 액자로 돌아가기'},
      secondaryAction: {type: 'retry_input', label: '다른 번호 입력하기'},
    };
  }

  const nowMs = input.nowMs ?? Date.now();
  if (
    typeof input.expiresAtMs === 'number' &&
    Number.isFinite(input.expiresAtMs) &&
    nowMs > input.expiresAtMs
  ) {
    return {
      ok: false,
      errorKind: 'expired_code',
      title: '초대 번호 사용 시간이 지났어요',
      body: '아래 버튼을 눌러 새 6자리 번호를 바로 받아 연결해 보세요',
      primaryAction: {type: 'reissue_code', label: '새 초대 번호 다시 받기'},
      secondaryAction: {type: 'return_preview', label: '액자로 돌아가기'},
    };
  }

  if (input.expectedCode) {
    const cleanExpected = input.expectedCode.replace(/\D/g, '');
    if (cleanExpected.length === 6 && parsed.code !== cleanExpected) {
      return {
        ok: false,
        errorKind: 'invalid_code',
        title: '이 번호로는 가족 방을 찾지 못했어요',
        body: '번호가 바뀌었거나 오타가 있을 수 있어요. 다시 입력하거나 새 번호를 받아 보세요',
        primaryAction: {type: 'retry_input', label: '번호 다시 입력하기'},
        secondaryAction: {type: 'reissue_code', label: '새 초대 번호 받기'},
      };
    }
  }

  return {
    ok: true,
    code: parsed.code,
    formatted: parsed.formatted,
  };
}

/**
 * 야간 자동 밝기 낮춤 시간대(22:00~07:00) 판정기.
 */
export function isStandByNightDimHour(hour24: number): boolean {
  if (!Number.isFinite(hour24)) {
    return false;
  }
  const normalized = ((Math.floor(hour24) % 24) + 24) % 24;
  return normalized >= 22 || normalized < 7;
}

export interface PrintOrderReadinessInput {
  readonly photoCount: number;
  readonly minPhotos?: number;
  readonly recipientName?: string;
  readonly shippingAddress?: string;
}

export interface PrintOrderReadinessResult {
  readonly ok: boolean;
  readonly reason: 'insufficient_photos' | 'missing_address' | 'ready';
  readonly missingPhotos: number;
  readonly message: string;
}

/**
 * G-E10: 인쇄 신청 전 최소 장수 및 배송지 인라인 검증기.
 */
export function validatePrintOrderReadiness(
  input: PrintOrderReadinessInput,
): PrintOrderReadinessResult {
  const minPhotos = Math.max(1, input.minPhotos ?? MIN_PRINT_BOOKLET_PHOTOS);
  const safeCount = Math.max(0, Math.floor(input.photoCount));
  if (safeCount < minPhotos) {
    const missing = minPhotos - safeCount;
    return {
      ok: false,
      reason: 'insufficient_photos',
      missingPhotos: missing,
      message: `사진 ${missing}장이 더 필요해요 (최소 ${minPhotos}장부터 16쪽 책자 제작 가능)`,
    };
  }
  const address = (input.shippingAddress ?? '').trim();
  if (address.length < 5) {
    return {
      ok: false,
      reason: 'missing_address',
      missingPhotos: 0,
      message: '책자를 받으실 배송지 주소를 입력해 주세요',
    };
  }
  return {
    ok: true,
    reason: 'ready',
    missingPhotos: 0,
    message: '사전예약 신청 준비가 완료되었어요',
  };
}
