import {
  STAGE_A_DEMO_VOICE_URI,
  STAGE_A_FAMILY_RELAY,
  STAGE_A_LIVING_FRAME_ENTRIES,
  STAGE_A_SUNDAY_ARCHIVE,
  type LivingFrameEntry,
  type SundayInterviewArchiveItem,
} from '../data/stageADemoData';
import {
  FOUR_SEASON_FAMILY_LETTERS,
  FOUR_SEASON_SUNDAY_ARCHIVE,
} from '../data/fourSeasonFamilySeed';
import {
  OUTBOX_MAX_ATTEMPTS,
  outboxBackoffDelayMs,
  type MediaOutbox,
  type MediaOutboxItem,
  type MediaOutboxSendOutcome,
} from './mediaOutbox';
import type {KeyValueStore} from './kvStore';

export type MediaOutboxSender = (item: MediaOutboxItem) => Promise<MediaOutboxSendOutcome>;

/**
 * 결정적 FNV-1a 32-bit 해시(8자리 소문자 hex).
 * 동일 글자수 오타 재교정("영천장 날" -> "영천 장날", "봉투체" -> "봉투째")에서도 충돌 없는 멱등성 키를 생성한다.
 */
export function fnv1a32Hex(input: string): string {
  const normalized = input.normalize('NFC');
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    // eslint-disable-next-line no-bitwise
    hash ^= normalized.charCodeAt(i);
    // eslint-disable-next-line no-bitwise
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export type GahwaDataMode = 'mock' | 'supabase';
export type GahwaFamilyMode = 'day0_empty' | 'family_live' | 'demo_tour';
export type OutboxSyncState = 'queued' | 'uploading' | 'synced' | 'failed';
export type SyncOutboxKind = 'family_letter' | 'sunday_interview' | 'transcript_polish';

export interface FamilyRoomProfile {
  readonly familyId: string;
  readonly elderName: string;
  readonly elderTitle: string;
  readonly familyName: string;
  readonly shippingAddress: string;
  readonly inviteCode: string;
  readonly inviteExpiresAtMs: number;
  readonly createdAtIso: string;
}

export interface CreateFamilyRoomInput {
  readonly elderName: string;
  readonly elderTitle: string;
  readonly shippingAddress?: string;
  readonly creatorName?: string;
  readonly creatorRoleLabel?: string;
}

export interface FamilyLetterRecord {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly familyId: string;
  readonly senderName: string;
  readonly senderRoleLabel: string;
  readonly caption: string;
  readonly hasVoice: boolean;
  readonly voiceDurationSec?: number;
  readonly voiceUri?: string;
  readonly localPhotoUri?: string;
  readonly createdAt: string;
}

export interface SundayInterviewRecord {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly familyId: string;
  readonly week: number;
  readonly chapterTitle: string;
  readonly question: string;
  readonly recordedDate: string;
  readonly durationLabel: string;
  readonly voiceDurationSec: number;
  readonly rawTranscript: string;
  readonly editedTranscript: string;
  readonly reviewedByChild: boolean;
}

export interface FamilyMemberRecord {
  readonly id: string;
  readonly familyId: string;
  readonly name: string;
  readonly roleLabel: string;
  readonly statusText: string;
  readonly sentCountThisWeek: number;
  readonly isNextTurn?: boolean;
}

export interface PresenceEventRecord {
  readonly id: string;
  readonly familyId: string;
  readonly actorRole: 'parent' | 'child';
  readonly eventType: 'viewed_photo' | 'played_voice' | 'recorded_story' | 'sent_heart' | 'replied_voice';
  readonly targetId: string;
  readonly createdAt: string;
}

export interface ParentReplyRecord {
  readonly id: string;
  readonly familyId: string;
  readonly kind: 'voice' | 'quick';
  readonly text: string;
  readonly durationSec?: number;
  readonly voiceUri?: string;
  readonly targetId: string;
  readonly createdAt: string;
}

export interface SyncOutboxEntry {
  readonly idempotencyKey: string;
  readonly kind: SyncOutboxKind;
  readonly payload: Record<string, unknown>;
  readonly state: OutboxSyncState;
  readonly retryCount: number;
  readonly nextRetryAt: number;
  readonly lastError?: string;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface FamilySyncSnapshot {
  readonly mode: GahwaDataMode;
  readonly familyMode: GahwaFamilyMode;
  readonly familyProfile: FamilyRoomProfile | null;
  readonly letters: readonly LivingFrameEntry[];
  readonly sundayArchive: readonly SundayInterviewArchiveItem[];
  readonly members: readonly FamilyMemberRecord[];
  readonly presenceEvents: readonly PresenceEventRecord[];
  readonly latestParentReply: ParentReplyRecord | null;
  readonly outbox: readonly SyncOutboxEntry[];
  readonly elderAudioClarityPref: boolean;
}

export interface SyncOperationResult<T> {
  readonly status: OutboxSyncState;
  readonly idempotencyKey: string;
  readonly record?: T;
  readonly retryCount: number;
  readonly error?: string;
}

export interface OutboxFlushResult {
  readonly synced: number;
  readonly retried: number;
  readonly failed: number;
  readonly remaining: number;
}

export interface RlsAuthContext {
  readonly userId: string | null;
  readonly familyId: string | null;
}

export class RlsGuardError extends Error {
  readonly code = 'rls_guard_denied';
  constructor(message: string) {
    super(message);
    this.name = 'RlsGuardError';
  }
}

/**
 * 주입 가능한 경량 Supabase 클라이언트 인터페이스 (실운영 DB 접속 0건 · 단위/통합 테스트 모킹 완결).
 */
export interface SupabaseTableQuery<T = Record<string, unknown>> {
  select(columns?: string): Promise<{data: T[] | null; error: {message: string; code?: string; status?: number} | null}>;
  upsert(
    row: Record<string, unknown>,
    options?: {onConflict?: string},
  ): Promise<{data: T | null; error: {message: string; code?: string; status?: number} | null}>;
  insert(
    row: Record<string, unknown>,
  ): Promise<{data: T | null; error: {message: string; code?: string; status?: number} | null}>;
  update(
    patch: Record<string, unknown>,
    match: Record<string, unknown>,
  ): Promise<{data: T | null; error: {message: string; code?: string; status?: number} | null}>;
}

export interface SupabaseClientLike {
  from<T = Record<string, unknown>>(
    table: 'family_archive_letters' | 'sunday_interviews' | 'family_members' | 'presence_events',
  ): SupabaseTableQuery<T>;
}

/**
 * SQL snake_case(family_members) -> 앱 camelCase(FamilyMemberRecord) 명시 매퍼 (Red-Team M-3).
 */
export function mapFamilyMemberRow(
  row: Record<string, unknown>,
  fallbackFamilyId: string,
): FamilyMemberRecord {
  return {
    id: String(row.id ?? ''),
    familyId: String(row.family_id ?? row.familyId ?? fallbackFamilyId),
    name: String(row.display_name ?? row.name ?? ''),
    roleLabel: String(row.role_label ?? row.roleLabel ?? ''),
    statusText: String(row.status_text ?? row.statusText ?? '함께 마음을 모으고 있어요'),
    sentCountThisWeek: Number(row.sent_count_this_week ?? row.sentCountThisWeek ?? 0),
    isNextTurn: Boolean(row.is_next_turn ?? row.isNextTurn ?? false),
  };
}

export interface SendFamilyLetterSyncInput {
  readonly idempotencyKey: string;
  readonly familyId: string;
  readonly senderName: string;
  readonly senderRoleLabel: string;
  readonly caption: string;
  readonly hasVoice: boolean;
  readonly voiceDurationSec?: number;
  readonly voiceUri?: string;
  readonly bundledPhotoIndex?: number;
  readonly localPhotoUri?: string;
  readonly createdAtMs?: number;
}

export interface SaveSundayInterviewSyncInput {
  readonly idempotencyKey: string;
  readonly familyId: string;
  readonly week: number;
  readonly chapterTitle: string;
  readonly question: string;
  readonly recordedDate: string;
  readonly durationSec: number;
  readonly rawTranscript: string;
}

export interface SavePolishedTranscriptSyncInput {
  readonly idempotencyKey: string;
  readonly familyId: string;
  readonly week: number;
  readonly editedTranscript: string;
}

export interface RecordPresenceSyncInput {
  readonly familyId: string;
  readonly actorRole: 'parent' | 'child';
  readonly eventType: 'viewed_photo' | 'played_voice' | 'recorded_story' | 'sent_heart' | 'replied_voice';
  readonly targetId: string;
}

export interface RecordParentReplySyncInput {
  readonly familyId: string;
  readonly kind: 'voice' | 'quick';
  readonly text: string;
  readonly durationSec?: number;
  readonly voiceUri?: string;
  readonly targetId: string;
}

export interface FamilySyncAdapter {
  readonly mode: GahwaDataMode;
  getSnapshot(): FamilySyncSnapshot;
  subscribe(listener: (snapshot: FamilySyncSnapshot) => void): () => void;
  sendFamilyLetter(input: SendFamilyLetterSyncInput): Promise<SyncOperationResult<FamilyLetterRecord>>;
  saveSundayInterview(input: SaveSundayInterviewSyncInput): Promise<SyncOperationResult<SundayInterviewRecord>>;
  savePolishedTranscript(input: SavePolishedTranscriptSyncInput): Promise<SyncOperationResult<SundayInterviewRecord>>;
  listFamilyMembers(familyId: string): Promise<readonly FamilyMemberRecord[]>;
  recordPresenceEvent(input: RecordPresenceSyncInput): Promise<PresenceEventRecord>;
  recordParentReply?(input: RecordParentReplySyncInput): Promise<ParentReplyRecord>;
  flushOutbox(nowMs?: number): Promise<OutboxFlushResult>;
  hydrateOutbox(): Promise<readonly SyncOutboxEntry[]>;
  getOutboxEntries(): readonly SyncOutboxEntry[];
  setOffline(offline: boolean): void;
  setElderAudioClarityPref(enabled: boolean): void;
  createFamilyRoom?(input: CreateFamilyRoomInput): Promise<FamilyRoomProfile>;
  updateShippingAddress?(shippingAddress: string): void;
  reissueInviteCode?(): string;
  enterDemoTourMode?(): void;
  exitDemoTourMode?(): void;
  attachMediaOutbox?(mediaBox: MediaOutbox, outboxScopeKey: string, sendMediaItem?: MediaOutboxSender): void;
}

function assertFamilyRlsGuard(auth: RlsAuthContext, targetFamilyId: string): void {
  if (!auth.userId || !auth.familyId) {
    throw new RlsGuardError('RLS guard: authenticated userId and familyId are required');
  }
  if (auth.familyId !== targetFamilyId) {
    throw new RlsGuardError(`RLS guard: family mismatch (${auth.familyId} !== ${targetFamilyId})`);
  }
}

function formatDurationKorean(sec: number): string {
  const safe = Math.max(1, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return m > 0 ? `${m}분 ${String(s).padStart(2, '0')}초` : `${s}초`;
}

function isPermanentSyncError(err: unknown): boolean {
  if (err instanceof RlsGuardError) {
    return true;
  }
  if (err && typeof err === 'object') {
    const status = (err as {status?: unknown}).status;
    if (typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      return true;
    }
    const code = (err as {code?: unknown}).code;
    if (typeof code === 'string' && (/^42501$/.test(code) || /^23/.test(code))) {
      return true;
    }
  }
  return false;
}

export interface FamilySyncAdapterOptions {
  readonly mode: GahwaDataMode;
  readonly client?: SupabaseClientLike;
  readonly auth?: RlsAuthContext;
  readonly now?: () => number;
  readonly offline?: boolean;
  readonly storage?: KeyValueStore;
  readonly storageKey?: string;
  readonly includeFourSeasonSeed?: boolean;
  readonly emptyDay0?: boolean;
}

const DEFAULT_OUTBOX_STORAGE_KEY = 'gahwa_family_sync_outbox_v1';

/**
 * MOCK <-> SUPABASE 단일 어댑터 코어 + 멱등성 미디어 아웃박스 통합 엔진.
 * - 상태 전이: queued -> uploading -> synced | failed (지수 백오프 재시도).
 * - idempotencyKey 중복 요청 시 재전송·중복 삽입을 원천 차단한다.
 * - 선택적 KeyValueStore 영속 저장·복원으로 프로세스 재시작 시에도 오프라인 대기열을 보존한다.
 */
export function createFamilySyncCore(options: FamilySyncAdapterOptions): FamilySyncAdapter {
  const now = options.now ?? (() => Date.now());
  const mode = options.mode;
  const auth: RlsAuthContext = options.auth ?? {userId: 'local-user-1', familyId: 'family-gahwa-1'};
  const storage = options.storage;
  const storageKey = options.storageKey ?? DEFAULT_OUTBOX_STORAGE_KEY;
  let offline = Boolean(options.offline);
  let elderAudioClarityPref = false;
  let latestParentReply: ParentReplyRecord | null = null;
  let hydrated = !storage;
  let attachedMediaOutbox: {box: MediaOutbox; tag: string; sendMediaItem?: MediaOutboxSender} | null = null;
  let familyMode: GahwaFamilyMode = options.emptyDay0 ? 'day0_empty' : 'demo_tour';
  let familyProfile: FamilyRoomProfile | null = null;
  let inviteSeq = 0;

  const letters: LivingFrameEntry[] = options.emptyDay0
    ? []
    : options.includeFourSeasonSeed
      ? [...FOUR_SEASON_FAMILY_LETTERS]
      : [...STAGE_A_LIVING_FRAME_ENTRIES];
  const letterTimestampById = new Map<string, number>();
  letters.forEach((item, idx) => {
    letterTimestampById.set(item.id, 1_700_000_000_000 - idx * 60_000);
  });
  const sundayArchive: SundayInterviewArchiveItem[] = options.emptyDay0
    ? []
    : options.includeFourSeasonSeed
      ? [...FOUR_SEASON_SUNDAY_ARCHIVE]
      : [...STAGE_A_SUNDAY_ARCHIVE];
  const members: FamilyMemberRecord[] = options.emptyDay0
    ? []
    : STAGE_A_FAMILY_RELAY.map(m => ({
        ...m,
        familyId: auth.familyId ?? 'family-gahwa-1',
      }));
  const presenceEvents: PresenceEventRecord[] = options.emptyDay0
    ? []
    : [
        {
          id: 'pres-seed-1',
          familyId: auth.familyId ?? 'family-gahwa-1',
          actorRole: 'parent',
          eventType: 'viewed_photo',
          targetId: STAGE_A_LIVING_FRAME_ENTRIES[0].id,
          createdAt: '2026-12-29T00:12:00Z',
        },
      ];

  const outboxMap = new Map<string, SyncOutboxEntry>();
  const committedKeys = new Map<string, unknown>();
  const listeners = new Set<(snapshot: FamilySyncSnapshot) => void>();

  const persistOutbox = async (): Promise<void> => {
    if (!storage) {
      return;
    }
    try {
      const pending = Array.from(outboxMap.values()).filter(e => e.state === 'queued' || e.state === 'uploading');
      if (pending.length === 0) {
        await storage.removeItem(storageKey);
      } else {
        await storage.setItem(storageKey, JSON.stringify(pending));
      }
    } catch {
      // 저장소 오류 격리
    }
  };

  const hydrateOutboxInternal = async (): Promise<readonly SyncOutboxEntry[]> => {
    if (!storage || hydrated) {
      return Array.from(outboxMap.values());
    }
    hydrated = true;
    try {
      const raw = await storage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (
              item &&
              typeof item === 'object' &&
              typeof item.idempotencyKey === 'string' &&
              typeof item.kind === 'string' &&
              !outboxMap.has(item.idempotencyKey)
            ) {
              outboxMap.set(item.idempotencyKey, {
                ...(item as SyncOutboxEntry),
                state: item.state === 'uploading' ? 'queued' : (item.state as OutboxSyncState),
              });
            }
          }
          emit();
        }
      }
    } catch {
      // 손상된 영속 캐시 무시
    }
    return Array.from(outboxMap.values());
  };

  const getSnapshot = (): FamilySyncSnapshot => ({
    mode,
    familyMode,
    familyProfile,
    letters: [...letters],
    sundayArchive: [...sundayArchive],
    members: [...members],
    presenceEvents: [...presenceEvents],
    latestParentReply,
    outbox: Array.from(outboxMap.values()),
    elderAudioClarityPref,
  });

  const emit = () => {
    const snap = getSnapshot();
    for (const listener of listeners) {
      listener(snap);
    }
  };

  const generateSixDigitCode = (seedLabel: string): string => {
    inviteSeq += 1;
    const hex = fnv1a32Hex(`${seedLabel}-${now()}-${inviteSeq}`);
    const num = parseInt(hex, 16) % 900000;
    return String(100000 + num);
  };

  const applyLocalLetter = (input: SendFamilyLetterSyncInput): FamilyLetterRecord => {
    const resolvedVoiceDurationSec = input.hasVoice ? Math.max(1, input.voiceDurationSec ?? 15) : 0;
    const resolvedVoiceUri = input.hasVoice
      ? input.voiceUri ?? STAGE_A_DEMO_VOICE_URI
      : undefined;
    const eventTs =
      typeof input.createdAtMs === 'number' && Number.isFinite(input.createdAtMs)
        ? input.createdAtMs
        : now();
    const rec: FamilyLetterRecord = {
      id: `letter-${input.idempotencyKey}`,
      idempotencyKey: input.idempotencyKey,
      familyId: input.familyId,
      senderName: input.senderName,
      senderRoleLabel: input.senderRoleLabel,
      caption: input.caption,
      hasVoice: input.hasVoice,
      voiceDurationSec: input.hasVoice ? resolvedVoiceDurationSec : 0,
      voiceUri: resolvedVoiceUri,
      localPhotoUri: input.localPhotoUri,
      createdAt: new Date(eventTs).toISOString(),
    };
    const alreadyInLetters = letters.some(l => l.id === rec.id);
    if (!alreadyInLetters) {
      const safeBundledIdx =
        typeof input.bundledPhotoIndex === 'number' && Number.isFinite(input.bundledPhotoIndex)
          ? Math.max(
              0,
              Math.min(STAGE_A_LIVING_FRAME_ENTRIES.length - 1, Math.trunc(input.bundledPhotoIndex)),
            )
          : 0;
      const resolvedPhoto =
        input.localPhotoUri && input.localPhotoUri.trim().length > 0
          ? {uri: input.localPhotoUri.trim()}
          : STAGE_A_LIVING_FRAME_ENTRIES[safeBundledIdx]?.photo ??
            STAGE_A_LIVING_FRAME_ENTRIES[0].photo;
      const nextEntry: LivingFrameEntry = {
        id: rec.id,
        senderName: input.senderName,
        senderRoleLabel: input.senderRoleLabel,
        relation: 'daughter',
        dateLabel: '방금 전',
        caption: input.caption,
        voiceTranscript: input.caption,
        voiceDurationSec: resolvedVoiceDurationSec,
        voiceUri: resolvedVoiceUri,
        thumbLabel: '방금 · 사진',
        photo: resolvedPhoto,
        photoAlt: `${input.senderName}님이 보낸 가족 사진`,
      };
      letterTimestampById.set(rec.id, eventTs);
      letters.unshift(nextEntry);
      // G-E09: 다자녀 동시 업로드 시 타임스탬프 내림차순 + 결정적 ID 정렬 일관성 보장
      letters.sort((a, b) => {
        const ta = letterTimestampById.get(a.id) ?? 0;
        const tb = letterTimestampById.get(b.id) ?? 0;
        if (tb !== ta) {
          return tb - ta;
        }
        return a.id.localeCompare(b.id);
      });
      if (familyMode === 'day0_empty') {
        familyMode = 'family_live';
      }
      const memberIdx = members.findIndex(m => m.name === input.senderName);
      if (memberIdx >= 0) {
        const cur = members[memberIdx];
        members[memberIdx] = {
          ...cur,
          sentCountThisWeek: cur.sentCountThisWeek + 1,
          statusText: '방금 새 사진 올림',
          isNextTurn: false,
        };
      } else {
        members.push({
          id: `m-${members.length + 1}`,
          familyId: input.familyId,
          name: input.senderName,
          roleLabel: input.senderRoleLabel,
          statusText: '방금 새 사진 올림',
          sentCountThisWeek: 1,
          isNextTurn: false,
        });
      }
    }
    return rec;
  };

  const applyLocalSunday = (input: SaveSundayInterviewSyncInput): SundayInterviewRecord => {
    const rec: SundayInterviewRecord = {
      id: `sunday-w${input.week}-${input.idempotencyKey}`,
      idempotencyKey: input.idempotencyKey,
      familyId: input.familyId,
      week: input.week,
      chapterTitle: input.chapterTitle,
      question: input.question,
      recordedDate: input.recordedDate,
      durationLabel: formatDurationKorean(input.durationSec),
      voiceDurationSec: input.durationSec,
      rawTranscript: input.rawTranscript,
      editedTranscript: input.rawTranscript,
      reviewedByChild: false,
    };
    const idx = sundayArchive.findIndex(item => item.week === input.week);
    const archiveItem: SundayInterviewArchiveItem = {
      week: rec.week,
      chapterTitle: rec.chapterTitle,
      question: rec.question,
      recordedDate: rec.recordedDate,
      durationLabel: rec.durationLabel,
      voiceDurationSec: rec.voiceDurationSec,
      rawTranscript: rec.rawTranscript,
      editedTranscript: rec.editedTranscript,
      reviewedByChild: false,
    };
    if (idx >= 0) {
      sundayArchive[idx] = archiveItem;
    } else {
      sundayArchive.unshift(archiveItem);
    }
    return rec;
  };

  const applyLocalPolish = (input: SavePolishedTranscriptSyncInput): SundayInterviewRecord => {
    const idx = sundayArchive.findIndex(item => item.week === input.week);
    const base = idx >= 0 ? sundayArchive[idx] : STAGE_A_SUNDAY_ARCHIVE[0];
    const updated: SundayInterviewArchiveItem = {
      ...base,
      week: input.week,
      editedTranscript: input.editedTranscript,
      reviewedByChild: true,
    };
    if (idx >= 0) {
      sundayArchive[idx] = updated;
    } else {
      sundayArchive.unshift(updated);
    }
    return {
      id: `sunday-polish-w${input.week}`,
      idempotencyKey: input.idempotencyKey,
      familyId: input.familyId,
      week: updated.week,
      chapterTitle: updated.chapterTitle,
      question: updated.question,
      recordedDate: updated.recordedDate,
      durationLabel: updated.durationLabel,
      voiceDurationSec: updated.voiceDurationSec,
      rawTranscript: updated.rawTranscript,
      editedTranscript: updated.editedTranscript,
      reviewedByChild: true,
    };
  };

  const executeRemote = async (entry: SyncOutboxEntry): Promise<unknown> => {
    if (offline) {
      const err = new Error('Network request failed (offline)');
      err.name = 'OfflineError';
      throw err;
    }
    if (mode === 'mock') {
      if (entry.kind === 'family_letter') {
        return applyLocalLetter(entry.payload as unknown as SendFamilyLetterSyncInput);
      }
      if (entry.kind === 'sunday_interview') {
        return applyLocalSunday(entry.payload as unknown as SaveSundayInterviewSyncInput);
      }
      return applyLocalPolish(entry.payload as unknown as SavePolishedTranscriptSyncInput);
    }

    // supabase mode: strict RLS guard + injected client only (zero production DB access)
    const client = options.client;
    if (!client) {
      throw new Error('Supabase mode requires an injected SupabaseClientLike instance');
    }
    const familyId = String(entry.payload.familyId ?? '');
    assertFamilyRlsGuard(auth, familyId);

    if (entry.kind === 'family_letter') {
      const input = entry.payload as unknown as SendFamilyLetterSyncInput;
      const res = await client.from<FamilyLetterRecord>('family_archive_letters').upsert(
        {
          idempotency_key: input.idempotencyKey,
          family_id: input.familyId,
          sender_name: input.senderName,
          sender_relation: input.senderRoleLabel,
          caption: input.caption,
          has_voice: input.hasVoice,
          voice_duration_sec: input.voiceDurationSec ?? null,
          photo_path: input.localPhotoUri ?? null,
        },
        {onConflict: 'family_id,idempotency_key'},
      );
      if (res.error) {
        throw res.error;
      }
      return applyLocalLetter(input);
    }

    if (entry.kind === 'sunday_interview') {
      const input = entry.payload as unknown as SaveSundayInterviewSyncInput;
      const res = await client.from<SundayInterviewRecord>('sunday_interviews').upsert(
        {
          idempotency_key: input.idempotencyKey,
          family_id: input.familyId,
          week: input.week,
          chapter_title: input.chapterTitle,
          question: input.question,
          recorded_date: input.recordedDate,
          duration_sec: input.durationSec,
          raw_transcript: input.rawTranscript,
          edited_transcript: input.rawTranscript,
          reviewed_by_child: false,
        },
        {onConflict: 'family_id,idempotency_key'},
      );
      if (res.error) {
        throw res.error;
      }
      return applyLocalSunday(input);
    }

    const polishInput = entry.payload as unknown as SavePolishedTranscriptSyncInput;
    const res = await client.from<SundayInterviewRecord>('sunday_interviews').update(
      {
        edited_transcript: polishInput.editedTranscript,
        reviewed_by_child: true,
        polish_idempotency_key: polishInput.idempotencyKey,
      },
      {family_id: polishInput.familyId, week: polishInput.week},
    );
    if (res.error) {
      throw res.error;
    }
    return applyLocalPolish(polishInput);
  };

  const enqueueAndAttempt = async <T>(
    idempotencyKey: string,
    kind: SyncOutboxKind,
    payload: Record<string, unknown>,
  ): Promise<SyncOperationResult<T>> => {
    await hydrateOutboxInternal();
    // 멱등성 보장: 이미 동기화된 키는 중복 전송·중복 적재 없이 기존 결과 반환
    if (committedKeys.has(idempotencyKey)) {
      const existingEntry = outboxMap.get(idempotencyKey);
      return {
        status: 'synced',
        idempotencyKey,
        record: committedKeys.get(idempotencyKey) as T,
        retryCount: existingEntry?.retryCount ?? 0,
      };
    }

    const ts = now();
    const existing = outboxMap.get(idempotencyKey);
    const queuedEntry: SyncOutboxEntry = existing ?? {
      idempotencyKey,
      kind,
      payload,
      state: 'queued',
      retryCount: 0,
      nextRetryAt: ts,
      createdAt: ts,
      updatedAt: ts,
    };

    outboxMap.set(idempotencyKey, {...queuedEntry, state: 'uploading', updatedAt: ts});
    emit();

    try {
      const record = (await executeRemote(queuedEntry)) as T;
      committedKeys.set(idempotencyKey, record);
      outboxMap.set(idempotencyKey, {
        ...queuedEntry,
        state: 'synced',
        updatedAt: now(),
      });
      await persistOutbox();
      emit();
      return {
        status: 'synced',
        idempotencyKey,
        record,
        retryCount: queuedEntry.retryCount,
      };
    } catch (err) {
      const permanent = isPermanentSyncError(err);
      const nextRetryCount = queuedEntry.retryCount + 1;
      const errMsg = err instanceof Error ? err.message : String((err as {message?: unknown})?.message ?? 'sync_error');

      if (permanent || nextRetryCount >= OUTBOX_MAX_ATTEMPTS) {
        outboxMap.set(idempotencyKey, {
          ...queuedEntry,
          state: 'failed',
          retryCount: nextRetryCount,
          lastError: errMsg,
          updatedAt: now(),
        });
        await persistOutbox();
        emit();
        return {
          status: 'failed',
          idempotencyKey,
          retryCount: nextRetryCount,
          error: errMsg,
        };
      }

      const backoff = outboxBackoffDelayMs(nextRetryCount);
      outboxMap.set(idempotencyKey, {
        ...queuedEntry,
        state: 'queued',
        retryCount: nextRetryCount,
        nextRetryAt: now() + backoff,
        lastError: errMsg,
        updatedAt: now(),
      });
      await persistOutbox();
      emit();
      return {
        status: 'queued',
        idempotencyKey,
        retryCount: nextRetryCount,
        error: errMsg,
      };
    }
  };

  return {
    mode,
    getSnapshot,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async sendFamilyLetter(input) {
      return enqueueAndAttempt<FamilyLetterRecord>(
        input.idempotencyKey,
        'family_letter',
        input as unknown as Record<string, unknown>,
      );
    },

    async saveSundayInterview(input) {
      return enqueueAndAttempt<SundayInterviewRecord>(
        input.idempotencyKey,
        'sunday_interview',
        input as unknown as Record<string, unknown>,
      );
    },

    async savePolishedTranscript(input) {
      return enqueueAndAttempt<SundayInterviewRecord>(
        input.idempotencyKey,
        'transcript_polish',
        input as unknown as Record<string, unknown>,
      );
    },

    async listFamilyMembers(familyId) {
      if (mode === 'supabase') {
        assertFamilyRlsGuard(auth, familyId);
        if (!options.client) {
          throw new Error('Supabase mode requires an injected SupabaseClientLike instance');
        }
        const res = await options.client.from<Record<string, unknown>>('family_members').select('*');
        if (res.error) {
          throw res.error;
        }
        return (res.data ?? []).map(row => mapFamilyMemberRow(row, familyId));
      }
      return [...members];
    },

    async recordPresenceEvent(input) {
      const rec: PresenceEventRecord = {
        id: `pres-${now()}-${presenceEvents.length + 1}`,
        familyId: input.familyId,
        actorRole: input.actorRole,
        eventType: input.eventType,
        targetId: input.targetId,
        createdAt: new Date(now()).toISOString(),
      };
      if (mode === 'supabase') {
        assertFamilyRlsGuard(auth, input.familyId);
        if (!options.client) {
          throw new Error('Supabase mode requires an injected SupabaseClientLike instance');
        }
        const res = await options.client.from<PresenceEventRecord>('presence_events').insert({
          family_id: input.familyId,
          actor_role: input.actorRole,
          event_type: input.eventType,
          target_id: input.targetId,
          created_at: rec.createdAt,
        });
        if (res.error) {
          throw res.error;
        }
      }
      presenceEvents.unshift(rec);
      emit();
      return rec;
    },

    async recordParentReply(input) {
      const tsIso = new Date(now()).toISOString();
      const rec: ParentReplyRecord = {
        id: `reply-${now()}-${presenceEvents.length + 1}`,
        familyId: input.familyId,
        kind: input.kind,
        text: input.text.trim() || '목소리 답장을 보냈어요',
        durationSec: input.durationSec,
        voiceUri: input.voiceUri,
        targetId: input.targetId,
        createdAt: tsIso,
      };
      latestParentReply = rec;
      presenceEvents.unshift({
        id: `pres-${now()}-${presenceEvents.length + 1}`,
        familyId: input.familyId,
        actorRole: 'parent',
        eventType: 'replied_voice',
        targetId: input.targetId,
        createdAt: tsIso,
      });
      emit();
      return rec;
    },

    async hydrateOutbox() {
      return hydrateOutboxInternal();
    },

    async flushOutbox(nowMs) {
      await hydrateOutboxInternal();
      const ts = nowMs ?? now();
      let synced = 0;
      let retried = 0;
      let failed = 0;

      for (const entry of Array.from(outboxMap.values())) {
        if (entry.state !== 'queued' || entry.nextRetryAt > ts) {
          continue;
        }
        const res = await enqueueAndAttempt(entry.idempotencyKey, entry.kind, entry.payload);
        if (res.status === 'synced') {
          synced += 1;
        } else if (res.status === 'failed') {
          failed += 1;
        } else {
          retried += 1;
        }
      }

      // 연결된 바이너리 MediaOutbox도 실제 업로더 콜백으로만 플러시한다.
      // 업로더가 주입되지 않은 경우(특히 supabase 모드) 절대 'sent'를 반환해 로컬 파일을 삭제하지 않고 'retry'로 보존한다.
      if (attachedMediaOutbox && !offline) {
        const sender: MediaOutboxSender =
          attachedMediaOutbox.sendMediaItem ??
          (async () => (mode === 'supabase' ? 'retry' : 'retry'));
        await attachedMediaOutbox.box.flush(attachedMediaOutbox.tag, sender);
      }

      const remaining = Array.from(outboxMap.values()).filter(e => e.state === 'queued').length;
      return {synced, retried, failed, remaining};
    },

    getOutboxEntries() {
      return Array.from(outboxMap.values());
    },

    setOffline(nextOffline: boolean) {
      offline = nextOffline;
    },

    setElderAudioClarityPref(enabled: boolean) {
      const next = Boolean(enabled);
      if (elderAudioClarityPref === next) {
        return;
      }
      elderAudioClarityPref = next;
      emit();
    },

    async createFamilyRoom(input: CreateFamilyRoomInput): Promise<FamilyRoomProfile> {
      const elderName = input.elderName.trim() || '어머니';
      const elderTitle = input.elderTitle.trim() || '어머니';
      const shippingAddress = (input.shippingAddress ?? '').trim();
      const familyName =
        elderName === elderTitle ? `${elderTitle} 가족` : `${elderName} ${elderTitle} 가족`;
      const ts = now();
      const familyId = `family-${fnv1a32Hex(`${familyName}-${ts}`)}`;
      const inviteCode = generateSixDigitCode(familyId);
      const profile: FamilyRoomProfile = {
        familyId,
        elderName,
        elderTitle,
        familyName,
        shippingAddress,
        inviteCode,
        inviteExpiresAtMs: ts + 72 * 60 * 60 * 1000,
        createdAtIso: new Date(ts).toISOString(),
      };
      familyProfile = profile;
      familyMode = 'family_live';
      letters.splice(0, letters.length);
      sundayArchive.splice(0, sundayArchive.length);
      presenceEvents.splice(0, presenceEvents.length);
      latestParentReply = null;
      members.splice(0, members.length, {
        id: 'm-creator-1',
        familyId,
        name: input.creatorName?.trim() || '자녀',
        roleLabel: input.creatorRoleLabel?.trim() || '가족 대표',
        statusText: '방금 가족 방을 열었어요',
        sentCountThisWeek: 0,
        isNextTurn: true,
      });
      emit();
      return profile;
    },

    updateShippingAddress(shippingAddress: string) {
      const clean = shippingAddress.trim();
      if (!familyProfile) {
        const ts = now();
        familyProfile = {
          familyId: auth.familyId ?? 'family-gahwa-1',
          elderName: '어머니',
          elderTitle: '어머니',
          familyName: '우리 집 가족',
          shippingAddress: clean,
          inviteCode: generateSixDigitCode('addr'),
          inviteExpiresAtMs: ts + 72 * 60 * 60 * 1000,
          createdAtIso: new Date(ts).toISOString(),
        };
      } else {
        familyProfile = {
          ...familyProfile,
          shippingAddress: clean,
        };
      }
      emit();
    },

    reissueInviteCode(): string {
      const ts = now();
      const nextCode = generateSixDigitCode('reissue');
      if (familyProfile) {
        familyProfile = {
          ...familyProfile,
          inviteCode: nextCode,
          inviteExpiresAtMs: ts + 72 * 60 * 60 * 1000,
        };
      }
      emit();
      return nextCode;
    },

    enterDemoTourMode() {
      familyMode = 'demo_tour';
      if (letters.length === 0) {
        letters.push(...FOUR_SEASON_FAMILY_LETTERS);
        letters.forEach((item, idx) => {
          letterTimestampById.set(item.id, 1_700_000_000_000 - idx * 60_000);
        });
      }
      if (sundayArchive.length === 0) {
        sundayArchive.push(...FOUR_SEASON_SUNDAY_ARCHIVE);
      }
      if (members.length === 0) {
        members.push(
          ...STAGE_A_FAMILY_RELAY.map(m => ({
            ...m,
            familyId: auth.familyId ?? 'family-gahwa-1',
          })),
        );
      }
      emit();
    },

    exitDemoTourMode() {
      familyMode = familyProfile ? 'family_live' : 'day0_empty';
      letters.splice(0, letters.length);
      sundayArchive.splice(0, sundayArchive.length);
      presenceEvents.splice(0, presenceEvents.length);
      latestParentReply = null;
      emit();
    },

    attachMediaOutbox(mediaBox: MediaOutbox, outboxScopeKey: string, sendMediaItem?: MediaOutboxSender) {
      attachedMediaOutbox = {box: mediaBox, tag: outboxScopeKey, sendMediaItem};
    },
  };
}
