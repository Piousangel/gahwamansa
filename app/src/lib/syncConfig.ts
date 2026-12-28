import {
  createFamilySyncCore,
  fnv1a32Hex,
  type FamilySyncAdapter,
  type GahwaDataMode,
  type MediaOutboxSender,
  type RlsAuthContext,
  type SupabaseClientLike,
} from './familySyncCore';
import type {KeyValueStore} from './kvStore';

export {fnv1a32Hex};
export type {FamilySyncAdapter, GahwaDataMode, MediaOutboxSender};

export interface CreateFamilySyncAdapterOptions {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly modeOverride?: GahwaDataMode;
  readonly client?: SupabaseClientLike;
  readonly auth?: RlsAuthContext;
  readonly now?: () => number;
  readonly offline?: boolean;
  readonly storage?: KeyValueStore;
  readonly storageKey?: string;
}

/**
 * 단일 환경변수 스위치 GAHWA_DATA_MODE ('mock' | 'supabase', 기본값 'mock') 해석기.
 * - 'supabase' 모드에서도 운영 DB 실접속 0건(주입된 SupabaseClientLike 계약만 사용).
 */
export function resolveDataMode(
  envOverride?: Readonly<Record<string, string | undefined>>,
): GahwaDataMode {
  const procEnv =
    typeof process !== 'undefined' && process && typeof process.env === 'object'
      ? (process.env as Record<string, string | undefined>)
      : undefined;
  const globalMode = (globalThis as unknown as {__GAHWA_DATA_MODE__?: string}).__GAHWA_DATA_MODE__;
  const raw = envOverride?.GAHWA_DATA_MODE ?? procEnv?.GAHWA_DATA_MODE ?? globalMode ?? 'mock';
  return raw.trim().toLowerCase() === 'supabase' ? 'supabase' : 'mock';
}

export function createFamilySyncAdapter(
  options: CreateFamilySyncAdapterOptions = {},
): FamilySyncAdapter {
  const mode = options.modeOverride ?? resolveDataMode(options.env);
  return createFamilySyncCore({
    mode,
    client: options.client,
    auth: options.auth,
    now: options.now,
    offline: options.offline,
    storage: options.storage,
    storageKey: options.storageKey,
  });
}

let sharedAdapter: FamilySyncAdapter | null = null;

/**
 * 앱 전역 싱글턴 가족 동기화 어댑터 (자녀 홈·일요 인터뷰·오타 교정·가족 앨범·16쪽 소식지 공유).
 */
export function getSharedFamilySyncAdapter(): FamilySyncAdapter {
  if (!sharedAdapter) {
    sharedAdapter = createFamilySyncAdapter();
  }
  return sharedAdapter;
}

export function resetSharedFamilySyncAdapterForTest(next?: FamilySyncAdapter | null): void {
  sharedAdapter = next ?? null;
}
