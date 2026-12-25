// B안 Phase B1: 최근 수신 응원 로컬 캐시(DB 변경 0). React 를 모른다(lib 규칙).
// - 계정별 기기 기억값(accountStore LAST_CHEER_KEY + accountTag)으로 격리한다.
// - 로그아웃·계정 삭제 시 clearAccountKeys(accountStore)가 같은 키를 자동 삭제한다.
// - 저장소 오류·깨진 JSON·빈 필드는 조용히 무시하고 null 반환(코스 홈을 막지 않는다).
import {accountKey, LAST_CHEER_KEY} from './accountStore';
import {defaultStore, type KeyValueStore} from './kvStore';

export type CachedCheer = {
  id: string;
  messageKey: string;
  text: string;
  sentAt: string;
  savedAt: string;
};

export type LastCheerInput = Omit<CachedCheer, 'savedAt'> & {savedAt?: string};

export type LastCheerCache = {
  read(tag: string | null): Promise<CachedCheer | null>;
  save(tag: string | null, cheer: LastCheerInput): Promise<boolean>;
  clear(tag: string | null): Promise<void>;
};

function parseCached(raw: string | null): CachedCheer | null {
  if (!raw) {
    return null;
  }
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (
      !v ||
      typeof v !== 'object' ||
      typeof v.id !== 'string' ||
      typeof v.messageKey !== 'string' ||
      typeof v.text !== 'string' ||
      typeof v.sentAt !== 'string' ||
      typeof v.savedAt !== 'string' ||
      v.text.trim().length === 0
    ) {
      return null;
    }
    return {
      id: v.id,
      messageKey: v.messageKey,
      text: v.text,
      sentAt: v.sentAt,
      savedAt: v.savedAt,
    };
  } catch {
    return null;
  }
}

export function createLastCheerCache(store: KeyValueStore = defaultStore()): LastCheerCache {
  return {
    async read(tag) {
      if (!tag) {
        return null;
      }
      try {
        return parseCached(await store.getItem(accountKey(LAST_CHEER_KEY, tag)));
      } catch {
        return null;
      }
    },
    async save(tag, cheer) {
      if (!tag || !cheer.text.trim()) {
        return false;
      }
      const record: CachedCheer = {
        id: cheer.id,
        messageKey: cheer.messageKey,
        text: cheer.text.trim(),
        sentAt: cheer.sentAt,
        savedAt: cheer.savedAt ?? new Date().toISOString(),
      };
      try {
        await store.setItem(accountKey(LAST_CHEER_KEY, tag), JSON.stringify(record));
        return true;
      } catch {
        return false;
      }
    },
    async clear(tag) {
      if (!tag) {
        return;
      }
      try {
        await store.removeItem(accountKey(LAST_CHEER_KEY, tag));
      } catch {
        // 실패해도 계속
      }
    },
  };
}

let current: LastCheerCache | null = null;
export function lastCheerCache(): LastCheerCache {
  if (!current) {
    current = createLastCheerCache();
  }
  return current;
}

/** 테스트용: 캐시 인스턴스를 바꾼다(null 이면 기본으로 복귀) */
export function setLastCheerCacheForTest(next: LastCheerCache | null) {
  current = next;
}
