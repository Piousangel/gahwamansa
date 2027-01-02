/**
 * 가화만사성 v5.0 실사용 Supabase 가족 연동 브리지 (familySyncBridge).
 * - 기존 realApi.ts / Supabase 스테이징·프로덕션 호환 RPC(get_parent_latest_letter,
 *   uploadFamilyMedia, save_parent_voice_reply, get_child_voice_replies)와
 *   로컬 FamilySyncAdapter·오프라인 영속 큐(postcardQueue)를 하나로 잇는다.
 * - connectedFamilyId 존재 + 온라인 시 실서버 경로, 미연결 또는 오프라인 시 100% 우아한 로컬 폴백 +
 *   오프라인 큐 적재 및 온라인 복귀 시 flushPending 자동 전송을 보장한다.
 * - 어르신 화면에서 기술/오류 문구 0건, 상업 문구 0건을 유지한다.
 */
import {AppState} from 'react-native';
import {
  FAMILY_VOICE_MIME,
  VOICE_DURATION_MAX_MS,
  VOICE_DURATION_MIN_MS,
  type ParentLatestLetter,
  type ParentVoiceReply,
  type SaveParentVoiceReplyInput,
  type SaveParentVoiceReplyResult,
} from '../../api/contract/familyLetters';
import type {ParentFamily} from '../../api/contract/family';
import type {CheerKey} from '../../api/contract/cheers';
import type {UploadFamilyMediaInput} from '../../features/types';
import type {FamilySyncAdapter} from '../../lib/familySyncCore';
import {getSharedFamilySyncAdapter} from '../../lib/syncConfig';
import {
  createPostcardQueue,
  defaultQueueStorage,
  type FlushPostcardResult,
  type PostcardQueueStorage,
  type SendPostcardResult,
  type VoicePostcardDraft,
} from '../reminiscence/postcardQueue';
import {
  classifyRawErrorToEdgeCode,
  getEdgeDefenseGuide,
  type EdgeDefenseGuide,
  type GahwaEdgeErrorCode,
} from '../family-loop/edgeDefenseMatrix';
import {
  buildVoiceIdempotencyKey,
  createZeroLossVoiceQueue,
  type ZeroLossQueueSummary,
  type ZeroLossStorage,
} from '../family-loop/zeroLossVoiceQueue';

export type V5FamilySyncMode = 'supabase_live' | 'offline_queued' | 'local_fallback';

export interface V5FamilySyncApiLike {
  readonly parentFamilyList?: () => Promise<ParentFamily>;
  readonly getParentLatestLetter?: () => Promise<ParentLatestLetter>;
  readonly markFamilyLettersRead?: (ids: string[] | null) => Promise<number>;
  readonly uploadFamilyMedia?: (input: UploadFamilyMediaInput) => Promise<{path: string}>;
  readonly saveParentVoiceReply?: (
    input: SaveParentVoiceReplyInput,
  ) => Promise<SaveParentVoiceReplyResult>;
  readonly getChildVoiceReplies?: (days?: number) => Promise<ParentVoiceReply[]>;
  readonly getFamilyMediaUrl?: (path: string) => Promise<string | null>;
}

export interface V5FamilyConnectionState {
  readonly connectedFamilyId: string | null;
  readonly mode: V5FamilySyncMode;
  readonly isOnline: boolean;
  readonly pendingUploadCount: number;
}

export interface V5ArrivedFamilyLetter {
  readonly id: string;
  readonly senderName: string;
  readonly caption: string;
  readonly photoUrl?: string | null;
  readonly voiceUrl?: string | null;
  readonly voiceDurationSec?: number;
  readonly sentAtIso: string;
  readonly unread: boolean;
}

export interface V5CustomWordCard {
  readonly id: string;
  readonly word: string;
  readonly easyMeaning: string;
  readonly senderName?: string;
  readonly createdAtIso: string;
}

export interface V5FamilyArrivalBundle {
  readonly mode: V5FamilySyncMode;
  readonly connectedFamilyId: string | null;
  readonly hasNewArrival: boolean;
  readonly unreadCount: number;
  readonly arrivalBadgeText: string;
  readonly latestLetter: V5ArrivedFamilyLetter | null;
  readonly customWords: readonly V5CustomWordCard[];
  readonly syncedAtIso: string;
}

