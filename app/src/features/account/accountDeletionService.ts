/**
 * 자녀 계정 탈퇴 서비스 (Apple App Store Guideline 5.1.1(v) 필수 대응).
 * - 오직 ChildStack 경로에서만 사용한다 (ParentStack에서 import/도달 0%).
 * - Supabase RPC(`delete_my_account`) 또는 선택적 Edge Function 호출 후 로컬 세션·임시 미디어 아웃박스·계정 캐시를 안전하게 정리한다.
 * - 오프라인 또는 서버 미연결 상태에서도 크래시 없이 명확한 한국어 안내 및 로컬 세션 정리 훅을 제공한다.
 */
import {clearAccountKeys} from '../../lib/accountStore';
import {defaultStore, type KeyValueStore} from '../../lib/kvStore';
import {clearMediaOutbox} from '../../lib/mediaOutbox';
import {isOffline, type DeleteScope} from '../types';

export interface DeletionDataScopeItem {
  readonly id: 'account' | 'family_room' | 'preferences';
  readonly title: string;
  readonly description: string;
}

export const ACCOUNT_DELETION_DATA_SCOPES: readonly DeletionDataScopeItem[] = [
  {
    id: 'account',
    title: '계정 정보',
    description: '로그인 계정, 이메일·소셜 연결 정보, 서비스 약관 동의 이력이 영구 삭제돼요.',
  },
  {
    id: 'family_room',
    title: '가족방 연결',
    description:
      '가족방 구성원 연결과 발급한 6자리 초대 코드가 해제되며, 마지막 자녀가 탈퇴하면 가족방 기록도 함께 정리돼요.',
  },
  {
    id: 'preferences',
    title: '개인 설정',
    description:
      '기기 알림 설정, 푸시 토큰, 대기 중인 임시 사진·음성 파일과 이 기기의 로그인 세션이 즉시 파기돼요.',
  },
] as const;

export const ACCOUNT_DELETION_CONFIRM_KEYWORD = '탈퇴';

export interface AccountDeletionApiLike {
  readonly deleteMyAccount?: () => Promise<{readonly scope: DeleteScope}>;
  readonly signOut?: () => Promise<void>;
}

export type AccountDeletionStatus =
  | 'deleted'
  | 'local_only_cleaned'
  | 'offline'
  | 'unconnected'
  | 'error';

export interface AccountDeletionResult {
  readonly ok: boolean;
  readonly status: AccountDeletionStatus;
  readonly scope?: DeleteScope;
  readonly localCleaned: boolean;
  readonly userMessage: string;
}

export interface ExecuteAccountDeletionOptions {
  readonly api?: AccountDeletionApiLike | null;
  readonly localAccountTag?: string | null;
  readonly edgeFunctionDelete?: () => Promise<{readonly ok: boolean; readonly scope?: DeleteScope}>;
  readonly isOnline?: () => boolean;
  readonly store?: KeyValueStore;
  readonly clearOutbox?: (tag: string | null) => Promise<void>;
  readonly onClearLocalSession?: () => void | Promise<void>;
  readonly cleanupLocalOnlyOnOffline?: boolean;
}

async function runLocalSessionCleanup(options: {
  readonly tag: string | null;
  readonly store?: KeyValueStore;
  readonly clearOutbox?: (tag: string | null) => Promise<void>;
  readonly onClearLocalSession?: () => void | Promise<void>;
}): Promise<boolean> {
  const store = options.store ?? defaultStore();
  const clearOutboxFn = options.clearOutbox ?? clearMediaOutbox;
  try {
    await clearOutboxFn(options.tag).catch(() => {});
    await clearAccountKeys(store, options.tag).catch(() => {});
    await Promise.resolve(options.onClearLocalSession?.()).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export async function executeChildAccountDeletion(
  options: ExecuteAccountDeletionOptions = {},
): Promise<AccountDeletionResult> {
  const online = options.isOnline ? options.isOnline() : true;
  const tag = options.localAccountTag ?? null;

  if (!online) {
    if (options.cleanupLocalOnlyOnOffline) {
      const localCleaned = await runLocalSessionCleanup({
        tag,
        store: options.store,
        clearOutbox: options.clearOutbox,
        onClearLocalSession: options.onClearLocalSession,
      });
      return {
        ok: true,
        status: 'local_only_cleaned',
        localCleaned,
        userMessage:
          '이 기기의 로그인 세션과 개인 설정을 먼저 정리했어요. 온라인으로 다시 연결되면 서버 계정 삭제를 마무리할 수 있어요.',
      };
    }
    return {
      ok: false,
      status: 'offline',
      localCleaned: false,
      userMessage:
        '지금은 인터넷에 연결되어 있지 않아 서버 계정 탈퇴를 완료할 수 없어요. 연결을 확인한 뒤 다시 시도하거나, 이 기기의 로그인 정보만 먼저 정리할 수 있어요.',
    };
  }

  const hasRemoteDelete =
    typeof options.api?.deleteMyAccount === 'function' ||
    typeof options.edgeFunctionDelete === 'function';

  if (!hasRemoteDelete) {
    const localCleaned = await runLocalSessionCleanup({
      tag,
      store: options.store,
      clearOutbox: options.clearOutbox,
      onClearLocalSession: options.onClearLocalSession,
    });
    return {
      ok: false,
      status: 'unconnected',
      localCleaned,
      userMessage:
        '서버 계정이 아직 연결되어 있지 않아 이 기기의 개인 설정과 로그인 세션만 안전하게 정리했어요.',
    };
  }

  try {
    let scope: DeleteScope = 'child';
    if (typeof options.api?.deleteMyAccount === 'function') {
      const res = await options.api.deleteMyAccount();
      scope = res.scope;
    } else if (typeof options.edgeFunctionDelete === 'function') {
      const res = await options.edgeFunctionDelete();
      if (!res.ok) {
        return {
          ok: false,
          status: 'error',
          localCleaned: false,
          userMessage: '서버에서 계정 탈퇴를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.',
        };
      }
      scope = res.scope ?? 'child';
    }

    const localCleaned = await runLocalSessionCleanup({
      tag,
      store: options.store,
      clearOutbox: options.clearOutbox,
      onClearLocalSession: options.onClearLocalSession,
    });

    return {
      ok: true,
      status: 'deleted',
      scope,
      localCleaned,
      userMessage:
        scope === 'family'
          ? '마지막 자녀 계정 탈퇴와 가족방 데이터·개인 설정 삭제가 안전하게 완료되었어요.'
          : '계정 탈퇴와 계정 정보·가족방 연결·개인 설정 삭제가 안전하게 완료되었어요.',
    };
  } catch (err) {
    if (isOffline(err)) {
      return {
        ok: false,
        status: 'offline',
        localCleaned: false,
        userMessage:
          '네트워크 연결이 불안정해 계정 탈퇴를 마치지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.',
      };
    }
    return {
      ok: false,
      status: 'error',
      localCleaned: false,
      userMessage: '계정 탈퇴 처리 중 일시적인 문제가 발생했어요. 잠시 후 다시 시도해 주세요.',
    };
  }
}
