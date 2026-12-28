import {
  createFamilySyncAdapter,
  resolveDataMode,
  RlsGuardError,
  type SupabaseClientLike,
  type SupabaseTableQuery,
} from '../src/features/sync/familySyncAdapter';
import {createMediaOutbox, OUTBOX_BACKOFF_MS} from '../src/lib/mediaOutbox';
import {memoryStore} from '../src/lib/kvStore';
import {FAMILY_PHOTO_MIME} from '../src/api/contract/familyLetters';

function createMockSupabaseClient(options?: {
  failFirstCalls?: number;
  permanentErrorOn?: string;
}) {
  const calls: {table: string; op: string; payload: unknown}[] = [];
  let remainingFailures = options?.failFirstCalls ?? 0;

  const tables: Record<string, Record<string, unknown>[]> = {
    family_letters: [],
    sunday_interviews: [],
    family_members: [
      {id: 'm-1', familyId: 'fam-1', name: '수진', roleLabel: '큰딸', statusText: '오늘 차례', sentCountThisWeek: 1},
    ],
    presence_events: [],
  };

  const client: SupabaseClientLike = {
    from<T = Record<string, unknown>>(table: 'family_letters' | 'sunday_interviews' | 'family_members' | 'presence_events'): SupabaseTableQuery<T> {
      return {
        async select() {
          calls.push({table, op: 'select', payload: null});
          return {data: tables[table] as unknown as T[], error: null};
        },
        async upsert(row) {
          calls.push({table, op: 'upsert', payload: row});
          if (options?.permanentErrorOn === table) {
            return {data: null, error: {message: 'RLS policy violation', code: '42501', status: 403}};
          }
          if (remainingFailures > 0) {
            remainingFailures -= 1;
            return {data: null, error: {message: 'Temporary 503', status: 503}};
          }
          const key = row.idempotency_key;
          if (!tables[table].some(r => r.idempotency_key === key)) {
            tables[table].push(row);
          }
          return {data: row as unknown as T, error: null};
        },
        async insert(row) {
          calls.push({table, op: 'insert', payload: row});
          tables[table].push(row);
          return {data: row as unknown as T, error: null};
        },
        async update(patch, match) {
          calls.push({table, op: 'update', payload: {patch, match}});
          if (remainingFailures > 0) {
            remainingFailures -= 1;
            return {data: null, error: {message: 'Timeout', status: 504}};
          }
          tables[table].push({...match, ...patch});
          return {data: {...match, ...patch} as unknown as T, error: null};
        },
      };
    },
  };

  return {client, calls, tables};
}