export type V5PostcardSyncStatus = 'synced' | 'queued_offline' | 'local_only';

export interface V5MemoryBookPostcardItem {
  readonly id: string;
  readonly promptId: string;
  readonly promptTitle: string;
  readonly audioUri: string;
  readonly durationSec: number;
  readonly recordedAtIso: string;
  readonly syncStatus: V5PostcardSyncStatus;
  readonly speakerLabel: string;
}

export interface UploadPostcardMeta {
  readonly promptTitle?: string;
  readonly sizeBytes?: number;
  readonly speakerLabel?: string;
}

export interface V5FamilySyncBridgeOptions {
  readonly connectedFamilyId?: string | null;
  readonly api?: V5FamilySyncApiLike | null;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly storage?: PostcardQueueStorage;
  readonly isOnline?: () => boolean;
  readonly now?: () => number;
}

export interface V5FamilySyncBridge {
  getConnectionState(): V5FamilyConnectionState;
  setConnectedFamilyId(familyId: string | null): void;
  fetchParentArrivals(): Promise<V5FamilyArrivalBundle>;
  markArrivalRead(letterIds?: string[] | null): Promise<void>;
  publishCustomWordCard(input: {
    readonly word: string;
    readonly easyMeaning: string;
    readonly senderName?: string;
  }): Promise<V5CustomWordCard>;
  listCustomWordCards(): Promise<readonly V5CustomWordCard[]>;
  uploadVoicePostcard(
    draft: VoicePostcardDraft,
    meta?: UploadPostcardMeta,
  ): Promise<SendPostcardResult>;
  flushPending(): Promise<FlushPostcardResult>;
  getZeroLossSummary(): Promise<ZeroLossQueueSummary>;
  getEdgeDefenseGuide(code: GahwaEdgeErrorCode): EdgeDefenseGuide;
  listMemoryBookTimeline(): Promise<readonly V5MemoryBookPostcardItem[]>;
  startArrivalPolling(options?: {readonly intervalMs?: number}): () => void;
  subscribe(listener: () => void): () => void;
}

const CUSTOM_WORDS_KEY = 'gahwa:v5:child_custom_words';
const TIMELINE_KEY = 'gahwa:v5:memory_book_timeline';
const LAST_ARRIVAL_KEY = 'gahwa:v5:last_family_arrival';
const DEFAULT_AUDIO_SIZE_BYTES = 48_000;

const CHEER_MESSAGE_MAP: Readonly<Record<string, string>> = {
  miss_you: '얼굴 보고 싶어서 따뜻한 사진과 목소리를 보냈어요',
  love_you: '언제나 사랑하고 감사한 마음을 담아 전해요',
  warm_day: '오늘 하루도 포근하고 따뜻하게 보내세요',
  thanks_always: '항상 건강하게 지내 주셔서 고마워요',
  peaceful_day: '오늘 하루도 편안하고 따뜻하게 쉬세요',
  meal_thought: '따끈한 식사 꼭 챙겨 드세요',
};

function messageTextForKey(key: CheerKey | string): string {
  return CHEER_MESSAGE_MAP[key] ?? '가족이 따뜻한 안부 소식을 보내왔어요';
}

