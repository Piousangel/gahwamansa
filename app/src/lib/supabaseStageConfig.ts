import type {GahwaDataMode, SupabaseClientLike, SupabaseTableQuery} from './familySyncCore';
import {resolveDataMode} from './syncConfig';

export interface SupabaseStageConfig {
  readonly dataMode: GahwaDataMode;
  readonly supabaseUrl: string | null;
  readonly supabaseAnonKey: string | null;
  readonly pushDryRun: boolean;
  readonly environmentTier: 'local' | 'staging' | 'production_blocked' | 'unconfigured';
}

export interface SupabaseStageValidationResult {
  readonly ok: boolean;
  readonly config: SupabaseStageConfig;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

const BLOCKED_PRODUCTION_HOST_RE =
  /(?:^|\.)(?:prod|production|live)\b|(?:^|\.)gahwamansa\.com$|supabase\.co$/i;
const ALLOWED_STAGING_HOST_RE =
  /^(?:localhost|127\.0\.0\.1|host\.docker\.internal)$|(?:^|[.-])staging(?:[.-]|$)|^staging-[a-z0-9-]+\.supabase\.co$|^[a-z0-9-]+-staging\.supabase\.co$/i;
const FORBIDDEN_SECRET_KEY_RE = /(?:service_role|sb_secret_|sk_live_|supabase_service_key)/i;

function readEnvMap(
  envOverride?: Readonly<Record<string, string | undefined>>,
): Readonly<Record<string, string | undefined>> {
  if (envOverride) {
    return envOverride;
  }
  if (typeof process !== 'undefined' && process && typeof process.env === 'object') {
    return process.env as Readonly<Record<string, string | undefined>>;
  }
  return {};
}

function parsePushDryRun(raw: string | undefined): boolean {
  if (raw === undefined || raw.trim() === '') {
    return true; // 기본값 안전 고정: PUSH_DRY_RUN=true
  }
  return raw.trim().toLowerCase() !== 'false';
}

export function classifySupabaseHost(rawUrl: string | null): SupabaseStageConfig['environmentTier'] {
  if (!rawUrl || !rawUrl.trim()) {
    return 'unconfigured';
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return 'production_blocked';
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === 'host.docker.internal') {
    return 'local';
  }
  if (ALLOWED_STAGING_HOST_RE.test(host) && !/(?:^|[.-])(?:prod|production|live)(?:[.-]|$)/i.test(host)) {
    return 'staging';
  }
  if (BLOCKED_PRODUCTION_HOST_RE.test(host)) {
    return 'production_blocked';
  }
  return 'production_blocked';
}

/**
 * Stage C Supabase 환경변수 해석기.
 * - 시크릿/키 하드코딩 0건(오직 런타임 환경변수만 읽는다).
 * - PUSH_DRY_RUN 기본값은 true로 안전 고정한다.
 */
export function resolveSupabaseStageConfig(
  envOverride?: Readonly<Record<string, string | undefined>>,
): SupabaseStageConfig {
  const env = readEnvMap(envOverride);
  const dataMode = resolveDataMode(env);
  const rawUrl = env.GAHWA_SUPABASE_URL?.trim() || null;
  const rawAnon = env.GAHWA_SUPABASE_ANON_KEY?.trim() || null;
  const pushDryRun = parsePushDryRun(env.PUSH_DRY_RUN);
  const environmentTier = classifySupabaseHost(rawUrl);

  return {
    dataMode,
    supabaseUrl: rawUrl,
    supabaseAnonKey: rawAnon,
    pushDryRun,
    environmentTier,
  };
}

/**
 * 스테이징/로컬 DRY-RUN 전용 안전 가드.
 * - 운영 URL 접속을 무조건 차단한다.
 * - service_role / secret 키 혼입을 차단한다.
 * - 스테이징 DRY-RUN에서는 PUSH_DRY_RUN=true 를 강제한다.
 */
export function validateStagingSupabaseConfig(
  envOverride?: Readonly<Record<string, string | undefined>>,
  options?: {readonly requirePushDryRun?: boolean},
): SupabaseStageValidationResult {
  const config = resolveSupabaseStageConfig(envOverride);
  const errors: string[] = [];
  const warnings: string[] = [];
  const requirePushDryRun = options?.requirePushDryRun ?? true;

  if (requirePushDryRun && !config.pushDryRun) {
    errors.push('PUSH_DRY_RUN must remain true in staging/dry-run mode');
  }

  if (config.supabaseAnonKey && FORBIDDEN_SECRET_KEY_RE.test(config.supabaseAnonKey)) {
    errors.push('GAHWA_SUPABASE_ANON_KEY must never contain a service_role or secret key');
  }

  if (config.supabaseUrl) {
    let parsed: URL | null = null;
    try {
      parsed = new URL(config.supabaseUrl);
    } catch {
      errors.push('GAHWA_SUPABASE_URL is not a valid URL');
    }
    if (parsed) {
      if (config.environmentTier === 'production_blocked') {
        errors.push(`Production or unapproved Supabase host blocked in staging guard: ${parsed.hostname}`);
      } else if (config.environmentTier === 'staging' && parsed.protocol !== 'https:') {
        errors.push('Staging GAHWA_SUPABASE_URL must use https://');
      }
    }
  } else if (config.dataMode === 'supabase') {
    errors.push('GAHWA_DATA_MODE=supabase requires GAHWA_SUPABASE_URL (staging or localhost)');
  }

  if (config.dataMode === 'supabase' && !config.supabaseAnonKey) {
    errors.push('GAHWA_DATA_MODE=supabase requires GAHWA_SUPABASE_ANON_KEY (public anon key only)');
  }

  if (config.dataMode === 'mock') {
    warnings.push('GAHWA_DATA_MODE is mock (safe local default)');
  }

  return {
    ok: errors.length === 0,
    config,
    errors,
    warnings,
  };
}

export interface DryRunTableState {
  family_letters: Record<string, unknown>[];
  sunday_interviews: Record<string, unknown>[];
  family_members: Record<string, unknown>[];
  presence_events: Record<string, unknown>[];
}

export interface DryRunSupabaseHarness {
  readonly client: SupabaseClientLike;
  readonly state: DryRunTableState;
  readonly stats: {
    upserts: number;
    inserts: number;
    updates: number;
    selects: number;
    networkCalls: 0;
  };
}

/**
 * 운영 DB 접속 0건 인메모리 Supabase DRY-RUN 하네스.
 * - idempotency_key 멱등 upsert, allow_ai_training=false 강제, 최대 8명 멤버 한도,
 *   family_id RLS 격리를 메모리 상에서 충실히 시뮬레이션한다.
 */
export function createDryRunSupabaseHarness(options: {
  readonly authFamilyId: string;
  readonly initialMembers?: readonly Record<string, unknown>[];
}): DryRunSupabaseHarness {
  const state: DryRunTableState = {
    family_letters: [],
    sunday_interviews: [],
    family_members: options.initialMembers ? [...options.initialMembers] : [],
    presence_events: [],
  };
  const stats = {
    upserts: 0,
    inserts: 0,
    updates: 0,
    selects: 0,
    networkCalls: 0 as const,
  };

  const enforceRowGuards = (
    table: keyof DryRunTableState,
    row: Record<string, unknown>,
  ): {message: string; code: string; status: number} | null => {
    if (row.allow_ai_training === true) {
      return {
        message: 'CHECK constraint violation: allow_ai_training must remain false',
        code: '23514',
        status: 400,
      };
    }
    if (typeof row.family_id === 'string' && row.family_id !== options.authFamilyId) {
      return {
        message: `RLS violation on ${table}: cross-family write denied`,
        code: '42501',
        status: 403,
      };
    }
    if (table === 'family_members' && state.family_members.length >= 8) {
      return {
        message: 'family_members_limit_exceeded: max 8 free family members',
        code: '23514',
        status: 400,
      };
    }
    return null;
  };

  const client: SupabaseClientLike = {
    from<T = Record<string, unknown>>(table: keyof DryRunTableState): SupabaseTableQuery<T> {
      return {
        async select() {
          stats.selects += 1;
          const visible = state[table].filter(
            r => !r.family_id || r.family_id === options.authFamilyId,
          );
          return {data: visible as T[], error: null};
        },
        async upsert(row, upsertOpts) {
          stats.upserts += 1;
          const err = enforceRowGuards(table, row);
          if (err) {
            return {data: null, error: err};
          }
          const conflictCol = upsertOpts?.onConflict ?? 'idempotency_key';
          const normalized: Record<string, unknown> = {...row, allow_ai_training: false};
          const rows = state[table];
          const existingIdx =
            normalized[conflictCol] !== undefined
              ? rows.findIndex(r => r[conflictCol] === normalized[conflictCol])
              : -1;
          if (existingIdx >= 0) {
            rows[existingIdx] = {...rows[existingIdx], ...normalized};
            return {data: rows[existingIdx] as T, error: null};
          }
          rows.push(normalized);
          return {data: normalized as T, error: null};
        },
        async insert(row) {
          stats.inserts += 1;
          const err = enforceRowGuards(table, row);
          if (err) {
            return {data: null, error: err};
          }
          const normalized = {...row, allow_ai_training: false};
          state[table].push(normalized);
          return {data: normalized as T, error: null};
        },
        async update(patch, match) {
          stats.updates += 1;
          const err = enforceRowGuards(table, {...match, ...patch});
          if (err) {
            return {data: null, error: err};
          }
          const rows = state[table];
          const idx = rows.findIndex(r =>
            Object.entries(match).every(([k, v]) => r[k] === v),
          );
          if (idx >= 0) {
            rows[idx] = {...rows[idx], ...patch, allow_ai_training: false};
            return {data: rows[idx] as T, error: null};
          }
          const created = {...match, ...patch, allow_ai_training: false};
          rows.push(created);
          return {data: created as T, error: null};
        },
      };
    },
  };

  return {client, state, stats};
}
