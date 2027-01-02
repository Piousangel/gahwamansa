/**
 * 가화만사성 v5.0 0-유실 오프라인 목소리 녹음 자동 재전송 큐 (zeroLossVoiceQueue).
 * - 지하철·시골 약신호·비행기 모드에서도 60초 목소리 엽서를 로컬 저장소에 안전 보관한다.
 * - 온라인 복귀 시 지수 백오프 + idempotencyKey 기반 중복 전송 0건으로 자동 업로드한다.
 * - 최대 자동 재시도 횟수를 넘겨도 녹음 파일을 절대 삭제하지 않고 '다시 보내기' 대기 상태로 영구 보존한다(음성 유실 0%).
 */

export const ZERO_LOSS_MAX_DURATION_SEC = 60;
export const MANUAL_RETRY_LABEL_KO = '다시 보내기';

export type VoiceQueueItemStatus =
  | 'queued'
  | 'uploading'
  | 'sent'
  | 'manual_retry_needed';

export interface ZeroLossStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface VoiceRecordingInput {
  readonly id: string;
  readonly promptId: string;
  readonly audioUri: string;
  readonly durationSec: number;
  readonly recordedAtIso: string;
  readonly idempotencyKey?: string;
  readonly speakerLabel?: string;
}

export interface QueuedVoiceRecord {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly promptId: string;
  readonly audioUri: string;
  readonly durationSec: number;
  readonly recordedAtIso: string;
  readonly speakerLabel: string;
  readonly status: VoiceQueueItemStatus;
  readonly attemptCount: number;
  readonly nextRetryAtMs: number | null;
  readonly lastAttemptAtMs: number | null;
  readonly manualRetryLabel: string | null;
  readonly preservedForever: true;
}

export interface VoiceUploadContext {
  readonly idempotencyKey: string;
  readonly attempt: number;
}

export type ZeroLossVoiceUploader = (
  record: QueuedVoiceRecord,
  context: VoiceUploadContext,
) => Promise<void>;

export interface BackoffPolicy {
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  readonly maxAutoRetries: number;
}

export const DEFAULT_VOICE_BACKOFF_POLICY: BackoffPolicy = {
  baseDelayMs: 2_000,
  maxDelayMs: 60_000,
  maxAutoRetries: 5,
} as const;

export interface ZeroLossQueueOptions {
  readonly storage?: ZeroLossStorage;
  readonly backoff?: Partial<BackoffPolicy>;
  readonly now?: () => number;
  readonly isOnline?: () => boolean;
}

export interface EnqueueVoiceResult {
  readonly outcome: 'sent' | 'queued_offline' | 'deduplicated_already_sent' | 'already_queued';
  readonly record: QueuedVoiceRecord;
}

export interface FlushQueueOptions {
  readonly nowMs?: number;
  readonly ignoreBackoff?: boolean;
  readonly includeManualRetry?: boolean;
}

export interface FlushVoiceQueueResult {
  readonly sentIds: readonly string[];
  readonly skippedBackoffIds: readonly string[];
  readonly movedToManualRetryIds: readonly string[];
  readonly deduplicatedIds: readonly string[];
  readonly preservedCount: number;
}

export interface ZeroLossQueueSummary {
  readonly queuedCount: number;
  readonly manualRetryCount: number;
  readonly sentCount: number;
  readonly totalPreservedCount: number;
  readonly bannerMessageKo: string;
}

const ITEMS_KEY = 'gahwa:v5:family_loop:zero_loss_items';
const SENT_KEYS_KEY = 'gahwa:v5:family_loop:zero_loss_sent_keys';

export function createMemoryZeroLossStorage(): ZeroLossStorage {
  const store = new Map<string, string>();
  return {
    async getItem(key: string): Promise<string | null> {
      return store.get(key) ?? null;
    },
    async setItem(key: string, value: string): Promise<void> {
      store.set(key, value);
    },
    async removeItem(key: string): Promise<void> {
      store.delete(key);
    },
  };
}

export function clampVoiceDurationSec(durationSec: number): number {
  if (!Number.isFinite(durationSec)) {
    return 0;
  }
  return Math.max(0, Math.min(ZERO_LOSS_MAX_DURATION_SEC, Math.floor(durationSec)));
}

export function buildVoiceIdempotencyKey(input: {
  readonly id: string;
  readonly recordedAtIso: string;
  readonly idempotencyKey?: string;
}): string {
  const explicit = input.idempotencyKey?.trim();
  if (explicit) {
    return explicit;
  }
  return `voice:${input.id.trim()}:${input.recordedAtIso.trim()}`;
}

