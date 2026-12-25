// B안 Phase B3-1: 오프라인 미디어 전송 대기열(React 를 모른다 — lib 규칙).
// - 계정별 기기 기억값(accountStore MEDIA_OUTBOX_KEY + tag)으로 격리한다.
// - 로그아웃·계정 삭제 시 clearMediaOutbox(tag) → clearAccountKeys(accountStore)로 대기 로컬 임시 파일과 큐를 100% 즉시 파기한다.
// - H-2: 태그별 AsyncStorage read-modify-write 직렬화 뮤텍스 + 태그별 in-flight flush 단일화 + 전송 완료 후 최신 상태 재읽기 원자 갱신.
// - M-3: OUTBOX_MAX_ATTEMPTS(8) 상한, 4xx/도메인 영구 오류 vs 5xx/429/오프라인 분류기, kind별 필수 필드·MIME·용량 검증, 사진+음성 다중 첨부 및 일괄 파일 파기.
import {isCheerKey, type CheerKey} from '../api/contract/cheers';
import {
  FAMILY_PHOTO_MIME,
  FAMILY_VOICE_MIME,
  isFamilyMediaMime,
  isMediaSizeOk,
  isUuid,
  isVoiceDurationMs,
  type FamilyMediaMime,
} from '../api/contract/familyLetters';
import {accountKey, MEDIA_OUTBOX_KEY} from './accountStore';
import {defaultStore, type KeyValueStore} from './kvStore';
import {uuidV4} from './uuid';
import {deleteLocalMediaFile} from '../native/mediaCache';

export const OUTBOX_BACKOFF_MS = [5_000, 30_000, 120_000] as const;
export const OUTBOX_TTL_MS = 24 * 60 * 60 * 1000;
export const OUTBOX_MAX_ATTEMPTS = 8;

export type MediaOutboxKind = 'parent_voice' | 'child_letter';

export type MediaOutboxItem = {
  requestId: string;
  kind: MediaOutboxKind;
  localUri: string;
  mimeType: FamilyMediaMime;
  sizeBytes: number;
  durationMs?: number;
  captionKey?: CheerKey;
  targetParentId?: string;
  secondaryLocalUri?: string;
  secondaryMimeType?: FamilyMediaMime;
  secondarySizeBytes?: number;
  createdAt: number;
  attempts: number;
  nextRetryAt: number;
};

export type EnqueueMediaOutboxInput = {
  requestId?: string;
  kind: MediaOutboxKind;
  localUri: string;
  mimeType: FamilyMediaMime;
  sizeBytes: number;
  durationMs?: number;
  captionKey?: CheerKey;
  targetParentId?: string;
  secondaryLocalUri?: string;
  secondaryMimeType?: FamilyMediaMime;
  secondarySizeBytes?: number;
};

export type MediaOutboxSendOutcome = 'sent' | 'retry' | 'permanent';

export type MediaOutboxFlushSummary = {
  sent: number;
  retried: number;
  dropped: number;
  expired: number;
  remaining: number;
};

export type MediaOutboxOptions = {
  now?: () => number;
  onCleanupFile?: (localUri: string) => void | Promise<void>;
  makeId?: () => string;
};

export type MediaOutbox = {
  list(tag: string | null): Promise<MediaOutboxItem[]>;
  enqueue(tag: string | null, input: EnqueueMediaOutboxInput): Promise<MediaOutboxItem | null>;
  cancel(tag: string | null, requestId: string): Promise<boolean>;
  complete(tag: string | null, requestId: string): Promise<boolean>;
  flush(
    tag: string | null,
    send: (item: MediaOutboxItem) => Promise<MediaOutboxSendOutcome>,
  ): Promise<MediaOutboxFlushSummary>;
  clear(tag: string | null): Promise<void>;
};

export function outboxBackoffDelayMs(attempts: number): number {
  const idx = Math.min(OUTBOX_BACKOFF_MS.length - 1, Math.max(0, Math.trunc(attempts) - 1));
  return OUTBOX_BACKOFF_MS[idx];
}

const PERMANENT_REASON_RE = /^(?:invalid_[a-z0-9_]+|consent_required|daily_limit|disconnected|feature_disabled|contract_mismatch|[a-z0-9_]+_required)$/;
const PERMANENT_PG_CODE_RE = /^(?:22|23)[0-9A-Z]{3}$|^42501$/;
const NETWORK_MSG_RE = /network request failed|failed to fetch|fetch failed|timed? ?out|abort|offline|ECONN|ENOTFOUND/i;

