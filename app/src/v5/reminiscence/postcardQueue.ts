/**
 * 가화만사성 v5.0 60초 목소리 엽서 초안 복구 & 오프라인 영속 큐.
 * - 하드 상한 60초(POSTCARD_MAX_DURATION_SEC = 60), AAC-LC (.m4a) 표준.
 * - 전화/화면꺼짐/백그라운드 중단 시 녹음 초안을 영속 저장해 유실 0건을 보장한다.
 * - 오프라인 전송 실패 시 영속 큐에 저장하고 재연결 flush 시 ID 기준 멱등 전송(중복 엽서 0건)을 보장한다.
 */
import {defaultStore} from '../../lib/kvStore';

export const POSTCARD_MAX_DURATION_SEC = 60;

export interface VoicePostcardDraft {
  readonly id: string;
  readonly promptId: string;
  readonly audioUri: string;
  readonly durationSec: number;
  readonly recordedAtIso: string;
  readonly interruptedRecovery?: boolean;
}

export interface PostcardQueueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export type PostcardUploader = (draft: VoicePostcardDraft) => Promise<void>;

export interface SendPostcardResult {
  readonly status: 'sent' | 'queued_offline';
  readonly id: string;
}

export interface FlushPostcardResult {
  readonly sentIds: readonly string[];
  readonly remainingCount: number;
}

const QUEUE_KEY = 'gahwa:v5:voice_postcard_queue';
const SENT_IDS_KEY = 'gahwa:v5:voice_postcard_sent_ids';
const DRAFT_KEY = 'gahwa:v5:voice_postcard_draft';

export const defaultQueueStorage: PostcardQueueStorage = {
  getItem: key => defaultStore().getItem(key),
  setItem: (key, value) => defaultStore().setItem(key, value),
  removeItem: key => defaultStore().removeItem(key),
};

export function createMemoryQueueStorage(): PostcardQueueStorage {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}

export function clampPostcardDurationSec(sec: number): number {
  if (!Number.isFinite(sec)) {
    return 0;
  }
  return Math.max(0, Math.min(POSTCARD_MAX_DURATION_SEC, Math.floor(sec)));
}

export function createPostcardQueue(storage: PostcardQueueStorage = defaultQueueStorage) {
  const readJsonArray = async <T>(key: string): Promise<T[]> => {
    try {
      const raw = await storage.getItem(key);
      if (!raw) {
        return [];
      }
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  };

  const writeJson = async (key: string, value: unknown): Promise<void> => {
    await storage.setItem(key, JSON.stringify(value));
  };

  const readSentSet = async (): Promise<Set<string>> => {
    const ids = await readJsonArray<string>(SENT_IDS_KEY);
    return new Set(ids);
  };

  const recordSentId = async (id: string): Promise<void> => {
    const set = await readSentSet();
    set.add(id);
    await writeJson(SENT_IDS_KEY, Array.from(set));
  };

  return {
    async saveDraft(draft: VoicePostcardDraft): Promise<VoicePostcardDraft> {
      const normalized: VoicePostcardDraft = {
        ...draft,
        durationSec: clampPostcardDurationSec(draft.durationSec),
      };
      await writeJson(DRAFT_KEY, normalized);
      return normalized;
    },

    async loadDraft(): Promise<VoicePostcardDraft | null> {
      try {
        const raw = await storage.getItem(DRAFT_KEY);
        if (!raw) {
          return null;
        }
        return JSON.parse(raw) as VoicePostcardDraft;
      } catch {
        return null;
      }
    },

    async clearDraft(): Promise<void> {
      await storage.removeItem(DRAFT_KEY);
    },

    async listPending(): Promise<VoicePostcardDraft[]> {
      return readJsonArray<VoicePostcardDraft>(QUEUE_KEY);
    },

    async sendOrEnqueue(
      draft: VoicePostcardDraft,
      uploader: PostcardUploader,
    ): Promise<SendPostcardResult> {
      const normalized: VoicePostcardDraft = {
        ...draft,
        durationSec: clampPostcardDurationSec(draft.durationSec),
      };
      const sentSet = await readSentSet();
      if (sentSet.has(normalized.id)) {
        return {status: 'sent', id: normalized.id};
      }

      try {
        await uploader(normalized);
        await recordSentId(normalized.id);
        const pending = (await readJsonArray<VoicePostcardDraft>(QUEUE_KEY)).filter(
          item => item.id !== normalized.id,
        );
        await writeJson(QUEUE_KEY, pending);
        await storage.removeItem(DRAFT_KEY);
        return {status: 'sent', id: normalized.id};
      } catch {
        const pending = await readJsonArray<VoicePostcardDraft>(QUEUE_KEY);
        if (!pending.some(item => item.id === normalized.id)) {
          pending.push(normalized);
          await writeJson(QUEUE_KEY, pending);
        }
        return {status: 'queued_offline', id: normalized.id};
      }
    },

    async flushPending(uploader: PostcardUploader): Promise<FlushPostcardResult> {
      const pending = await readJsonArray<VoicePostcardDraft>(QUEUE_KEY);
      if (pending.length === 0) {
        return {sentIds: [], remainingCount: 0};
      }
      const sentSet = await readSentSet();
      const sentIds: string[] = [];
      const remaining: VoicePostcardDraft[] = [];

      for (const item of pending) {
        if (sentSet.has(item.id)) {
          continue;
        }
        try {
          await uploader(item);
          sentSet.add(item.id);
          sentIds.push(item.id);
        } catch {
          remaining.push(item);
        }
      }

      await writeJson(SENT_IDS_KEY, Array.from(sentSet));
      await writeJson(QUEUE_KEY, remaining);
      return {sentIds, remainingCount: remaining.length};
    },
  };
}
