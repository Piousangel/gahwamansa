import {
  createFamilySyncCore,
  fnv1a32Hex,
  mapFamilyMemberRow,
  type FamilySyncAdapter,
  type GahwaDataMode,
  type MediaOutboxSender,
  type RlsAuthContext,
  type SupabaseClientLike,
} from './familySyncCore';
import type {KeyValueStore} from './kvStore';
import {
  resolveSupabaseStageConfig,
  validateStagingSupabaseConfig,
} from './supabaseStageConfig';

export {fnv1a32Hex, mapFamilyMemberRow, resolveSupabaseStageConfig, validateStagingSupabaseConfig};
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
  readonly enforceStagingGuard?: boolean;
  readonly includeFourSeasonSeed?: boolean;
  readonly emptyDay0?: boolean;
}

/**
 * 단일 환경변수 스위치 GAHWA_DATA_MODE ('mock' | 'supabase', 기본값 'mock') 해석기.
 * - 'supabase' 모드에서도 운영 DB 실접속 0건(주입된 SupabaseClientLike 계약만 사용).
 */
export function resolveDataMode(
  envOverride?: Readonly<Record<string, string | undefined>>,
): GahwaDataMode {
  return resolveSupabaseStageConfig(envOverride).dataMode;
}

export function createFamilySyncAdapter(
  options: CreateFamilySyncAdapterOptions = {},
): FamilySyncAdapter {
  const stageConfig = resolveSupabaseStageConfig(options.env);
  const mode = options.modeOverride ?? stageConfig.dataMode;

  // Red-Team M-4: supabase 런타임 모드에서 URL/키 환경변수가 주어지거나 가드 강제 시 스테이징 안전 가드를 실제 실행한다.
  if (
    mode === 'supabase' &&
    (options.enforceStagingGuard || stageConfig.supabaseUrl || stageConfig.supabaseAnonKey)
  ) {
    const check = validateStagingSupabaseConfig(options.env);
    if (!check.ok) {
      throw new Error(`Staging Supabase guard blocked initialization: ${check.errors.join('; ')}`);
    }
  }

  return createFamilySyncCore({
    mode,
    client: options.client,
    auth: options.auth,
    now: options.now,
    offline: options.offline,
    storage: options.storage,
    storageKey: options.storageKey,
    includeFourSeasonSeed: options.includeFourSeasonSeed,
    emptyDay0: options.emptyDay0,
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

export function configureSharedFamilySyncAdapter(
  options: CreateFamilySyncAdapterOptions,
): FamilySyncAdapter {
  sharedAdapter = createFamilySyncAdapter(options);
  return sharedAdapter;
}

/**
 * 실앱 부팅 시점(mock 데이터 모드)에서 공유 어댑터가 아직 초기화되지 않았으면
 * 4계절 11장 사진 · 5편 일요 구술 시드로 1회 초기화한다.
 * - 테스트가 커스텀 어댑터를 이미 주입했거나 단독 syncCore 테스트를 실행할 때는 덮어쓰지 않는다.
 */
export function ensureAppFourSeasonSeedAdapter(
  envOverride?: Readonly<Record<string, string | undefined>>,
): FamilySyncAdapter {
  if (!sharedAdapter && resolveDataMode(envOverride) === 'mock') {
    sharedAdapter = createFamilySyncAdapter({
      env: envOverride,
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
    });
  }
  return getSharedFamilySyncAdapter();
}

export function resetSharedFamilySyncAdapterForTest(next?: FamilySyncAdapter | null): void {
  sharedAdapter = next ?? null;
}