/** 전송 예외 분류(M-3): 4xx·도메인 거절·권한/제약 위반은 영구 실패('permanent'), 오프라인·429·5xx는 재시도('retry'). */
export function classifyMediaOutboxError(err: unknown): 'permanent' | 'retry' {
  if (!err || typeof err !== 'object') {
    return 'retry';
  }
  const e = err as {name?: unknown; message?: unknown; reason?: unknown; code?: unknown; status?: unknown; statusCode?: unknown};
  const name = typeof e.name === 'string' ? e.name : '';
  if (name === 'OfflineError' || name === 'TimeoutError' || name === 'AuthRetryableFetchError') {
    return 'retry';
  }
  const status = typeof e.status === 'number' ? e.status : typeof e.statusCode === 'number' ? e.statusCode : null;
  if (status !== null) {
    if (status === 408 || status === 429 || status >= 500 || status === 0) {
      return 'retry';
    }
    if (status >= 400 && status < 500) {
      return 'permanent';
    }
  }
  if (typeof e.reason === 'string' && PERMANENT_REASON_RE.test(e.reason)) {
    return 'permanent';
  }
  if (typeof e.code === 'string' && PERMANENT_PG_CODE_RE.test(e.code)) {
    return 'permanent';
  }
  if (typeof e.message === 'string' && NETWORK_MSG_RE.test(e.message)) {
    return 'retry';
  }
  return 'retry';
}

export function itemLocalUris(item: Pick<MediaOutboxItem, 'localUri' | 'secondaryLocalUri'>): string[] {
  return item.secondaryLocalUri ? [item.localUri, item.secondaryLocalUri] : [item.localUri];
}

function isOutboxKind(v: unknown): v is MediaOutboxKind {
  return v === 'parent_voice' || v === 'child_letter';
}

function validateFields(fields: {
  kind: unknown;
  localUri: unknown;
  mimeType: unknown;
  sizeBytes: unknown;
  durationMs: unknown;
  captionKey: unknown;
  targetParentId: unknown;
  secondaryLocalUri: unknown;
  secondaryMimeType: unknown;
  secondarySizeBytes: unknown;
}): Omit<MediaOutboxItem, 'requestId' | 'createdAt' | 'attempts' | 'nextRetryAt'> | null {
  if (!isOutboxKind(fields.kind)) {
    return null;
  }
  if (typeof fields.localUri !== 'string' || fields.localUri.trim().length === 0) {
    return null;
  }
  if (!isFamilyMediaMime(fields.mimeType) || !isMediaSizeOk(fields.sizeBytes)) {
    return null;
  }
  const hasSecUri = fields.secondaryLocalUri !== undefined;
  const hasSecMime = fields.secondaryMimeType !== undefined;
  const hasSecSize = fields.secondarySizeBytes !== undefined;
  const hasAnySec = hasSecUri || hasSecMime || hasSecSize;
  if (hasAnySec && !(hasSecUri && hasSecMime && hasSecSize)) {
    return null;
  }

  let secondaryLocalUri: string | undefined;
  let secondaryMimeType: FamilyMediaMime | undefined;
  let secondarySizeBytes: number | undefined;
  if (hasAnySec) {
    if (
      typeof fields.secondaryLocalUri !== 'string' ||
      fields.secondaryLocalUri.trim().length === 0 ||
      !isFamilyMediaMime(fields.secondaryMimeType) ||
      fields.secondaryMimeType === fields.mimeType ||
      !isMediaSizeOk(fields.secondarySizeBytes)
    ) {
      return null;
    }
    secondaryLocalUri = fields.secondaryLocalUri.trim();
    secondaryMimeType = fields.secondaryMimeType;
    secondarySizeBytes = fields.secondarySizeBytes;
  }

  if (fields.kind === 'parent_voice') {
    if (fields.mimeType !== FAMILY_VOICE_MIME || hasAnySec || !isVoiceDurationMs(fields.durationMs)) {
      return null;
    }
    return {
      kind: 'parent_voice',
      localUri: fields.localUri.trim(),
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: fields.sizeBytes,
      durationMs: fields.durationMs,
    };
  }

  // child_letter: targetParentId·captionKey 필수, 사진(image/jpeg) 또는 음성(audio/mp4) 또는 사진+음성 동시 첨부
  if (typeof fields.targetParentId !== 'string' || fields.targetParentId.trim().length === 0) {
    return null;
  }
  if (typeof fields.captionKey !== 'string' || !isCheerKey(fields.captionKey)) {
    return null;
  }
  const hasVoice = fields.mimeType === FAMILY_VOICE_MIME || secondaryMimeType === FAMILY_VOICE_MIME;
  if (hasVoice) {
    if (!isVoiceDurationMs(fields.durationMs)) {
      return null;
    }
  } else if (fields.durationMs !== undefined) {
    return null;
  }
  // 단일/복합 첨부 모두 허용 MIME 계약(FAMILY_PHOTO_MIME | FAMILY_VOICE_MIME) 확인
  if (fields.mimeType !== FAMILY_PHOTO_MIME && fields.mimeType !== FAMILY_VOICE_MIME) {
    return null;
  }
  return {
    kind: 'child_letter',
    localUri: fields.localUri.trim(),
    mimeType: fields.mimeType,
    sizeBytes: fields.sizeBytes,
    ...(hasVoice ? {durationMs: fields.durationMs as number} : {}),
    captionKey: fields.captionKey,
    targetParentId: fields.targetParentId.trim(),
    ...(secondaryLocalUri
      ? {
          secondaryLocalUri,
          secondaryMimeType,
          secondarySizeBytes,
        }
      : {}),
  };
}

