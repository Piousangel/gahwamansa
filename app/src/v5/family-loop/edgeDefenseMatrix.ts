/**
 * 가화만사성 v5.0 G-E01 ~ G-E10 10대 예외 완전 방어 매트릭스 (edgeDefenseMatrix).
 * - 공유 버스 계약(GahwaEdgeErrorCode: G-E01..G-E10) 10종을 빠짐없이 커버한다.
 * - 모든 사용자 안내 문구(titleKo, bodyKo, primaryActionLabelKo, secondaryActionLabelKo)는
 *   쉬운 한국어만 사용하며 영어 에러코드·영어 기술용어·상업 문구 노출 0건을 보장한다.
 */

export type GahwaEdgeErrorCode =
  | 'G-E01'
  | 'G-E02'
  | 'G-E03'
  | 'G-E04'
  | 'G-E05'
  | 'G-E06'
  | 'G-E07'
  | 'G-E08'
  | 'G-E09'
  | 'G-E10';

export const ALL_GAHWA_EDGE_ERROR_CODES: readonly GahwaEdgeErrorCode[] = [
  'G-E01',
  'G-E02',
  'G-E03',
  'G-E04',
  'G-E05',
  'G-E06',
  'G-E07',
  'G-E08',
  'G-E09',
  'G-E10',
] as const;

export type EdgeDefenseActionCode =
  | 'SAVE_OFFLINE_AND_CONTINUE'
  | 'RETRY_WHEN_ONLINE'
  | 'OPEN_APP_SETTINGS'
  | 'USE_LATER'
  | 'PREVIEW_AND_SEND_RECORDING'
  | 'RECORD_AGAIN'
  | 'REENTER_INVITE_CODE'
  | 'REQUEST_NEW_INVITE_CODE'
  | 'RESTORE_INTERRUPTED_AUDIO'
  | 'START_FRESH_RECORDING'
  | 'OPEN_STORAGE_GUIDE'
  | 'SHORT_VOICE_SAFE_MODE'
  | 'RETRY_OFFLINE_QUEUE'
  | 'KEEP_IN_SAFE_BOX'
  | 'WAIT_CURRENT_SEND'
  | 'SILENT_REFRESH_SESSION'
  | 'REVERIFY_FAMILY_LINK'
  | 'ENABLE_LITE_SAFE_MODE';

export interface EdgeDefenseGuide {
  readonly code: GahwaEdgeErrorCode;
  readonly category:
    | 'offline_network'
    | 'mic_permission_denied'
    | 'recording_limit_reached'
    | 'invite_code_invalid_or_expired'
    | 'audio_session_interrupted'
    | 'low_storage_precheck'
    | 'offline_queue_recovery'
    | 'duplicate_tap_guard'
    | 'silent_session_refresh'
    | 'low_end_device_fallback';
  readonly severity: 'gentle' | 'action_needed';
  readonly titleKo: string;
  readonly bodyKo: string;
  readonly primaryActionCode: EdgeDefenseActionCode;
  readonly primaryActionLabelKo: string;
  readonly secondaryActionCode?: EdgeDefenseActionCode;
  readonly secondaryActionLabelKo?: string;
  readonly preservesUserData: true;
  readonly blocksParentFlow: false;
}