export function computeExponentialBackoffMs(
  attemptCount: number,
  policy: BackoffPolicy = DEFAULT_VOICE_BACKOFF_POLICY,
): number {
  const normalizedAttempt = Math.max(1, Math.floor(attemptCount));
  const raw = policy.baseDelayMs * Math.pow(2, normalizedAttempt - 1);
  return Math.min(policy.maxDelayMs, raw);
}

export interface ZeroLossVoiceQueue {
  enqueue(
    input: VoiceRecordingInput,
    uploader?: ZeroLossVoiceUploader,
  ): Promise<EnqueueVoiceResult>;
  flush(
    uploader: ZeroLossVoiceUploader,
    options?: FlushQueueOptions,
  ): Promise<FlushVoiceQueueResult>;
  handleNetworkRestored(
    uploader: ZeroLossVoiceUploader,
    nowMs?: number,
  ): Promise<FlushVoiceQueueResult>;
  retryManualItem(
    id: string,
    uploader: ZeroLossVoiceUploader,
    nowMs?: number,
  ): Promise<FlushVoiceQueueResult>;
  listPreserved(): Promise<readonly QueuedVoiceRecord[]>;
  listManualRetryItems(): Promise<readonly QueuedVoiceRecord[]>;
  getSummary(): Promise<ZeroLossQueueSummary>;
}