function parseItem(raw: unknown): MediaOutboxItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const o = raw as Record<string, unknown>;
  if (
    !isUuid(o.requestId) ||
    typeof o.createdAt !== 'number' ||
    !Number.isFinite(o.createdAt) ||
    typeof o.attempts !== 'number' ||
    !Number.isInteger(o.attempts) ||
    o.attempts < 0 ||
    o.attempts >= OUTBOX_MAX_ATTEMPTS ||
    typeof o.nextRetryAt !== 'number' ||
    !Number.isFinite(o.nextRetryAt)
  ) {
    return null;
  }
  const valid = validateFields({
    kind: o.kind,
    localUri: o.localUri,
    mimeType: o.mimeType,
    sizeBytes: o.sizeBytes,
    durationMs: o.durationMs,
    captionKey: o.captionKey,
    targetParentId: o.targetParentId,
    secondaryLocalUri: o.secondaryLocalUri,
    secondaryMimeType: o.secondaryMimeType,
    secondarySizeBytes: o.secondarySizeBytes,
  });
  if (!valid) {
    return null;
  }
  return {
    requestId: o.requestId,
    ...valid,
    createdAt: o.createdAt,
    attempts: o.attempts,
    nextRetryAt: o.nextRetryAt,
  };
}

function parseQueue(raw: string | null): {items: MediaOutboxItem[]; corrupted: boolean} {
  if (!raw) {
    return {items: [], corrupted: false};
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return {items: [], corrupted: true};
    }
    const items: MediaOutboxItem[] = [];
    const seen = new Set<string>();
    let corrupted = false;
    for (const entry of parsed) {
      const item = parseItem(entry);
      if (!item || seen.has(item.requestId)) {
        corrupted = true;
        continue;
      }
      seen.add(item.requestId);
      items.push(item);
    }
    return {items, corrupted};
  } catch {
    return {items: [], corrupted: true};
  }
}

