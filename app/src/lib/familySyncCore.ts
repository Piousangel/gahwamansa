import {
  STAGE_A_FAMILY_RELAY,
  STAGE_A_LIVING_FRAME_ENTRIES,
  STAGE_A_SUNDAY_ARCHIVE,
  type LivingFrameEntry,
  type SundayInterviewArchiveItem,
} from '../data/stageADemoData';
import {
  OUTBOX_MAX_ATTEMPTS,
  outboxBackoffDelayMs,
  type MediaOutbox,
  type MediaOutboxItem,
} from './mediaOutbox';

export type GahwaDataMode = 'mock' | 'supabase';
export type OutboxSyncState = 'queued' | 'uploading' | 'synced' | 'failed';
export type SyncOutboxKind = 'family_letter' | 'sunday_interview' | 'transcript_polish';

export interface FamilyLetterRecord {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly familyId: string;
  readonly senderName: string;
  readonly senderRoleLabel: string;
  readonly caption: string;
  readonly hasVoice: boolean;
  readonly voiceDurationSec?: number;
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
  readonly eventType: 'viewed_photo' | 'played_voice' | 'recorded_story';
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
  readonly letters: readonly LivingFrameEntry[];
  readonly sundayArchive: readonly SundayInterviewArchiveItem[];
  readonly members: readonly FamilyMemberRecord[];
  readonly presenceEvents: readonly PresenceEventRecord[];
  readonly outbox: readonly SyncOutboxEntry[];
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
    table: 'family_letters' | 'sunday_interviews' | 'family_members' | 'presence_events',
  ): SupabaseTableQuery<T>;
}

export interface SendFamilyLetterSyncInput {
  readonly idempotencyKey: string;
  readonly familyId: string;
  readonly senderName: string;
  readonly senderRoleLabel: string;
  readonly caption: string;
  readonly hasVoice: boolean;
  readonly voiceDurationSec?: number;
  readonly localPhotoUri?: string;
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
  readonly eventType: 'viewed_photo' | 'played_voice' | 'recorded_story';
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
  flushOutbox(nowMs?: number): Promise<OutboxFlushResult>;
  getOutboxEntries(): readonly SyncOutboxEntry[];
  setOffline(offline: boolean): void;
  attachMediaOutbox?(mediaBox: MediaOutbox, outboxScopeKey: string): void;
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
}

/**
 * MOCK <-> SUPABASE 단일 어댑터 코어 + 멱등성 미디어 아웃박스 통합 엔진.
 * - 상태 전이: queued -> uploading -> synced | failed (지수 백오프 재시도).
 * - idempotencyKey 중복 요청 시 재전송·중복 삽입을 원천 차단한다.
 */
export function createFamilySyncCore(options: FamilySyncAdapterOptions): FamilySyncAdapter {
  const now = options.now ?? (() => Date.now());
  const mode = options.mode;
  const auth: RlsAuthContext = options.auth ?? {userId: 'local-user-1', familyId: 'family-gahwa-1'};
  let offline = Boolean(options.offline);
  let attachedMediaOutbox: {box: MediaOutbox; tag: string} | null = null;

  const letters: LivingFrameEntry[] = [...STAGE_A_LIVING_FRAME_ENTRIES];
  const sundayArchive: SundayInterviewArchiveItem[] = [...STAGE_A_SUNDAY_ARCHIVE];
  const members: FamilyMemberRecord[] = STAGE_A_FAMILY_RELAY.map(m => ({
    ...m,
    familyId: auth.familyId ?? 'family-gahwa-1',
  }));
  const presenceEvents: PresenceEventRecord[] = [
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

  const getSnapshot = (): FamilySyncSnapshot => ({
    mode,
    letters: [...letters],
    sundayArchive: [...sundayArchive],
    members: [...members],
    presenceEvents: [...presenceEvents],
    outbox: Array.from(outboxMap.values()),
  });

  const emit = () => {
    const snap = getSnapshot();
    for (const listener of listeners) {
      listener(snap);
    }
  };

  const applyLocalLetter = (input: SendFamilyLetterSyncInput): FamilyLetterRecord => {
    const rec: FamilyLetterRecord = {
      id: `letter-${input.idempotencyKey}`,
      idempotencyKey: input.idempotencyKey,
      familyId: input.familyId,
      senderName: input.senderName,
      senderRoleLabel: input.senderRoleLabel,
      caption: input.caption,
      hasVoice: input.hasVoice,
      voiceDurationSec: input.voiceDurationSec,
      localPhotoUri: input.localPhotoUri,
      createdAt: new Date(now()).toISOString(),
    };
    const alreadyInLetters = letters.some(l => l.id === rec.id);
    if (!alreadyInLetters) {
      letters.unshift({
        id: rec.id,
        senderName: input.senderName,
        senderRoleLabel: input.senderRoleLabel,
        relation: 'daughter',
        dateLabel: '방금 전',
        caption: input.caption,
        voiceTranscript: input.caption,
        voiceDurationSec: input.voiceDurationSec ?? 15,
        thumbLabel: '방금 · 사진',
        photo: STAGE_A_LIVING_FRAME_ENTRIES[0].photo,
        photoAlt: `${input.senderName}님이 보낸 가족 사진`,
      });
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
      const res = await client.from<FamilyLetterRecord>('family_letters').upsert(
        {
          idempotency_key: input.idempotencyKey,
          family_id: input.familyId,
          sender_name: input.senderName,
          sender_role: input.senderRoleLabel,
          caption: input.caption,
          has_voice: input.hasVoice,
          voice_duration_sec: input.voiceDurationSec ?? null,
        },
        {onConflict: 'idempotency_key'},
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
        {onConflict: 'idempotency_key'},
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
        const res = await options.client.from<FamilyMemberRecord>('family_members').select('*');
        if (res.error) {
          throw res.error;
        }
        return res.data ?? [];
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

    async flushOutbox(nowMs) {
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

      // 연결된 바이너리 MediaOutbox도 함께 플러시
      if (attachedMediaOutbox && !offline) {
        await attachedMediaOutbox.box.flush(attachedMediaOutbox.tag, async (_item: MediaOutboxItem) => 'sent');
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

    attachMediaOutbox(mediaBox: MediaOutbox, outboxScopeKey: string) {
      attachedMediaOutbox = {box: mediaBox, tag: outboxScopeKey};
    },
  };
}