export function createZeroLossVoiceQueue(
  options: ZeroLossQueueOptions = {},
): ZeroLossVoiceQueue {
  const storage = options.storage ?? createMemoryZeroLossStorage();
  const now = options.now ?? (() => Date.now());
  const checkOnline = options.isOnline ?? (() => true);
  const backoff: BackoffPolicy = {
    baseDelayMs: options.backoff?.baseDelayMs ?? DEFAULT_VOICE_BACKOFF_POLICY.baseDelayMs,
    maxDelayMs: options.backoff?.maxDelayMs ?? DEFAULT_VOICE_BACKOFF_POLICY.maxDelayMs,
    maxAutoRetries: Math.max(
      1,
      options.backoff?.maxAutoRetries ?? DEFAULT_VOICE_BACKOFF_POLICY.maxAutoRetries,
    ),
  };

  const inFlightKeys = new Set<string>();

  const readItems = async (): Promise<QueuedVoiceRecord[]> => {
    try {
      const raw = await storage.getItem(ITEMS_KEY);
      if (!raw) {
        return [];
      }
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as QueuedVoiceRecord[]) : [];
    } catch {
      return [];
    }
  };

  const writeItems = async (items: readonly QueuedVoiceRecord[]): Promise<void> => {
    await storage.setItem(ITEMS_KEY, JSON.stringify(items));
  };

  const readSentKeys = async (): Promise<Set<string>> => {
    try {
      const raw = await storage.getItem(SENT_KEYS_KEY);
      if (!raw) {
        return new Set<string>();
      }
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? new Set<string>(parsed.filter((v): v is string => typeof v === 'string'))
        : new Set<string>();
    } catch {
      return new Set<string>();
    }
  };

  const writeSentKeys = async (keys: Set<string>): Promise<void> => {
    await storage.setItem(SENT_KEYS_KEY, JSON.stringify(Array.from(keys)));
  };

  const toRecord = (input: VoiceRecordingInput): QueuedVoiceRecord => ({
    id: input.id.trim(),
    idempotencyKey: buildVoiceIdempotencyKey(input),
    promptId: input.promptId.trim(),
    audioUri: input.audioUri.trim(),
    durationSec: clampVoiceDurationSec(input.durationSec),
    recordedAtIso: input.recordedAtIso,
    speakerLabel: input.speakerLabel?.trim() || '어르신 목소리',
    status: 'queued',
    attemptCount: 0,
    nextRetryAtMs: null,
    lastAttemptAtMs: null,
    manualRetryLabel: null,
    preservedForever: true,
  });

  const attemptUploadOne = async (
    item: QueuedVoiceRecord,
    uploader: ZeroLossVoiceUploader,
    nowMs: number,
    sentKeys: Set<string>,
  ): Promise<{
    readonly result: 'sent' | 'deduplicated' | 'retry_scheduled' | 'manual_retry_needed' | 'in_flight';
    readonly nextItem: QueuedVoiceRecord;
  }> => {
    if (sentKeys.has(item.idempotencyKey)) {
      return {
        result: 'deduplicated',
        nextItem: {
          ...item,
          status: 'sent',
          nextRetryAtMs: null,
          manualRetryLabel: null,
        },
      };
    }

    if (inFlightKeys.has(item.idempotencyKey)) {
      return {result: 'in_flight', nextItem: item};
    }

    inFlightKeys.add(item.idempotencyKey);
    const nextAttempt = item.attemptCount + 1;
    try {
      await uploader(
        {...item, status: 'uploading', attemptCount: nextAttempt},
        {idempotencyKey: item.idempotencyKey, attempt: nextAttempt},
      );
      sentKeys.add(item.idempotencyKey);
      return {
        result: 'sent',
        nextItem: {
          ...item,
          status: 'sent',
          attemptCount: nextAttempt,
          lastAttemptAtMs: nowMs,
          nextRetryAtMs: null,
          manualRetryLabel: null,
        },
      };
    } catch {
      // 최대 자동 재시도를 초과해도 절대 삭제하지 않고 '다시 보내기' 대기 상태로 영구 보존
      if (nextAttempt >= backoff.maxAutoRetries) {
        return {
          result: 'manual_retry_needed',
          nextItem: {
            ...item,
            status: 'manual_retry_needed',
            attemptCount: nextAttempt,
            lastAttemptAtMs: nowMs,
            nextRetryAtMs: null,
            manualRetryLabel: MANUAL_RETRY_LABEL_KO,
          },
        };
      }
      const delayMs = computeExponentialBackoffMs(nextAttempt, backoff);
      return {
        result: 'retry_scheduled',
        nextItem: {
          ...item,
          status: 'queued',
          attemptCount: nextAttempt,
          lastAttemptAtMs: nowMs,
          nextRetryAtMs: nowMs + delayMs,
          manualRetryLabel: null,
        },
      };
    } finally {
      inFlightKeys.delete(item.idempotencyKey);
    }
  };

  const enqueue = async (
    input: VoiceRecordingInput,
    uploader?: ZeroLossVoiceUploader,
  ): Promise<EnqueueVoiceResult> => {
    const candidate = toRecord(input);
    const sentKeys = await readSentKeys();
    if (sentKeys.has(candidate.idempotencyKey)) {
      return {
        outcome: 'deduplicated_already_sent',
        record: {...candidate, status: 'sent'},
      };
    }

    const items = await readItems();
    const existing = items.find(
      item =>
        item.id === candidate.id || item.idempotencyKey === candidate.idempotencyKey,
    );
    if (existing) {
      return {outcome: 'already_queued', record: existing};
    }

    // 전송 전 먼저 영속 저장하여 앱 종료·네트워크 단절에도 유실 0% 보장
    const storedItems = [...items, candidate];
    await writeItems(storedItems);

    if (!uploader || !checkOnline()) {
      return {outcome: 'queued_offline', record: candidate};
    }

    const nowMs = now();
    const attempt = await attemptUploadOne(candidate, uploader, nowMs, sentKeys);
    if (attempt.result === 'sent' || attempt.result === 'deduplicated') {
      await writeSentKeys(sentKeys);
      const remaining = (await readItems()).filter(
        item => item.idempotencyKey !== candidate.idempotencyKey,
      );
      await writeItems(remaining);
      return {
        outcome: attempt.result === 'sent' ? 'sent' : 'deduplicated_already_sent',
        record: attempt.nextItem,
      };
    }

    const updated = (await readItems()).map(item =>
      item.idempotencyKey === candidate.idempotencyKey ? attempt.nextItem : item,
    );
    await writeItems(updated);
    return {outcome: 'queued_offline', record: attempt.nextItem};
  };

  const flush = async (
    uploader: ZeroLossVoiceUploader,
    flushOptions: FlushQueueOptions = {},
  ): Promise<FlushVoiceQueueResult> => {
    const items = await readItems();
    if (items.length === 0) {
      return {
        sentIds: [],
        skippedBackoffIds: [],
        movedToManualRetryIds: [],
        deduplicatedIds: [],
        preservedCount: 0,
      };
    }

    if (!checkOnline()) {
      return {
        sentIds: [],
        skippedBackoffIds: items.map(item => item.id),
        movedToManualRetryIds: [],
        deduplicatedIds: [],
        preservedCount: items.length,
      };
    }

    const nowMs = flushOptions.nowMs ?? now();
    const sentKeys = await readSentKeys();
    const sentIds: string[] = [];
    const skippedBackoffIds: string[] = [];
    const movedToManualRetryIds: string[] = [];
    const deduplicatedIds: string[] = [];
    const preserved: QueuedVoiceRecord[] = [];

    for (const item of items) {
      if (sentKeys.has(item.idempotencyKey)) {
        deduplicatedIds.push(item.id);
        continue;
      }

      if (item.status === 'manual_retry_needed' && !flushOptions.includeManualRetry) {
        preserved.push(item);
        continue;
      }

      if (
        !flushOptions.ignoreBackoff &&
        item.nextRetryAtMs !== null &&
        item.nextRetryAtMs > nowMs
      ) {
        skippedBackoffIds.push(item.id);
        preserved.push(item);
        continue;
      }

      const targetItem: QueuedVoiceRecord =
        item.status === 'manual_retry_needed' && flushOptions.includeManualRetry
          ? {...item, status: 'queued', attemptCount: 0, nextRetryAtMs: null, manualRetryLabel: null}
          : item;

      const attempt = await attemptUploadOne(targetItem, uploader, nowMs, sentKeys);
      if (attempt.result === 'sent') {
        sentIds.push(item.id);
      } else if (attempt.result === 'deduplicated') {
        deduplicatedIds.push(item.id);
      } else if (attempt.result === 'manual_retry_needed') {
        movedToManualRetryIds.push(item.id);
        preserved.push(attempt.nextItem);
      } else {
        preserved.push(attempt.nextItem);
      }
    }

    await writeSentKeys(sentKeys);
    await writeItems(preserved);

    return {
      sentIds,
      skippedBackoffIds,
      movedToManualRetryIds,
      deduplicatedIds,
      preservedCount: preserved.length,
    };
  };

  const handleNetworkRestored = async (
    uploader: ZeroLossVoiceUploader,
    nowMs?: number,
  ): Promise<FlushVoiceQueueResult> =>
    flush(uploader, {
      nowMs: nowMs ?? now(),
      ignoreBackoff: true,
      includeManualRetry: false,
    });

  const retryManualItem = async (
    id: string,
    uploader: ZeroLossVoiceUploader,
    nowMs?: number,
  ): Promise<FlushVoiceQueueResult> => {
    const items = await readItems();
    const target = items.find(item => item.id === id);
    if (!target) {
      return {
        sentIds: [],
        skippedBackoffIds: [],
        movedToManualRetryIds: [],
        deduplicatedIds: [],
        preservedCount: items.length,
      };
    }

    // 수동 '다시 보내기' 탭 시 재시도 카운트만 초기화하되 idempotencyKey와 audioUri는 그대로 보존
    const resetItems = items.map(item =>
      item.id === id
        ? {
            ...item,
            status: 'queued' as const,
            attemptCount: 0,
            nextRetryAtMs: null,
            manualRetryLabel: null,
          }
        : item,
    );
    await writeItems(resetItems);

    const effectiveNow = nowMs ?? now();
    const sentKeys = await readSentKeys();
    const refreshed = await readItems();
    const sentIds: string[] = [];
    const movedToManualRetryIds: string[] = [];
    const deduplicatedIds: string[] = [];
    const preserved: QueuedVoiceRecord[] = [];

    for (const item of refreshed) {
      if (item.id !== id) {
        preserved.push(item);
        continue;
      }
      if (!checkOnline()) {
        preserved.push(item);
        continue;
      }
      const attempt = await attemptUploadOne(item, uploader, effectiveNow, sentKeys);
      if (attempt.result === 'sent') {
        sentIds.push(item.id);
      } else if (attempt.result === 'deduplicated') {
        deduplicatedIds.push(item.id);
      } else if (attempt.result === 'manual_retry_needed') {
        movedToManualRetryIds.push(item.id);
        preserved.push(attempt.nextItem);
      } else {
        preserved.push(attempt.nextItem);
      }
    }

    await writeSentKeys(sentKeys);
    await writeItems(preserved);

    return {
      sentIds,
      skippedBackoffIds: [],
      movedToManualRetryIds,
      deduplicatedIds,
      preservedCount: preserved.length,
    };
  };

  const listPreserved = async (): Promise<readonly QueuedVoiceRecord[]> => readItems();

  const listManualRetryItems = async (): Promise<readonly QueuedVoiceRecord[]> => {
    const items = await readItems();
    return items.filter(item => item.status === 'manual_retry_needed');
  };

  const getSummary = async (): Promise<ZeroLossQueueSummary> => {
    const items = await readItems();
    const sentKeys = await readSentKeys();
    const queuedCount = items.filter(
      item => item.status === 'queued' || item.status === 'uploading',
    ).length;
    const manualRetryCount = items.filter(
      item => item.status === 'manual_retry_needed',
    ).length;

    let bannerMessageKo = '보관 중인 목소리 엽서가 모두 가족에게 잘 전해졌어요.';
    if (manualRetryCount > 0) {
      bannerMessageKo = `잠시 멈춘 목소리 ${manualRetryCount}통을 안전하게 보관하고 있어요. 다시 보내기를 눌러 전해 보세요.`;
    } else if (queuedCount > 0) {
      bannerMessageKo = `목소리 엽서 ${queuedCount}통을 안전하게 보관하고 있어요. 연결되면 알아서 전해드릴게요.`;
    }

    return {
      queuedCount,
      manualRetryCount,
      sentCount: sentKeys.size,
      totalPreservedCount: items.length,
      bannerMessageKo,
    };
  };

  return {
    enqueue,
    flush,
    handleNetworkRestored,
    retryManualItem,
    listPreserved,
    listManualRetryItems,
    getSummary,
  };
}
