// B안 Phase B3-1: 오프라인 미디어 전송 대기열(React 를 모른다 — lib 규칙).
// - 계정별 기기 기억값(accountStore MEDIA_OUTBOX_KEY + tag)으로 격리한다.
// - 로그아웃·계정 삭제 시 clearAccountKeys(accountStore)가 같은 키를 자동 파기한다.
// - requestId 멱등성, 지수 백오프(5s → 30s → 2m), 24시간 TTL 자동 만료, 깨진 JSON·저장소 예외 격리, 취소/완료/만료 시 임시 파일 정리 콜백 지원.
import {isCheerKey, type CheerKey} from '../api/contract/cheers';
import {isUuid, isVoiceDurationMs} from '../api/contract/familyLetters';
import {accountKey, MEDIA_OUTBOX_KEY} from './accountStore';
import {defaultStore, type KeyValueStore} from './kvStore';
import {uuidV4} from './uuid';

export const OUTBOX_BACKOFF_MS = [5_000, 30_000, 120_000] as const;
export const OUTBOX_TTL_MS = 24 * 60 * 60 * 1000;

export type MediaOutboxKind = 'parent_voice' | 'child_letter';

export type MediaOutboxItem = {
  requestId: string;
  kind: MediaOutboxKind;
  localUri: string;
  durationMs?: number;
  captionKey?: CheerKey;
  targetParentId?: string;
  createdAt: number;
  attempts: number;
  nextRetryAt: number;
};

