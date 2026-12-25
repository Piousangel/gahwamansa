// B안 Phase B1: 어르신 홈 '오늘의 가족 편지' 최근 응원 캐시 연결(accountTag 기기 격리).
// accountTag 는 기기 안 저장 키에만 쓰며 서버·이벤트·로그로 보내지 않는다(accountTagGuard).
import {isCheerKey, type MyCheers} from '../../api/contract/cheers';
import {copy} from '../../copy/copy';
import {lastCheerCache, type CachedCheer, type LastCheerCache} from '../../lib/lastCheerCache';
import type {Api} from '../types';

function compareSentAt(a: string, b: string): number {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) {
    return ta - tb;
  }
  return a.localeCompare(b);
}

/** 받은 응원 묶음에서 가장 최근 1건을 캐시 형식으로 고른다(아는 키 우선, 없으면 기본 문구). */
export function latestCheerFromBatch(batch: MyCheers['cheers'], nowIso: string = new Date().toISOString()): CachedCheer | null {
  if (batch.length === 0) {
    return null;
  }
  const known = batch.filter(c => isCheerKey(c.message_key));
  const pool = known.length > 0 ? known : batch;
  const sorted = [...pool].sort((a, b) => compareSentAt(a.sent_at, b.sent_at));
  const latest = sorted[sorted.length - 1];
  const text = isCheerKey(latest.message_key) ? copy.cheers[latest.message_key] : copy.cheer.unknown;
  return {
    id: latest.id,
    messageKey: latest.message_key,
    text,
    sentAt: latest.sent_at,
    savedAt: nowIso,
  };
}

export async function readLastCheerFor(api: Pick<Api, 'accountTag'>, cache: LastCheerCache = lastCheerCache()): Promise<CachedCheer | null> {
  const tag = await api.accountTag().catch(() => null);
  return cache.read(tag);
}

export async function saveLastCheerFor(
  api: Pick<Api, 'accountTag'>,
  cheer: CachedCheer,
  cache: LastCheerCache = lastCheerCache(),
): Promise<boolean> {
  const tag = await api.accountTag().catch(() => null);
  return cache.save(tag, cheer);
}

export async function clearLastCheerFor(api: Pick<Api, 'accountTag'>, cache: LastCheerCache = lastCheerCache()): Promise<void> {
  const tag = await api.accountTag().catch(() => null);
  await cache.clear(tag);
}