export const GAHWA_EDGE_DEFENSE_MATRIX: Readonly<Record<GahwaEdgeErrorCode, EdgeDefenseGuide>> = {
  'G-E01': {
    code: 'G-E01',
    category: 'offline_network',
    severity: 'gentle',
    titleKo: '인터넷 연결이 잠시 쉬고 있어요',
    bodyKo:
      '지금 남기신 이야기는 이 기기에 안전하게 담아 두었어요. 연결이 돌아오면 알아서 가족에게 전해드릴게요.',
    primaryActionCode: 'SAVE_OFFLINE_AND_CONTINUE',
    primaryActionLabelKo: '괜찮아요, 계속할게요',
    secondaryActionCode: 'RETRY_WHEN_ONLINE',
    secondaryActionLabelKo: '연결 다시 살펴보기',
    preservesUserData: true,
    blocksParentFlow: false,
  },
  'G-E02': {
    code: 'G-E02',
    category: 'mic_permission_denied',
    severity: 'action_needed',
    titleKo: '목소리를 담으려면 마이크 허용이 필요해요',
    bodyKo:
      '아래 버튼을 눌러 설정 화면에서 마이크를 켜 주시면 바로 따뜻한 목소리를 남길 수 있어요.',
    primaryActionCode: 'OPEN_APP_SETTINGS',
    primaryActionLabelKo: '설정으로 이동하기',
    secondaryActionCode: 'USE_LATER',
    secondaryActionLabelKo: '다음에 할게요',
    preservesUserData: true,
    blocksParentFlow: false,
  },
  'G-E03': {
    code: 'G-E03',
    category: 'recording_limit_reached',
    severity: 'gentle',
    titleKo: '60초 동안 정성껏 담아 두었어요',
    bodyKo:
      '가족이 듣기 좋은 길이로 자동 마무리했어요. 먼저 들어보시고 그대로 보내실 수 있어요.',
    primaryActionCode: 'PREVIEW_AND_SEND_RECORDING',
    primaryActionLabelKo: '방금 목소리 들어보기',
    secondaryActionCode: 'RECORD_AGAIN',
    secondaryActionLabelKo: '새로 다시 남기기',
    preservesUserData: true,
    blocksParentFlow: false,
  },
  'G-E04': {
    code: 'G-E04',
    category: 'invite_code_invalid_or_expired',
    severity: 'action_needed',
    titleKo: '가족 연결 번호를 한 번만 다시 확인해 주세요',
    bodyKo:
      '숫자 여섯 자리가 다르거나 시간이 지나 새 번호가 필요해요. 자녀에게 새 번호를 여쭤보시면 금방 이어져요.',
    primaryActionCode: 'REENTER_INVITE_CODE',
    primaryActionLabelKo: '번호 다시 입력하기',
    secondaryActionCode: 'REQUEST_NEW_INVITE_CODE',
    secondaryActionLabelKo: '가족에게 새 번호 부탁하기',
    preservesUserData: true,
    blocksParentFlow: false,
  },
  'G-E05': {
    code: 'G-E05',
    category: 'audio_session_interrupted',
    severity: 'gentle',
    titleKo: '전화가 와서 잠시 멈춰 두었어요',
    bodyKo:
      '방금까지 들려주신 목소리는 그대로 지켜 두었어요. 통화가 끝나면 이어서 들어보거나 다시 남길 수 있어요.',
    primaryActionCode: 'RESTORE_INTERRUPTED_AUDIO',
    primaryActionLabelKo: '남겨둔 목소리 이어보기',
    secondaryActionCode: 'START_FRESH_RECORDING',
    secondaryActionLabelKo: '처음부터 다시 말하기',
    preservesUserData: true,
    blocksParentFlow: false,
  },
  'G-E06': {
    code: 'G-E06',
    category: 'low_storage_precheck',
    severity: 'action_needed',
    titleKo: '휴대폰에 빈 자리가 조금 부족해요',
    bodyKo:
      '목소리가 끊기지 않도록 안 쓰는 사진이나 파일을 조금 정리한 뒤 다시 남겨 주시면 안전해요.',
    primaryActionCode: 'OPEN_STORAGE_GUIDE',
    primaryActionLabelKo: '공간 비우는 방법 보기',
    secondaryActionCode: 'SHORT_VOICE_SAFE_MODE',
    secondaryActionLabelKo: '짧게만 남겨보기',
    preservesUserData: true,
    blocksParentFlow: false,
  },
  'G-E07': {
    code: 'G-E07',
    category: 'offline_queue_recovery',
    severity: 'gentle',
    titleKo: '기다리던 목소리 엽서를 다시 전해드릴게요',
    bodyKo:
      '잠시 멈춰 있던 목소리는 하나도 빠짐없이 보관되어 있어요. 아래 버튼을 누르시면 가족에게 다시 전해드려요.',
    primaryActionCode: 'RETRY_OFFLINE_QUEUE',
    primaryActionLabelKo: '다시 보내기',
    secondaryActionCode: 'KEEP_IN_SAFE_BOX',
    secondaryActionLabelKo: '나중에 자동 전송 기다리기',
    preservesUserData: true,
    blocksParentFlow: false,
  },
  'G-E08': {
    code: 'G-E08',
    category: 'duplicate_tap_guard',
    severity: 'gentle',
    titleKo: '이미 가족에게 정성껏 보내고 있어요',
    bodyKo:
      '같은 목소리가 두 번 가지 않도록 한 번만 차분히 전하고 있어요. 잠시만 기다려 주세요.',
    primaryActionCode: 'WAIT_CURRENT_SEND',
    primaryActionLabelKo: '알겠어요',
    preservesUserData: true,
    blocksParentFlow: false,
  },
  'G-E09': {
    code: 'G-E09',
    category: 'silent_session_refresh',
    severity: 'gentle',
    titleKo: '가족 연결을 조용히 새로고침하고 있어요',
    bodyKo:
      '보던 화면은 그대로 두고 안전하게 다시 잇고 있어요. 잠시 후 바로 이어서 쓰실 수 있어요.',
    primaryActionCode: 'SILENT_REFRESH_SESSION',
    primaryActionLabelKo: '잠시 기다리기',
    secondaryActionCode: 'REVERIFY_FAMILY_LINK',
    secondaryActionLabelKo: '가족 연결 다시 확인하기',
    preservesUserData: true,
    blocksParentFlow: false,
  },
  'G-E10': {
    code: 'G-E10',
    category: 'low_end_device_fallback',
    severity: 'gentle',
    titleKo: '휴대폰이 편안하도록 가볍게 보여드려요',
    bodyKo:
      '화면 움직임을 잔잔하게 줄여 글자와 목소리가 더 또렷하고 부드럽게 열리도록 맞췄어요.',
    primaryActionCode: 'ENABLE_LITE_SAFE_MODE',
    primaryActionLabelKo: '편안한 화면으로 계속하기',
    preservesUserData: true,
    blocksParentFlow: false,
  },
} as const;