export type EnqueueMediaOutboxInput = {
  requestId?: string;
  kind: MediaOutboxKind;
  localUri: string;
  durationMs?: number;
  captionKey?: CheerKey;
  targetParentId?: string;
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

function isOutboxKind(v: unknown): v is MediaOutboxKind {
  return v === 'parent_voice' || v === 'child_letter';
}

function parseItem(raw: unknown): MediaOutboxItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const o = raw as Record<string, unknown>;
  if (
    !isUuid(o.requestId) ||
    !isOutboxKind(o.kind) ||
    typeof o.localUri !== 'string' ||
    o.localUri.trim().length === 0 ||
    typeof o.createdAt !== 'number' ||
    !Number.isFinite(o.createdAt) ||
    typeof o.attempts !== 'number' ||
    !Number.isInteger(o.attempts) ||
    o.attempts < 0 ||
    typeof o.nextRetryAt !== 'number' ||
    !Number.isFinite(o.nextRetryAt)
  ) {
    return null;
  }
  if (o.durationMs !== undefined && !isVoiceDurationMs(o.durationMs)) {
    return null;
  }
  if (o.captionKey !== undefined && (typeof o.captionKey !== 'string' || !isCheerKey(o.captionKey))) {
    return null;
  }
  if (o.targetParentId !== undefined && (typeof o.targetParentId !== 'string' || o.targetParentId.trim().length === 0)) {
    return null;
  }
  return {
    requestId: o.requestId,
    kind: o.kind,
    localUri: o.localUri,
    ...(o.durationMs !== undefined ? {durationMs: o.durationMs} : {}),
    ...(o.captionKey !== undefined ? {captionKey: o.captionKey} : {}),
    ...(o.targetParentId !== undefined ? {targetParentId: o.targetParentId} : {}),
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
  const cleanup = async (localUri: string) => {
    if (!opts.onCleanupFile) {
      return;
    }
    try {
      await opts.onCleanupFile(localUri);
    } catch {
      // 임시 파일 정리 실패는 큐 동작을 막지 않는다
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

  const readPruned = async (tag: string): Promise<{items: MediaOutboxItem[]; expired: number}> => {
    let raw: string | null = null;
    try {
      raw = await store.getItem(accountKey(MEDIA_OUTBOX_KEY, tag));
    } catch {
      return {items: [], expired: 0};
    }
    const {items, corrupted} = parseQueue(raw);
    const ts = now();
    const alive: MediaOutboxItem[] = [];
    const expiredUris: string[] = [];
    for (const item of items) {
      if (ts - item.createdAt >= OUTBOX_TTL_MS) {
        expiredUris.push(item.localUri);
      } else {
        alive.push(item);
      }
    }
    if (corrupted || expiredUris.length > 0) {
      await writeItems(tag, alive);
    }
    for (const uri of expiredUris) {
      await cleanup(uri);
    }
    return {items: alive, expired: expiredUris.length};
  };

  return {
    async list(tag) {
      if (!tag) {
        return [];
      }
      return (await readPruned(tag)).items;
    },

    async enqueue(tag, input) {
      if (!tag || !input.localUri.trim()) {
        return null;
      }
      const requestId = input.requestId ?? makeId();
      if (!isUuid(requestId)) {
        return null;
      }
      if (input.durationMs !== undefined && !isVoiceDurationMs(input.durationMs)) {
        return null;
      }
      if (input.captionKey !== undefined && !isCheerKey(input.captionKey)) {
        return null;
      }
      const {items} = await readPruned(tag);
      const existing = items.find(x => x.requestId === requestId);
      if (existing) {
        return existing;
      }
      const ts = now();
      const item: MediaOutboxItem = {
        requestId,
        kind: input.kind,
        localUri: input.localUri.trim(),
        ...(input.durationMs !== undefined ? {durationMs: input.durationMs} : {}),
        ...(input.captionKey !== undefined ? {captionKey: input.captionKey} : {}),
        ...(input.targetParentId ? {targetParentId: input.targetParentId} : {}),
        createdAt: ts,
        attempts: 0,
        nextRetryAt: ts,
      };
      await writeItems(tag, [...items, item]);
      return item;
    },

    async cancel(tag, requestId) {
      if (!tag) {
        return false;
      }
      const {items} = await readPruned(tag);
      const target = items.find(x => x.requestId === requestId);
      if (!target) {
        return false;
      }
      await writeItems(
        tag,
        items.filter(x => x.requestId !== requestId),
      );
      await cleanup(target.localUri);
      return true;
    },

    async complete(tag, requestId) {
      if (!tag) {
        return false;
      }
      const {items} = await readPruned(tag);
      const target = items.find(x => x.requestId === requestId);
      if (!target) {
        return false;
      }
      await writeItems(
        tag,
        items.filter(x => x.requestId !== requestId),
      );
      await cleanup(target.localUri);
      return true;
    },

    async flush(tag, send) {
      if (!tag) {
        return {sent: 0, retried: 0, dropped: 0, expired: 0, remaining: 0};
      }
      const {items, expired} = await readPruned(tag);
      const ts = now();
      const next: MediaOutboxItem[] = [];
      const toCleanup: string[] = [];
      let sent = 0;
      let retried = 0;
      let dropped = 0;

      for (const item of items) {
        if (item.nextRetryAt > ts) {
          next.push(item);
          continue;
        }
        let outcome: MediaOutboxSendOutcome;
        try {
          outcome = await send(item);
        } catch {
          outcome = 'retry';
        }
        if (outcome === 'sent') {
          sent += 1;
          toCleanup.push(item.localUri);
        } else if (outcome === 'permanent') {
          dropped += 1;
          toCleanup.push(item.localUri);
        } else {
          retried += 1;
          const attempts = item.attempts + 1;
          next.push({
            ...item,
            attempts,
            nextRetryAt: now() + outboxBackoffDelayMs(attempts),
          });
        }
      }

      await writeItems(tag, next);
      for (const uri of toCleanup) {
        await cleanup(uri);
      }
      return {sent, retried, dropped, expired, remaining: next.length};
    },

    async clear(tag) {
      if (!tag) {
        return;
      }
      const {items} = await readPruned(tag);
      try {
        await store.removeItem(accountKey(MEDIA_OUTBOX_KEY, tag));
      } catch {
        // 저장소 예외 격리
      }
      for (const item of items) {
        await cleanup(item.localUri);
      }
    },
  };
}