export function createMediaOutbox(
  store: KeyValueStore = defaultStore(),
  opts: MediaOutboxOptions = {},
): MediaOutbox {
  const now = opts.now ?? (() => Date.now());
  const makeId = opts.makeId ?? (() => uuidV4());
  const tagLocks = new Map<string, Promise<unknown>>();
  const inFlightFlushes = new Map<string, Promise<MediaOutboxFlushSummary>>();

  const withTagLock = <T>(tag: string, fn: () => Promise<T>): Promise<T> => {
    const prev = tagLocks.get(tag) ?? Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    const tail = next.then(
      () => undefined,
      () => undefined,
    );
    tagLocks.set(tag, tail);
    tail.finally(() => {
      if (tagLocks.get(tag) === tail) {
        tagLocks.delete(tag);
      }
    });
    return next;
  };

  const cleanupUris = async (uris: readonly string[]) => {
    if (!opts.onCleanupFile) {
      return;
    }
    for (const uri of uris) {
      try {
        await opts.onCleanupFile(uri);
      } catch {
        // 임시 파일 정리 실패는 큐 동작을 막지 않는다
      }
    }
  };

  const writeItems = async (tag: string, items: MediaOutboxItem[]) => {
    const key = accountKey(MEDIA_OUTBOX_KEY, tag);
    try {
      if (items.length === 0) {
        await store.removeItem(key);
      } else {
        await store.setItem(key, JSON.stringify(items));
      }
    } catch {
      // 저장소 예외 격리
    }
  };

  const readPrunedLocked = async (tag: string): Promise<{items: MediaOutboxItem[]; expired: number; expiredUris: string[]}> => {
    let raw: string | null = null;
    try {
      raw = await store.getItem(accountKey(MEDIA_OUTBOX_KEY, tag));
    } catch {
      return {items: [], expired: 0, expiredUris: []};
    }
    const {items, corrupted} = parseQueue(raw);
    const ts = now();
    const alive: MediaOutboxItem[] = [];
    const expiredUris: string[] = [];
    let expired = 0;
    for (const item of items) {
      if (ts - item.createdAt >= OUTBOX_TTL_MS) {
        expired += 1;
        expiredUris.push(...itemLocalUris(item));
      } else {
        alive.push(item);
      }
    }
    if (corrupted || expired > 0) {
      await writeItems(tag, alive);
    }
    return {items: alive, expired, expiredUris};
  };

  const runFlush = async (
    tag: string,
    send: (item: MediaOutboxItem) => Promise<MediaOutboxSendOutcome>,
  ): Promise<MediaOutboxFlushSummary> => {
    const initial = await withTagLock(tag, () => readPrunedLocked(tag));
    await cleanupUris(initial.expiredUris);

    const ts = now();
    const due = initial.items.filter(item => item.nextRetryAt <= ts);
    let sent = 0;
    let retried = 0;
    let dropped = 0;
    let expired = initial.expired;

    for (const candidate of due) {
      // Phase B3-1 델타 리뷰 권고: 다건 대기열 전송 중 선행 항목 await send() 사이에 cancel/clear/만료된
      // 후속 항목이 전송되지 않도록 await send() 직전 저장소에서 requestId 존재 여부를 1회 재확인한다.
      const preCheck = await withTagLock(tag, async () => {
        const current = await readPrunedLocked(tag);
        expired += current.expired;
        const match = current.items.find(x => x.requestId === candidate.requestId) ?? null;
        return {item: match, expiredUris: current.expiredUris};
      });
      await cleanupUris(preCheck.expiredUris);
      if (!preCheck.item) {
        continue;
      }

      let outcome: MediaOutboxSendOutcome;
      try {
        outcome = await send(preCheck.item);
      } catch (err) {
        outcome = classifyMediaOutboxError(err);
      }

      // H-2: await send() 직후 뮤텍스 안에서 최신 큐를 다시 읽어 해당 requestId만 원자 갱신
      // - 전송 중 새로 enqueue된 항목 보존
      // - 전송 중 cancel/clear된 항목은 재삽입(부활)하지 않음
      const step = await withTagLock(tag, async () => {
        const latest = await readPrunedLocked(tag);
        expired += latest.expired;
        const urisToClean: string[] = [...latest.expiredUris];
        const idx = latest.items.findIndex(x => x.requestId === candidate.requestId);
        if (idx === -1) {
          // 이미 cancel/complete/clear/만료됨 → 절대 부활시키지 않음
          return {urisToClean};
        }
        const current = latest.items[idx];
        const nextItems = [...latest.items];
        if (outcome === 'sent') {
          sent += 1;
          nextItems.splice(idx, 1);
          urisToClean.push(...itemLocalUris(current));
        } else if (outcome === 'permanent') {
          dropped += 1;
          nextItems.splice(idx, 1);
          urisToClean.push(...itemLocalUris(current));
        } else {
          const attempts = current.attempts + 1;
          if (attempts >= OUTBOX_MAX_ATTEMPTS) {
            dropped += 1;
            nextItems.splice(idx, 1);
            urisToClean.push(...itemLocalUris(current));
          } else {
            retried += 1;
            nextItems[idx] = {
              ...current,
              attempts,
              nextRetryAt: now() + outboxBackoffDelayMs(attempts),
            };
          }
        }
        await writeItems(tag, nextItems);
        return {urisToClean};
      });
      await cleanupUris(step.urisToClean);
    }

    const finalState = await withTagLock(tag, () => readPrunedLocked(tag));
    expired += finalState.expired;
    await cleanupUris(finalState.expiredUris);
    return {sent, retried, dropped, expired, remaining: finalState.items.length};
  };

  return {
    async list(tag) {
      if (!tag) {
        return [];
      }
      const r = await withTagLock(tag, () => readPrunedLocked(tag));
      await cleanupUris(r.expiredUris);
      return r.items;
    },

    async enqueue(tag, input) {
      if (!tag) {
        return null;
      }
      const requestId = input.requestId ?? makeId();
      if (!isUuid(requestId)) {
        return null;
      }
      const valid = validateFields({
        kind: input.kind,
        localUri: input.localUri,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        durationMs: input.durationMs,
        captionKey: input.captionKey,
        targetParentId: input.targetParentId,
        secondaryLocalUri: input.secondaryLocalUri,
        secondaryMimeType: input.secondaryMimeType,
        secondarySizeBytes: input.secondarySizeBytes,
      });
      if (!valid) {
        return null;
      }
      const res = await withTagLock(tag, async () => {
        const {items, expiredUris} = await readPrunedLocked(tag);
        const existing = items.find(x => x.requestId === requestId);
        if (existing) {
          return {item: existing, expiredUris};
        }
        const ts = now();
        const item: MediaOutboxItem = {
          requestId,
          ...valid,
          createdAt: ts,
          attempts: 0,
          nextRetryAt: ts,
        };
        await writeItems(tag, [...items, item]);
        return {item, expiredUris};
      });
      await cleanupUris(res.expiredUris);
      return res.item;
    },

    async cancel(tag, requestId) {
      if (!tag) {
        return false;
      }
      const res = await withTagLock(tag, async () => {
        const {items, expiredUris} = await readPrunedLocked(tag);
        const target = items.find(x => x.requestId === requestId);
        if (!target) {
          return {removed: false, uris: expiredUris};
        }
        await writeItems(
          tag,
          items.filter(x => x.requestId !== requestId),
        );
        return {removed: true, uris: [...expiredUris, ...itemLocalUris(target)]};
      });
      await cleanupUris(res.uris);
      return res.removed;
    },

    async complete(tag, requestId) {
      if (!tag) {
        return false;
      }
      const res = await withTagLock(tag, async () => {
        const {items, expiredUris} = await readPrunedLocked(tag);
        const target = items.find(x => x.requestId === requestId);
        if (!target) {
          return {removed: false, uris: expiredUris};
        }
        await writeItems(
          tag,
          items.filter(x => x.requestId !== requestId),
        );
        return {removed: true, uris: [...expiredUris, ...itemLocalUris(target)]};
      });
      await cleanupUris(res.uris);
      return res.removed;
    },

    flush(tag, send) {
      if (!tag) {
        return Promise.resolve({sent: 0, retried: 0, dropped: 0, expired: 0, remaining: 0});
      }
      const existing = inFlightFlushes.get(tag);
      if (existing) {
        return existing;
      }
      const p = runFlush(tag, send).finally(() => {
        if (inFlightFlushes.get(tag) === p) {
          inFlightFlushes.delete(tag);
        }
      });
      inFlightFlushes.set(tag, p);
      return p;
    },

    async clear(tag) {
      if (!tag) {
        return;
      }
      const uris = await withTagLock(tag, async () => {
        const {items, expiredUris} = await readPrunedLocked(tag);
        try {
          await store.removeItem(accountKey(MEDIA_OUTBOX_KEY, tag));
        } catch {
          // 저장소 예외 격리
        }
        return [...expiredUris, ...items.flatMap(itemLocalUris)];
      });
      await cleanupUris(uris);
    },
  };
}

let current: MediaOutbox | null = null;
export function mediaOutbox(): MediaOutbox {
  if (!current) {
    // Phase B3-2: 네이티브 캐시 삭제기(deleteLocalMediaFile)를 기본 파일 정리 핸들러로 배선
    current = createMediaOutbox(defaultStore(), {
      onCleanupFile: async uri => {
        await deleteLocalMediaFile(uri);
      },
    });
  }
  return current;
}

/** 테스트용: 아웃박스 인스턴스를 바꾼다(null 이면 기본으로 복귀) */
export function setMediaOutboxForTest(next: MediaOutbox | null) {
  current = next;
}

/** 로그아웃·계정 삭제 시 대기 중 로컬 임시 파일과 아웃박스 큐를 즉시 파기(실패해도 흐름을 막지 않음) */
export async function clearMediaOutbox(tag: string | null): Promise<void> {
  if (!tag) {
    return;
  }
  try {
    await mediaOutbox().clear(tag);
  } catch {
    // 정리 실패가 로그아웃·계정 삭제를 막지 않는다
  }
}