function normalizeFamilyId(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function clampLegacyReplyDurationMs(durationSec: number): number {
  const ms = Math.round(Math.max(1, durationSec) * 1000);
  return Math.max(VOICE_DURATION_MIN_MS, Math.min(VOICE_DURATION_MAX_MS, ms));
}

export function createV5FamilySyncBridge(
  options: V5FamilySyncBridgeOptions = {},
): V5FamilySyncBridge {
  const storage = options.storage ?? defaultQueueStorage;
  const syncAdapter = options.syncAdapter ?? getSharedFamilySyncAdapter();
  const api = options.api ?? null;
  const checkOnline = options.isOnline ?? (() => true);
  const now = options.now ?? (() => Date.now());
  const queue = createPostcardQueue(storage);
  const zeroLossStorage: ZeroLossStorage = {
    getItem: key => storage.getItem(key),
    setItem: (key, value) => storage.setItem(key, value),
    removeItem: async key => {
      if (storage.removeItem) {
        await storage.removeItem(key);
      } else {
        await storage.setItem(key, '');
      }
    },
  };
  const zeroLossQueue = createZeroLossVoiceQueue({
    storage: zeroLossStorage,
    now,
    isOnline: checkOnline,
  });

  let explicitFamilyId: string | null | undefined =
    options.connectedFamilyId !== undefined ? normalizeFamilyId(options.connectedFamilyId) : undefined;
  let pendingUploadCount = 0;
  let lastUnreadCount = 0;
  const listeners = new Set<() => void>();

  const notify = () => {
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // 구독자 오류 격리
      }
    }
  };

  const resolveConnectedFamilyId = (): string | null => {
    if (explicitFamilyId !== undefined) {
      return explicitFamilyId;
    }
    return normalizeFamilyId(syncAdapter.getSnapshot().familyProfile?.familyId);
  };

  const resolveMode = (): V5FamilySyncMode => {
    const familyId = resolveConnectedFamilyId();
    if (!familyId) {
      return 'local_fallback';
    }
    return checkOnline() ? 'supabase_live' : 'offline_queued';
  };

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

  const readCustomWords = async (): Promise<V5CustomWordCard[]> => {
    const rawList = await readJsonArray<Record<string, unknown>>(CUSTOM_WORDS_KEY);
    return rawList
      .filter(item => item && typeof item.word === 'string' && typeof item.easyMeaning === 'string')
      .map((item, idx) => ({
        id:
          typeof item.id === 'string' && item.id.trim().length > 0
            ? item.id
            : `custom-word-${idx}-${String(item.word)}`,
        word: String(item.word).trim(),
        easyMeaning: String(item.easyMeaning).trim(),
        senderName:
          typeof item.senderName === 'string' && item.senderName.trim().length > 0
            ? item.senderName.trim()
            : undefined,
        createdAtIso:
          typeof item.createdAtIso === 'string'
            ? item.createdAtIso
            : new Date(now()).toISOString(),
      }));
  };

  const upsertTimelineItem = async (item: V5MemoryBookPostcardItem): Promise<void> => {
    const current = await readJsonArray<V5MemoryBookPostcardItem>(TIMELINE_KEY);
    const filtered = current.filter(existing => existing.id !== item.id);
    const next = [item, ...filtered].sort((a, b) =>
      b.recordedAtIso.localeCompare(a.recordedAtIso),
    );
    await writeJson(TIMELINE_KEY, next);
  };

  const promoteTimelineStatus = async (
    ids: readonly string[],
    nextStatus: V5PostcardSyncStatus,
  ): Promise<void> => {
    if (ids.length === 0) {
      return;
    }
    const idSet = new Set(ids);
    const current = await readJsonArray<V5MemoryBookPostcardItem>(TIMELINE_KEY);
    let changed = false;
    const updated = current.map(item => {
      if (idSet.has(item.id) && item.syncStatus !== nextStatus) {
        changed = true;
        return {...item, syncStatus: nextStatus};
      }
      return item;
    });
    if (changed) {
      await writeJson(TIMELINE_KEY, updated);
    }
  };

  const uploadToSupabase = async (
    draft: VoicePostcardDraft,
    sizeBytes: number = DEFAULT_AUDIO_SIZE_BYTES,
  ): Promise<void> => {
    if (!checkOnline()) {
      throw new Error('offline');
    }
    if (!api?.uploadFamilyMedia || !api?.saveParentVoiceReply) {
      return;
    }
    const uploaded = await api.uploadFamilyMedia({
      localUri: draft.audioUri,
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: Math.max(1024, Math.min(500_000, Math.round(sizeBytes))),
    });
    const saved = await api.saveParentVoiceReply({
      voicePath: uploaded.path,
      durationMs: clampLegacyReplyDurationMs(draft.durationSec),
    });
    if (!saved.ok && saved.reason !== 'feature_disabled') {
      throw new Error(`save_parent_voice_reply:${saved.reason}`);
    }
  };

  const buildLocalFallbackLetter = (): V5ArrivedFamilyLetter | null => {
    const snap = syncAdapter.getSnapshot();
    const latest = snap.letters[0];
    if (!latest) {
      return null;
    }
    const photoUrl =
      latest.photo && typeof latest.photo === 'object' && 'uri' in latest.photo
        ? String((latest.photo as {uri?: string}).uri ?? '')
        : null;
    return {
      id: latest.id,
      senderName: latest.senderName,
      caption: latest.caption,
      photoUrl: photoUrl || null,
      voiceUrl: latest.voiceUri ?? null,
      voiceDurationSec: latest.voiceDurationSec,
      sentAtIso: new Date(now()).toISOString(),
      unread: false,
    };
  };

  const fetchParentArrivals = async (): Promise<V5FamilyArrivalBundle> => {
    const familyId = resolveConnectedFamilyId();
    const mode = resolveMode();
    const customWords = await readCustomWords();
    const syncedAtIso = new Date(now()).toISOString();

    if (mode === 'supabase_live' && api?.getParentLatestLetter) {
      try {
        const res = await api.getParentLatestLetter();
        let latestLetter: V5ArrivedFamilyLetter | null = null;
        if (res.letter) {
          const [photoUrl, voiceUrl] = await Promise.all([
            res.letter.photoPath && api.getFamilyMediaUrl
              ? api.getFamilyMediaUrl(res.letter.photoPath).catch(() => null)
              : Promise.resolve(null),
            res.letter.voicePath && api.getFamilyMediaUrl
              ? api.getFamilyMediaUrl(res.letter.voicePath).catch(() => null)
              : Promise.resolve(null),
          ]);
          latestLetter = {
            id: res.letter.id,
            senderName: '우리 가족',
            caption: messageTextForKey(res.letter.messageKey),
            photoUrl,
            voiceUrl,
            voiceDurationSec: res.letter.voiceDurationMs
              ? Math.max(1, Math.round(res.letter.voiceDurationMs / 1000))
              : undefined,
            sentAtIso: res.letter.sentAt,
            unread: res.unreadCount > 0 || res.letter.readAt === null,
          };
        } else {
          latestLetter = buildLocalFallbackLetter();
        }
        const unreadCount = res.unreadCount + (customWords.length > 0 && res.unreadCount === 0 ? 1 : 0);
        lastUnreadCount = unreadCount;
        const bundle: V5FamilyArrivalBundle = {
          mode: 'supabase_live',
          connectedFamilyId: familyId,
          hasNewArrival: unreadCount > 0 || customWords.length > 0,
          unreadCount,
          arrivalBadgeText:
            unreadCount > 0
              ? '가족에게서 새 소식이 도착했어요'
              : '가족 소식이 가지런히 모여 있어요',
          latestLetter,
          customWords,
          syncedAtIso,
        };
        await writeJson(LAST_ARRIVAL_KEY, bundle).catch(() => {});
        return bundle;
      } catch {
        // 실서버 일시 오류 시 캐시 또는 로컬 폴백으로 부드럽게 전환
      }
    }

    // 미연결 또는 오프라인: 캐시된 도착 소식 또는 로컬 가족 스냅샷 사용
    let cachedLetter: V5ArrivedFamilyLetter | null = null;
    try {
      const cachedRaw = await storage.getItem(LAST_ARRIVAL_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as V5FamilyArrivalBundle;
        cachedLetter = cached.latestLetter ?? null;
      }
    } catch {
      // 캐시 파싱 오류 무시
    }

    const fallbackLetter = cachedLetter ?? buildLocalFallbackLetter();
    const effectiveUnread = customWords.length > 0 ? Math.max(1, lastUnreadCount) : 0;

    return {
      mode,
      connectedFamilyId: familyId,
      hasNewArrival: effectiveUnread > 0 || customWords.length > 0,
      unreadCount: effectiveUnread,
      arrivalBadgeText:
        customWords.length > 0
          ? '가족이 오늘의 낱말을 보내왔어요'
          : '오늘의 가족 이야기가 준비되어 있어요',
      latestLetter: fallbackLetter,
      customWords,
      syncedAtIso,
    };
  };

  const uploadVoicePostcard = async (
    draft: VoicePostcardDraft,
    meta: UploadPostcardMeta = {},
  ): Promise<SendPostcardResult> => {
    const familyId = resolveConnectedFamilyId();
    const promptTitle = meta.promptTitle ?? '오늘의 추억 목소리 엽서';
    const speakerLabel = meta.speakerLabel ?? '어르신 목소리';

    // 미연결(local_fallback): 네트워크 호출 0회로 로컬 타임라인에 안전 저장
    if (!familyId) {
      await upsertTimelineItem({
        id: draft.id,
        promptId: draft.promptId,
        promptTitle,
        audioUri: draft.audioUri,
        durationSec: draft.durationSec,
        recordedAtIso: draft.recordedAtIso,
        syncStatus: 'local_only',
        speakerLabel,
      });
      await syncAdapter
        .recordParentReply?.({
          familyId: 'local-family',
          kind: 'voice',
          text: promptTitle,
          durationSec: draft.durationSec,
          voiceUri: draft.audioUri,
          targetId: draft.promptId,
        })
        .catch(() => {});
      notify();
      return {status: 'sent', id: draft.id};
    }

    const sendResult = await queue.sendOrEnqueue(draft, item =>
      uploadToSupabase(item, meta.sizeBytes ?? DEFAULT_AUDIO_SIZE_BYTES),
    );
    // G-S6 0-유실 오프라인 목소리 큐(idempotencyKey + 영구 보존) 동기 기록
    const idempotencyKey = buildVoiceIdempotencyKey({
      id: draft.id,
      recordedAtIso: draft.recordedAtIso,
    });
    if (sendResult.status === 'queued_offline') {
      await zeroLossQueue
        .enqueue(
          {
            id: draft.id,
            promptId: draft.promptId,
            audioUri: draft.audioUri,
            durationSec: draft.durationSec,
            recordedAtIso: draft.recordedAtIso,
            idempotencyKey,
            speakerLabel,
          },
          async () => {
            throw new Error('offline');
          },
        )
        .catch(() => {});
    } else {
      await zeroLossQueue
        .enqueue(
          {
            id: draft.id,
            promptId: draft.promptId,
            audioUri: draft.audioUri,
            durationSec: draft.durationSec,
            recordedAtIso: draft.recordedAtIso,
            idempotencyKey,
            speakerLabel,
          },
          async () => {},
        )
        .catch(() => {});
    }
    const pending = await queue.listPending();
    pendingUploadCount = pending.length;

    const syncStatus: V5PostcardSyncStatus =
      sendResult.status === 'sent' ? 'synced' : 'queued_offline';
    await upsertTimelineItem({
      id: draft.id,
      promptId: draft.promptId,
      promptTitle,
      audioUri: draft.audioUri,
      durationSec: draft.durationSec,
      recordedAtIso: draft.recordedAtIso,
      syncStatus,
      speakerLabel,
    });
    await syncAdapter
      .recordParentReply?.({
        familyId,
        kind: 'voice',
        text: promptTitle,
        durationSec: draft.durationSec,
        voiceUri: draft.audioUri,
        targetId: draft.promptId,
      })
      .catch(() => {});

    notify();
    return sendResult;
  };

  const flushPending = async (): Promise<FlushPostcardResult> => {
    const familyId = resolveConnectedFamilyId();
    if (!familyId || !checkOnline()) {
      const pending = await queue.listPending();
      pendingUploadCount = pending.length;
      return {sentIds: [], remainingCount: pending.length};
    }
    const result = await queue.flushPending(item => uploadToSupabase(item));
    pendingUploadCount = result.remainingCount;
    if (result.sentIds.length > 0) {
      await zeroLossQueue
        .flush(async () => {}, {ignoreBackoff: true, includeManualRetry: true})
        .catch(() => {});
      await promoteTimelineStatus(result.sentIds, 'synced');
      notify();
    }
    return result;
  };

  const getZeroLossSummary = async (): Promise<ZeroLossQueueSummary> => {
    return zeroLossQueue.getSummary();
  };

  const resolveEdgeDefenseGuide = (code: GahwaEdgeErrorCode): EdgeDefenseGuide => {
    return getEdgeDefenseGuide(code);
  };

  const listMemoryBookTimeline = async (): Promise<readonly V5MemoryBookPostcardItem[]> => {
    const localItems = await readJsonArray<V5MemoryBookPostcardItem>(TIMELINE_KEY);
    const byId = new Map<string, V5MemoryBookPostcardItem>();
    for (const item of localItems) {
      byId.set(item.id, item);
    }

    if (resolveMode() === 'supabase_live' && api?.getChildVoiceReplies) {
      try {
        const remoteReplies = await api.getChildVoiceReplies(31);
        for (const reply of remoteReplies) {
          if (byId.has(reply.id)) {
            continue;
          }
          const signedUri =
            (api.getFamilyMediaUrl
              ? await api.getFamilyMediaUrl(reply.voicePath).catch(() => null)
              : null) ?? reply.voicePath;
          byId.set(reply.id, {
            id: reply.id,
            promptId: `reply-${reply.sessionDate}`,
            promptTitle: `${reply.parentTitle}의 목소리 엽서`,
            audioUri: signedUri,
            durationSec: Math.max(1, Math.round(reply.durationMs / 1000)),
            recordedAtIso: reply.sentAt,
            syncStatus: 'synced',
            speakerLabel: reply.parentTitle,
          });
        }
      } catch {
        // 원격 목록 조회 실패 시 로컬 타임라인 유지
      }
    }

    return Array.from(byId.values()).sort((a, b) =>
      b.recordedAtIso.localeCompare(a.recordedAtIso),
    );
  };

  const startArrivalPolling = (
    pollOptions: {readonly intervalMs?: number} = {},
  ): (() => void) => {
    const intervalMs = Math.max(5_000, pollOptions.intervalMs ?? 30_000);
    let stopped = false;

    const tick = () => {
      if (stopped) {
        return;
      }
      fetchParentArrivals()
        .then(() => notify())
        .catch(() => {});
      flushPending().catch(() => {});
    };

    const timer = setInterval(tick, intervalMs);
    if (typeof timer === 'object' && timer !== null && 'unref' in timer) {
      (timer as {unref?: () => void}).unref?.();
    }

    const appStateSub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        tick();
      }
    });

    return () => {
      stopped = true;
      clearInterval(timer);
      appStateSub?.remove?.();
    };
  };

  return {
    getConnectionState(): V5FamilyConnectionState {
      return {
        connectedFamilyId: resolveConnectedFamilyId(),
        mode: resolveMode(),
        isOnline: checkOnline(),
        pendingUploadCount,
      };
    },

    setConnectedFamilyId(familyId: string | null): void {
      explicitFamilyId = normalizeFamilyId(familyId);
      notify();
    },

    fetchParentArrivals,

    async markArrivalRead(letterIds: string[] | null = null): Promise<void> {
      lastUnreadCount = 0;
      if (resolveMode() === 'supabase_live' && api?.markFamilyLettersRead) {
        await api.markFamilyLettersRead(letterIds).catch(() => 0);
      }
      notify();
    },

    async publishCustomWordCard(input): Promise<V5CustomWordCard> {
      const word = input.word.trim();
      const easyMeaning = input.easyMeaning.trim();
      const card: V5CustomWordCard = {
        id: `custom-word-${now()}-${word}`,
        word,
        easyMeaning,
        ...(input.senderName?.trim() ? {senderName: input.senderName.trim()} : {}),
        createdAtIso: new Date(now()).toISOString(),
      };
      const existing = await readCustomWords();
      const deduped = existing.filter(item => item.word !== word);
      const next = [card, ...deduped];
      await writeJson(CUSTOM_WORDS_KEY, next);
      notify();
      return card;
    },

    listCustomWordCards: readCustomWords,
    uploadVoicePostcard,
    flushPending,
    getZeroLossSummary,
    getEdgeDefenseGuide: (code: GahwaEdgeErrorCode) =>
      resolveEdgeDefenseGuide(
        code ??
          classifyRawErrorToEdgeCode({
            kind: checkOnline() ? 'queue_retry_needed' : 'offline',
          }),
      ),
    listMemoryBookTimeline,
    startArrivalPolling,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

let sharedBridge: V5FamilySyncBridge | null = null;

export function getSharedV5FamilySyncBridge(
  options?: V5FamilySyncBridgeOptions,
): V5FamilySyncBridge {
  if (!sharedBridge) {
    sharedBridge = createV5FamilySyncBridge(options);
  }
  return sharedBridge;
}

export function resetSharedV5FamilySyncBridgeForTest(
  next?: V5FamilySyncBridge | null,
): void {
  sharedBridge = next ?? null;
}
