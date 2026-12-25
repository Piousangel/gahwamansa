// 실행: node --test supabase/functions/_shared/familyMediaCleanup.test.mts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyStorageDelete,
  isValidFamilyMediaPath,
  runFamilyMediaCleanup,
} from './familyMediaCleanup.mts';

const VALID_M4A =
  '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.m4a';
const VALID_JPG =
  '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/44444444-4444-4444-8444-444444444444.jpg';

test('isValidFamilyMediaPath: 정상 3-UUID .m4a/.jpg만 허용하고 ..·경로 탈출·타 확장자 거부', () => {
  assert.equal(isValidFamilyMediaPath(VALID_M4A), true);
  assert.equal(isValidFamilyMediaPath(VALID_JPG), true);
  for (const bad of [
    '',
    '../secret.m4a',
    '11111111-1111-4111-8111-111111111111/../22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.m4a',
    `/${VALID_M4A}`,
    VALID_M4A.replace('.m4a', '.png'),
    VALID_M4A.replace('.m4a', '.m4a?x=1'),
    'not-a-uuid/2/3.jpg',
    null,
    undefined,
  ]) {
    assert.equal(isValidFamilyMediaPath(bad), false, `거부되어야 함: ${String(bad)}`);
  }
});

test('classifyStorageDelete: 200·204·404 및 400(statusCode 404/not_found)은 deleted(멱등), Bucket not found·5xx·403은 retry', () => {
  assert.equal(classifyStorageDelete(200, [{ name: VALID_M4A }]), 'deleted');
  assert.equal(classifyStorageDelete(200, []), 'deleted');
  assert.equal(classifyStorageDelete(204, null), 'deleted');
  assert.equal(classifyStorageDelete(404, { error: 'not_found' }), 'deleted');
  assert.equal(classifyStorageDelete(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }), 'deleted');
  // Low-2: 버킷 자체가 없는 400/404 응답은 삭제 완료로 오분류하지 않고 retry로 남긴다
  assert.equal(classifyStorageDelete(404, { error: 'Bucket not found' }), 'retry');
  assert.equal(classifyStorageDelete(404, { message: 'bucket not found' }), 'retry');
  assert.equal(classifyStorageDelete(400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }), 'retry');
  assert.equal(classifyStorageDelete(401, null), 'retry');
  assert.equal(classifyStorageDelete(403, null), 'retry');
  assert.equal(classifyStorageDelete(500, { message: 'boom' }), 'retry');
  assert.equal(classifyStorageDelete(503, null), 'retry');
});

test('runFamilyMediaCleanup: 큐가 비면 Storage 호출 없이 {claimed:0,deleted:0,failed:0}', async () => {
  let fetchCalled = 0;
  const res = await runFamilyMediaCleanup({
    rpc: async (name) => {
      assert.equal(name, 'family_media_delete_claim');
      return [];
    },
    supabaseUrl: 'https://example.supabase.co',
    serviceHeaders: { apikey: 'sb_secret_test' },
    fetchFn: (async () => {
      fetchCalled++;
      return new Response('', { status: 200 });
    }) as unknown as typeof fetch,
  });
  assert.deepEqual(res, { claimed: 0, deleted: 0, failed: 0 });
  assert.equal(fetchCalled, 0);
});