describe('Stage B 단일 환경변수 스위치(MOCK <-> SUPABASE) & 멱등성 아웃박스 통합', () => {
  test('GAHWA_DATA_MODE 단일 환경변수로 mock <-> supabase 전환 (기본값 mock)', () => {
    expect(resolveDataMode({})).toBe('mock');
    expect(resolveDataMode({GAHWA_DATA_MODE: 'mock'})).toBe('mock');
    expect(resolveDataMode({GAHWA_DATA_MODE: 'SUPABASE'})).toBe('supabase');
    expect(resolveDataMode({GAHWA_DATA_MODE: 'supabase'})).toBe('supabase');
    expect(resolveDataMode({GAHWA_DATA_MODE: 'unknown'})).toBe('mock');

    const mockAdapter = createFamilySyncAdapter({env: {}});
    expect(mockAdapter.mode).toBe('mock');

    const {client} = createMockSupabaseClient();
    const supaAdapter = createFamilySyncAdapter({
      env: {GAHWA_DATA_MODE: 'supabase'},
      client,
      auth: {userId: 'u-1', familyId: 'fam-1'},
    });
    expect(supaAdapter.mode).toBe('supabase');
  });

  test('오프라인 적재 -> 지수 백오프 재시도 -> 중복 방지(멱등성) -> 최종 동기화 전수 검증', async () => {
    let clock = 1_700_000_000_000;
    const {client, calls, tables} = createMockSupabaseClient();
    const adapter = createFamilySyncAdapter({
      env: {GAHWA_DATA_MODE: 'supabase'},
      client,
      auth: {userId: 'u-1', familyId: 'fam-1'},
      now: () => clock,
      offline: true,
    });

    // 1) 오프라인 상태에서 전송 -> queued 적재 + retryCount=1 + 지수 백오프 nextRetryAt 설정
    const first = await adapter.sendFamilyLetter({
      idempotencyKey: 'idem-letter-001',
      familyId: 'fam-1',
      senderName: '수진',
      senderRoleLabel: '큰딸',
      caption: '은행나무 공원 산책 사진이에요',
      hasVoice: true,
      voiceDurationSec: 15,
    });
    expect(first.status).toBe('queued');
    expect(first.retryCount).toBe(1);
    const queuedEntry = adapter.getOutboxEntries().find(e => e.idempotencyKey === 'idem-letter-001')!;
    expect(queuedEntry.state).toBe('queued');
    expect(queuedEntry.nextRetryAt).toBe(clock + OUTBOX_BACKOFF_MS[0]);

    // 2) 백오프 경과 전 flush -> 아직 재시도하지 않음
    adapter.setOffline(false);
    const earlyFlush = await adapter.flushOutbox(clock + 1000);
    expect(earlyFlush).toEqual({synced: 0, retried: 0, failed: 0, remaining: 1});

    // 3) 백오프 경과 후 flush -> queued -> uploading -> synced
    clock += OUTBOX_BACKOFF_MS[0] + 50;
    const syncedFlush = await adapter.flushOutbox(clock);
    expect(syncedFlush).toEqual({synced: 1, retried: 0, failed: 0, remaining: 0});
    expect(adapter.getOutboxEntries()[0].state).toBe('synced');
    expect(tables.family_letters).toHaveLength(1);

    // 4) 동일 idempotencyKey 재요청 -> 중복 삽입 0건, 원격 추가 호출 0건
    const callCountBefore = calls.length;
    const duplicate = await adapter.sendFamilyLetter({
      idempotencyKey: 'idem-letter-001',
      familyId: 'fam-1',
      senderName: '수진',
      senderRoleLabel: '큰딸',
      caption: '은행나무 공원 산책 사진이에요',
      hasVoice: true,
      voiceDurationSec: 15,
    });
    expect(duplicate.status).toBe('synced');
    expect(calls.length).toBe(callCountBefore);
    expect(tables.family_letters).toHaveLength(1);
  });

  test('Supabase 모드 4개 테이블 CRUD + RLS 가드 차단 + 5xx 백오프 재시도 + 바이너리 MediaOutbox 통합', async () => {
    let clock = 1_700_000_000_000;
    const {client, tables} = createMockSupabaseClient({failFirstCalls: 1});
    const adapter = createFamilySyncAdapter({
      modeOverride: 'supabase',
      client,
      auth: {userId: 'u-1', familyId: 'fam-1'},
      now: () => clock,
    });

    // MediaOutbox 연동
    const mediaBox = createMediaOutbox(memoryStore(), {now: () => clock});
    await mediaBox.enqueue('acc-1', {
      requestId: '11111111-1111-4111-8111-111111111111',
      kind: 'child_letter',
      localUri: 'file:///cache/photo.jpg',
      mimeType: FAMILY_PHOTO_MIME,
      sizeBytes: 120_000,
      captionKey: 'miss_you',
      targetParentId: 'parent-1',
    });
    adapter.attachMediaOutbox?.(mediaBox, 'acc-1');

    // 일요 구술: 첫 번째 503 실패 -> queued -> 백오프 후 synced
    const firstAttempt = await adapter.saveSundayInterview({
      idempotencyKey: 'idem-sunday-w1',
      familyId: 'fam-1',
      week: 1,
      chapterTitle: '1부 · 유년과 고향의 냄새',
      question: '어릴 적 뛰놀던 골목은 어떤 모습이었나요?',
      recordedDate: '12월 29일 화요일',
      durationSec: 72,
      rawTranscript: '우리 골목 끝 구멍 가계 앞에 모여서 놀았지.',
    });
    expect(firstAttempt.status).toBe('queued');

    clock += OUTBOX_BACKOFF_MS[0] + 100;
    const flush = await adapter.flushOutbox(clock);
    expect(flush.synced).toBe(1);
    expect(await mediaBox.list('acc-1')).toHaveLength(0);

    // 교정 저장 -> sunday_interviews update + 로컬 스냅샷 즉시 반영
    const polish = await adapter.savePolishedTranscript({
      idempotencyKey: 'idem-polish-w1',
      familyId: 'fam-1',
      week: 1,
      editedTranscript: '우리 골목 끝 구멍가게 앞에 모여서 놀았지.',
    });
    expect(polish.status).toBe('synced');
    expect(adapter.getSnapshot().sundayArchive.find(s => s.week === 1)?.editedTranscript).toBe(
      '우리 골목 끝 구멍가게 앞에 모여서 놀았지.',
    );

    // family_members + presence_events 조회/기록
    const members = await adapter.listFamilyMembers('fam-1');
    expect(members).toHaveLength(1);
    const presence = await adapter.recordPresenceEvent({
      familyId: 'fam-1',
      actorRole: 'parent',
      eventType: 'played_voice',
      targetId: 'frame-1',
    });
    expect(presence.eventType).toBe('played_voice');
    expect(tables.presence_events).toHaveLength(1);

    // RLS 가드: 다른 familyId 접근 즉시 차단 (failed 상태)
    const rlsBlocked = await adapter.sendFamilyLetter({
      idempotencyKey: 'idem-cross-family',
      familyId: 'fam-other-999',
      senderName: '외부인',
      senderRoleLabel: '타인',
      caption: '차단되어야 함',
      hasVoice: false,
    });
    expect(rlsBlocked.status).toBe('failed');
    await expect(adapter.listFamilyMembers('fam-other-999')).rejects.toThrow(RlsGuardError);
  });
});
