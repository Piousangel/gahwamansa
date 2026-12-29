import type {GahwaDataMode, SupabaseClientLike, SupabaseTableQuery} from './familySyncCore';

export interface SupabaseStageConfig {
  readonly dataMode: GahwaDataMode;
  readonly supabaseUrl: string | null;
  readonly supabaseAnonKey: string | null;
  readonly stagingProjectRef: string | null;
  readonly productionProjectRef: string | null;
  readonly pushDryRun: boolean;
  readonly environmentTier: 'local' | 'staging' | 'production_blocked' | 'unconfigured';
}

export interface SupabaseStageValidationResult {
  readonly ok: boolean;
  readonly config: SupabaseStageConfig;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', 'host.docker.internal']);
const SUPABASE_HOST_RE = /^([a-z0-9-]+)\.supabase\.co$/i;
const PROJECT_REF_RE = /^[a-z0-9-]{4,40}$/i;
const FORBIDDEN_SECRET_KEY_RE = /(?:service_role|sb_secret_|sk_live_|supabase_service_key)/i;
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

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

function resolveModeLocal(env: Readonly<Record<string, string | undefined>>): GahwaDataMode {
  const globalMode = (globalThis as unknown as {__GAHWA_DATA_MODE__?: string}).__GAHWA_DATA_MODE__;
  const raw = env.GAHWA_DATA_MODE ?? globalMode ?? 'mock';
  return raw.trim().toLowerCase() === 'supabase' ? 'supabase' : 'mock';
}

function parsePushDryRun(raw: string | undefined): boolean {
  if (raw === undefined || raw.trim() === '') {
    return true; // 기본값 안전 고정: PUSH_DRY_RUN=true
  }
  return raw.trim().toLowerCase() !== 'false';
}

function decodeBase64UrlToUtf8(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    const bytes: number[] = [];
    for (let i = 0; i < padded.length; i += 4) {
      const c0 = BASE64_CHARS.indexOf(padded[i]);
      const c1 = BASE64_CHARS.indexOf(padded[i + 1]);
      const c2 = padded[i + 2] === '=' ? -1 : BASE64_CHARS.indexOf(padded[i + 2]);
      const c3 = padded[i + 3] === '=' ? -1 : BASE64_CHARS.indexOf(padded[i + 3]);
      if (c0 < 0 || c1 < 0 || (padded[i + 2] !== '=' && c2 < 0) || (padded[i + 3] !== '=' && c3 < 0)) {
        return null;
      }
      bytes.push((c0 << 2) | (c1 >> 4));
      if (c2 >= 0) {
        bytes.push(((c1 & 0x0f) << 4) | (c2 >> 2));
      }
      if (c3 >= 0) {
        bytes.push(((c2 & 0x03) << 6) | c3);
      }
    }
    let out = '';
    for (let i = 0; i < bytes.length; i += 1) {
      out += String.fromCharCode(bytes[i]);
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * JWT(a.b.c) 형태의 키인 경우 payload를 base64url 디코딩해 role 클레임을 추출한다 (Red-Team H-3).
 */
export function inspectJwtKeyRole(key: string): {isJwt: boolean; role: string | null} {
  const parts = key.trim().split('.');
  if (parts.length !== 3 || parts.some(p => p.length === 0)) {
    return {isJwt: false, role: null};
  }
  const decoded = decodeBase64UrlToUtf8(parts[1]);
  if (!decoded) {
    return {isJwt: true, role: 'invalid'};
  }
  try {
    const payload = JSON.parse(decoded) as {role?: unknown};
    return {
      isJwt: true,
      role: typeof payload.role === 'string' ? payload.role : null,
    };
  } catch {
    return {isJwt: true, role: 'invalid'};
  }
}

/**
 * 스테이징/로컬 호스트 분류기 (Red-Team H-3).
 * - localhost / 127.0.0.1 / host.docker.internal -> 'local'
 * - *.supabase.co 중 명시적 GAHWA_STAGING_PROJECT_REF allowlist 와 정확히 일치하고
 *   GAHWA_PRODUCTION_PROJECT_REF 및 prod/production/live 패턴이 아닌 경우에만 'staging'
 * - 비-Supabase 임의 외부 도메인(예: staging.evil.example.com) 및 미등록 *.supabase.co 는 100% 'production_blocked'
 */
export function classifySupabaseHost(
  rawUrl: string | null,
  options?: {
    readonly stagingProjectRef?: string | null;
    readonly productionProjectRef?: string | null;
  },
): SupabaseStageConfig['environmentTier'] {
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
  if (LOCAL_HOSTS.has(host)) {
    return 'local';
  }

  const supaMatch = SUPABASE_HOST_RE.exec(host);
  if (!supaMatch) {
    // 비-Supabase 외부 도메인(예: staging.evil.example.com, api.gahwamansa.com) 전면 차단
    return 'production_blocked';
  }
  const ref = supaMatch[1].toLowerCase();
  const stagingRef = options?.stagingProjectRef?.trim().toLowerCase() || null;
  const prodRef = options?.productionProjectRef?.trim().toLowerCase() || null;

  if (prodRef && ref === prodRef) {
    return 'production_blocked';
  }
  if (/(?:^|[.-])(?:prod|production|live)(?:[.-]|$)/i.test(ref)) {
    return 'production_blocked';
  }
  if (stagingRef && PROJECT_REF_RE.test(stagingRef) && ref === stagingRef) {
    return 'staging';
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
  const dataMode = resolveModeLocal(env);
  const rawUrl = env.GAHWA_SUPABASE_URL?.trim() || null;
  const rawAnon = env.GAHWA_SUPABASE_ANON_KEY?.trim() || null;
  const stagingProjectRef = env.GAHWA_STAGING_PROJECT_REF?.trim() || null;
  const productionProjectRef = env.GAHWA_PRODUCTION_PROJECT_REF?.trim() || null;
  const pushDryRun = parsePushDryRun(env.PUSH_DRY_RUN);
  const environmentTier = classifySupabaseHost(rawUrl, {
    stagingProjectRef,
    productionProjectRef,
  });

  return {
    dataMode,
    supabaseUrl: rawUrl,
    supabaseAnonKey: rawAnon,
    stagingProjectRef,
    productionProjectRef,
    pushDryRun,
    environmentTier,
  };
}

/**
 * 스테이징/로컬 DRY-RUN 전용 안전 가드.
 * - 운영/미등록 URL 및 비-Supabase 외부 도메인 접속을 무조건 차단한다.
 * - 평문 service_role/secret 키 및 JWT payload role !== 'anon'(예: role='service_role')를 차단한다.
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

  if (config.supabaseAnonKey) {
    if (FORBIDDEN_SECRET_KEY_RE.test(config.supabaseAnonKey)) {
      errors.push('GAHWA_SUPABASE_ANON_KEY must never contain a service_role or secret key');
    } else {
      const jwtInfo = inspectJwtKeyRole(config.supabaseAnonKey);
      if (jwtInfo.isJwt && jwtInfo.role !== 'anon') {
        errors.push(
          `GAHWA_SUPABASE_ANON_KEY JWT payload role must be "anon" (blocked role=${String(jwtInfo.role)})`,
        );
      }
    }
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
        errors.push(
          `Unapproved or production Supabase host blocked in staging guard: ${parsed.hostname} (set GAHWA_STAGING_PROJECT_REF matching *.supabase.co or use localhost)`,
        );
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
  family_archive_letters: Record<string, unknown>[];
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
 * - 복합 유니크 키(family_id,idempotency_key) 멱등 upsert, allow_ai_training=false 강제,
 *   최대 8명 멤버 한도, family_id RLS 격리, presence_events append-only(UPDATE 차단)를 시뮬레이션한다.
 */
export function createDryRunSupabaseHarness(options: {
  readonly authFamilyId: string;
  readonly initialMembers?: readonly Record<string, unknown>[];
}): DryRunSupabaseHarness {
  const state: DryRunTableState = {
    family_archive_letters: [],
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
          const conflictSpec = upsertOpts?.onConflict ?? 'family_id,idempotency_key';
          const conflictCols = conflictSpec.split(',').map(c => c.trim()).filter(Boolean);
          if (
            (table === 'family_archive_letters' || table === 'sunday_interviews') &&
            conflictSpec !== 'family_id,idempotency_key'
          ) {
            return {
              data: null,
              error: {
                message: `42P10: ON CONFLICT (${conflictSpec}) does not match UNIQUE (family_id, idempotency_key)`,
                code: '42P10',
                status: 400,
              },
            };
          }
          const normalized: Record<string, unknown> = {...row, allow_ai_training: false};
          const rows = state[table];
          const existingIdx =
            conflictCols.length > 0 && conflictCols.every(c => normalized[c] !== undefined)
              ? rows.findIndex(r => conflictCols.every(c => r[c] === normalized[c]))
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
          const normalized: Record<string, unknown> = {...row, allow_ai_training: false};
          state[table].push(normalized);
          return {data: normalized as T, error: null};
        },
        async update(patch, match) {
          stats.updates += 1;
          if (table === 'presence_events') {
            return {
              data: null,
              error: {
                message: '42501: presence_events is append-only (UPDATE denied)',
                code: '42501',
                status: 403,
              },
            };
          }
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
          const created: Record<string, unknown> = {...match, ...patch, allow_ai_training: false};
          rows.push(created);
          return {data: created as T, error: null};
        },
      };
    },
  };

  return {client, state, stats};
}