test('runFamilyMediaCleanup: 200·404 멱등 성공, 비정상 경로(..) 거부, 500·네트워크 오류 재시도 기록(비밀값 미노출)', async () => {
  const rpcCalls: { name: string; args: Record<string, unknown> }[] = [];
  const fetchCalls: { url: string; method: string; body: string; apikey: string }[] = [];

  const rpc = async (name: string, args: Record<string, unknown>) => {
    rpcCalls.push({ name, args });
    if (name === 'family_media_delete_claim') {
      return [
        { id: 1, bucket_id: 'family-media', object_path: VALID_M4A, reason: 'consent_withdrawn', attempts: 1 },
        { id: 2, bucket_id: 'family-media', object_path: VALID_JPG, reason: 'expired', attempts: 1 },
        { id: 3, bucket_id: 'family-media', object_path: '../evil/escape.m4a', reason: 'row_deleted', attempts: 1 },
        { id: 4, bucket_id: 'other-bucket', object_path: VALID_M4A, reason: 'row_deleted', attempts: 1 },
        {
          id: 5,
          bucket_id: 'family-media',
          object_path: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/cccccccc-cccc-4ccc-8ccc-cccccccccccc.m4a',
          reason: 'account_deleted',
          attempts: 1,
        },
        {
          id: 6,
          bucket_id: 'family-media',
          object_path: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/dddddddd-dddd-4ddd-8ddd-dddddddddddd.jpg',
          reason: 'account_deleted',
          attempts: 1,
        },
      ];
    }
    return { ok: true, status: args.p_ok ? 'deleted' : 'retry' };
  };

  const fetchFn = (async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    const body = String(init.body ?? '');
    fetchCalls.push({ url, method: String(init.method), body, apikey: headers.apikey });
    if (body.includes(VALID_M4A)) return new Response(JSON.stringify([{ name: VALID_M4A }]), { status: 200 });
    if (body.includes(VALID_JPG)) return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 });
    if (body.includes('cccccccc')) return new Response('secret_token_should_not_leak', { status: 502 });
    throw new Error('ECONNRESET secret_token_should_not_leak');
  }) as unknown as typeof fetch;

  const summary = await runFamilyMediaCleanup({
    rpc,
    supabaseUrl: 'https://proj.supabase.co/',
    serviceHeaders: { apikey: 'sb_secret_dummy_key' },
    fetchFn,
  });

  assert.deepEqual(summary, { claimed: 6, deleted: 2, failed: 4 });
  // 비정상 경로(id=3)·잘못된 버킷(id=4)은 Storage 요청을 아예 보내지 않는다
  assert.equal(fetchCalls.length, 4);
  for (const c of fetchCalls) {
    assert.equal(c.url, 'https://proj.supabase.co/storage/v1/object/family-media');
    assert.equal(c.method, 'DELETE');
    assert.equal(c.apikey, 'sb_secret_dummy_key');
  }
  assert.deepEqual(JSON.parse(fetchCalls[0].body), { prefixes: [VALID_M4A] });

  const records = rpcCalls.filter((c) => c.name === 'family_media_delete_record').map((c) => c.args);
  assert.deepEqual(records, [
    { p_id: 1, p_ok: true, p_err: null },
    { p_id: 2, p_ok: true, p_err: null },
    { p_id: 3, p_ok: false, p_err: 'invalid_path' },
    { p_id: 4, p_ok: false, p_err: 'invalid_path' },
    { p_id: 5, p_ok: false, p_err: 'http_502' },
    { p_id: 6, p_ok: false, p_err: 'network_error' },
  ]);
  // 오류 기록에 비밀값·응답 원문이 절대 포함되지 않는다
  assert.ok(!JSON.stringify(records).includes('secret_token'));
  assert.ok(!JSON.stringify(records).includes('sb_secret'));
});

test('runFamilyMediaCleanup(Low-1): 삭제 성공 후 record RPC가 실패해도 network_error로 재기록하지 않고 나머지 배치를 계속 처리한다', async () => {
  const recordCalls: Record<string, unknown>[] = [];
  const rpc = async (name: string, args: Record<string, unknown>) => {
    if (name === 'family_media_delete_claim') {
      return [
        { id: 10, bucket_id: 'family-media', object_path: VALID_M4A, reason: 'consent_withdrawn', attempts: 1 },
        { id: 11, bucket_id: 'family-media', object_path: VALID_JPG, reason: 'expired', attempts: 1 },
      ];
    }
    recordCalls.push(args);
    if (args.p_id === 10) {
      throw new Error('rpc_failed:family_media_delete_record:503');
    }
    return { ok: true, status: 'deleted' };
  };

  const fetchFn = (async () => new Response(JSON.stringify([{ name: VALID_M4A }]), { status: 200 })) as unknown as typeof fetch;

  const summary = await runFamilyMediaCleanup({
    rpc,
    supabaseUrl: 'https://proj.supabase.co',
    serviceHeaders: { apikey: 'sb_secret_dummy_key' },
    fetchFn,
  });

  assert.deepEqual(summary, { claimed: 2, deleted: 1, failed: 1 });
  // id=10은 p_ok=true 1회만 호출되고 network_error로 재호출되지 않으며, id=11도 정상 처리된다
  assert.deepEqual(recordCalls, [
    { p_id: 10, p_ok: true, p_err: null },
    { p_id: 11, p_ok: true, p_err: null },
  ]);
});