export function getEdgeDefenseGuide(code: GahwaEdgeErrorCode): EdgeDefenseGuide {
  return GAHWA_EDGE_DEFENSE_MATRIX[code];
}

const TECHNICAL_JARGON_PATTERNS: readonly RegExp[] = [
  /[A-Za-z]/,
  /\bG-E\d{2}\b/,
  /\b(?:400|401|403|404|408|429|500|502|503)\b/,
  /에러|오류\s*코드|예외|토큰|세션|서버|네트워크|스토리지|캐시|메모리|큐/,
];

export function hasTechnicalJargonInUserCopy(text: string): boolean {
  return TECHNICAL_JARGON_PATTERNS.some(pattern => pattern.test(text));
}

export interface RawEdgeCondition {
  readonly kind?:
    | 'offline'
    | 'mic_denied'
    | 'duration_exceeded'
    | 'invite_invalid'
    | 'invite_expired'
    | 'audio_interrupted'
    | 'low_storage'
    | 'queue_retry_needed'
    | 'duplicate_tap'
    | 'token_expired'
    | 'low_spec_device';
  readonly httpStatus?: number;
  readonly rawMessage?: string;
}

/**
 * 저수준 런타임/네트워크/OS 예외를 G-E01~G-E10 코드로 정규화해
 * 영어 에러 메시지가 어르신 화면에 노출되는 경로를 원천 차단한다.
 */
export function classifyRawErrorToEdgeCode(
  condition: RawEdgeCondition,
): GahwaEdgeErrorCode {
  switch (condition.kind) {
    case 'offline':
      return 'G-E01';
    case 'mic_denied':
      return 'G-E02';
    case 'duration_exceeded':
      return 'G-E03';
    case 'invite_invalid':
    case 'invite_expired':
      return 'G-E04';
    case 'audio_interrupted':
      return 'G-E05';
    case 'low_storage':
      return 'G-E06';
    case 'queue_retry_needed':
      return 'G-E07';
    case 'duplicate_tap':
      return 'G-E08';
    case 'token_expired':
      return 'G-E09';
    case 'low_spec_device':
      return 'G-E10';
    default:
      break;
  }

  if (condition.httpStatus === 401 || condition.httpStatus === 403) {
    return 'G-E09';
  }

  const msg = (condition.rawMessage ?? '').toLowerCase();
  if (/permission|microphone|record_audio|denied/.test(msg)) {
    return 'G-E02';
  }
  if (/60s|max.?duration|duration.?limit|too.?long/.test(msg)) {
    return 'G-E03';
  }
  if (/invite|code.?expired|invalid.?code/.test(msg)) {
    return 'G-E04';
  }
  if (/interrupt|phone.?call|audio.?session|focus.?loss/.test(msg)) {
    return 'G-E05';
  }
  if (/enospc|disk.?full|storage|no.?space/.test(msg)) {
    return 'G-E06';
  }
  if (/manual.?retry|queue.?exhausted|retry.?limit/.test(msg)) {
    return 'G-E07';
  }
  if (/duplicate|already.?sending|double.?tap/.test(msg)) {
    return 'G-E08';
  }
  if (/jwt|token.?expired|unauthorized|session.?expired/.test(msg)) {
    return 'G-E09';
  }
  if (/low.?memory|oom|low.?end|slow.?device/.test(msg)) {
    return 'G-E10';
  }
  return 'G-E01';
}

export const MIN_REQUIRED_VOICE_STORAGE_BYTES = 15 * 1024 * 1024; // 15MB 안전 여유 공간

export interface StorageHeadroomResult {
  readonly ok: boolean;
  readonly freeBytes: number;
  readonly requiredBytes: number;
  readonly edgeGuide: EdgeDefenseGuide | null;
}

/** G-E06 저장공간 부족 사전 감지 */
export function checkStorageHeadroom(
  freeBytes: number,
  requiredBytes: number = MIN_REQUIRED_VOICE_STORAGE_BYTES,
): StorageHeadroomResult {
  const safeFree = Number.isFinite(freeBytes) ? Math.max(0, freeBytes) : 0;
  const safeRequired = Number.isFinite(requiredBytes)
    ? Math.max(1, requiredBytes)
    : MIN_REQUIRED_VOICE_STORAGE_BYTES;
  if (safeFree < safeRequired) {
    return {
      ok: false,
      freeBytes: safeFree,
      requiredBytes: safeRequired,
      edgeGuide: GAHWA_EDGE_DEFENSE_MATRIX['G-E06'],
    };
  }
  return {
    ok: true,
    freeBytes: safeFree,
    requiredBytes: safeRequired,
    edgeGuide: null,
  };
}

export interface DuplicateTapGuard {
  tryAcquire(actionKey: string, nowMs?: number): {
    readonly allowed: boolean;
    readonly edgeGuide: EdgeDefenseGuide | null;
  };
  release(actionKey: string): void;
}

/** G-E08 중복 탭 전송 방지 가드 */
export function createDuplicateTapGuard(cooldownMs: number = 1_500): DuplicateTapGuard {
  const activeUntil = new Map<string, number>();

  return {
    tryAcquire(actionKey: string, nowMs: number = Date.now()) {
      const expiresAt = activeUntil.get(actionKey) ?? 0;
      if (expiresAt > nowMs) {
        return {
          allowed: false,
          edgeGuide: GAHWA_EDGE_DEFENSE_MATRIX['G-E08'],
        };
      }
      activeUntil.set(actionKey, nowMs + Math.max(100, cooldownMs));
      return {
        allowed: true,
        edgeGuide: null,
      };
    },
    release(actionKey: string) {
      activeUntil.delete(actionKey);
    },
  };
}

export interface DeviceCapabilitySnapshot {
  readonly totalMemoryMb?: number;
  readonly reduceMotionEnabled?: boolean;
  readonly isLegacyOs?: boolean;
}

export interface LowSpecFallbackProfile {
  readonly liteModeActive: boolean;
  readonly disableHeavyTransitions: boolean;
  readonly disableWaveformShimmer: boolean;
  readonly edgeGuide: EdgeDefenseGuide | null;
}

/** G-E10 저사양 기기 안전 폴백 판정 */
export function resolveLowSpecFallbackProfile(
  snapshot: DeviceCapabilitySnapshot,
): LowSpecFallbackProfile {
  const lowRam =
    typeof snapshot.totalMemoryMb === 'number' &&
    Number.isFinite(snapshot.totalMemoryMb) &&
    snapshot.totalMemoryMb < 3072;
  const liteModeActive = Boolean(
    lowRam || snapshot.reduceMotionEnabled || snapshot.isLegacyOs,
  );
  return {
    liteModeActive,
    disableHeavyTransitions: liteModeActive,
    disableWaveformShimmer: liteModeActive,
    edgeGuide: liteModeActive ? GAHWA_EDGE_DEFENSE_MATRIX['G-E10'] : null,
  };
}
