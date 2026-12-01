// 실행: node --test supabase/ops/publish-batch.test.mjs   (네트워크·DB 없음, 글자만 읽음)
// 보호하는 것(대기열 91, #317 QA-1 L1 — 0070 admin_publish_content가 care_a·care_b·② 보기를 같이 받음):
//   (1) publish-content.mjs --from-seed 가 시드 SQL에서 뽑는 묶음 = 시드 글자 그대로, 날마다 사진·질문·care 2·② 보기 3이 다 있음(15~63일).
//   (2) 한 날이라도 빠지면(② 보기 파일을 안 넘김 등) 묶음을 만들지 않는다(반쪽 게시 방지 — 업로드 전에 멈춤).
//   (3) 뽑은 묶음은 게이트(content-gate.mjs)의 care·② 보기 모양 검사를 통과한다.
//   (4) 0070 recall_label_ok 금지어 정규식 = seed_recall_options.sql 사전 확인 정규식(글자까지) — 두 목록이 어긋나지 않게.
//   (5) 0070 down 파일의 함수 본문 = 0044 정의(되돌리면 정확히 그 전으로).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {batchFromSeed, parseDays, parseSeed} from '../../scripts/photos/seed-batch.mjs';
import {checkBatch} from '../../scripts/photos/content-gate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const mig = (part) => read(`supabase/migrations/${readdirSync(join(root, 'supabase/migrations')).find((f) => f.includes(part))}`);

const S30 = read('supabase/seed_content_30d.sql');
const SR = read('supabase/seed_recall_options.sql');
const S60 = read('supabase/seed_content_60d.sql');
const SWAP = read('supabase/seed_content_60d_winter_swap.sql');
const M70 = mig('_publish_care_recall');
const range = (a, b) => Array.from({length: b - a + 1}, (_, i) => a + i);
// 게이트가 검수표 줄 없는 날은 필드 검사 전에 건너뛰므로, 모든 날을 '검수 완료'로 채운 가짜 검수표로 필드 검사까지 돌린다
const H = 'a'.repeat(64);
const gate = (batch) => checkBatch(batch, {
  rows: new Map(batch.map((e) => [e.day_index, {file: e.photo, sha256: H, date: '2026-12-02', reviewer: '시험', checks: {a: true}}])),
  duplicates: [],
}, batch[0].day_index - 1, Object.fromEntries(batch.map((e) => [e.photo, H])));

test('--days 형식', () => {
  assert.deepEqual(parseDays('31-33'), [31, 32, 33]);
  assert.deepEqual(parseDays('61,63'), [61, 63]);
  assert.throws(() => parseDays('33-31'));
  assert.throws(() => parseDays('31~33'));
});

test('31~63일: 시드에서 사진·질문·care 2·② 보기 3을 글자 그대로 뽑는다', () => {
  const batch = batchFromSeed(S60 + SWAP, range(31, 63));
  assert.equal(batch.length, 33);
  const d31 = batch[0];
  assert.deepEqual(d31, {
    day_index: 31, photo: 'day-31.jpg', caption: '화롯가 저녁', keyword: '화로',
    recall_questions: ['화롯가에 둘러앉아 보신 적 있으세요?', '화롯가에 앉으면 무엇을 하고 싶으세요?'],
    option_a: '군밤', option_b: '군고구마', prompt: '겨울 간식은요?',
    starter_a: '군밤 파는 곳 중 가 보고 싶은 데가 있는지 여쭤봐요', starter_b: '군고구마는 어떻게 구워야 맛있는지 여쭤봐요',
    care_a: '군밤 한 봉지 사 가기', care_b: '군고구마 같이 구워 먹기', recall_options: ['아랫목', '함박눈', '문풍지'],
  });
  assert.deepEqual(batch.at(-1).recall_options, ['심지', '불빛', '밤바람'], '63일(44R 대체)');
  for (const e of batch) {
    for (const f of ['caption', 'keyword', 'option_a', 'option_b', 'prompt', 'starter_a', 'starter_b', 'care_a', 'care_b']) assert.ok(e[f], `${e.day_index} ${f}`);
    assert.equal(e.recall_options.length, 3, `${e.day_index} ② 보기`);
    assert.equal(e.recall_questions.length, 2, `${e.day_index} ① 질문`);
  }
});

test('15~30일: 30d 시드 + ② 보기 적재 SQL을 함께 넘기면 묶음이 된다', () => {
  const batch = batchFromSeed(S30 + SR, range(15, 30));
  assert.equal(batch.length, 16);
  assert.deepEqual(batch[0].recall_options, ['대파', '뻥튀기', '엿장수']);
  assert.equal(batch[0].care_a, '가까운 시장 같이 구경 가기');
});

test('반쪽 묶음 금지: ② 보기 파일을 빼거나 없는 날을 고르면 멈춘다', () => {
  assert.throws(() => batchFromSeed(S30, [15]), /② 보기/);
  assert.throws(() => batchFromSeed(S60, [61]), /사진 행/);
  assert.throws(() => parseSeed(S60 + S60), /두 번/, '같은 파일을 두 번 넘겨도 어느 쪽인지 모르니 멈춘다');
});

test('뽑은 묶음은 게이트를 통과한다(15~63일, 겹침은 아래 알려진 두 날만)', () => {
  const batch = [...batchFromSeed(S30 + SR, range(15, 30)), ...batchFromSeed(S60 + SWAP, range(31, 63))];
  assert.deepEqual(gate(batch).filter((p) => !p.includes('recall_overlap')), []);
});

// 알려진 겹침(이 PR에서 발견, 라이터·리드 판단 대기): 1~30일 적재 SQL 규칙(③ 보기 띄어 쓴 낱말 단위 포함 관계)을 31~63일에 처음 대 보니 두 날이 걸린다.
//   46 '강바람' ↔ ③ '강 경치'의 '강' · 49 '꽃삽' ↔ ③ '꽃 화분'의 '꽃'. 게시 함수(0070)·게이트가 이 두 날을 거부한다(45일까지·47~48일은 게시 가능).
//   ② 보기나 ③ 보기를 고치면 이 목록에서 빼고, 규칙을 바꾸기로 하면(예: 한 글자 낱말 제외) 0070 함수·게이트·적재 SQL을 같이 바꾼다.
test('② 보기 겹침: 15~63일 중 알려진 두 날(46·49)만 걸린다', () => {
  const batch = [...batchFromSeed(S30 + SR, range(15, 30)), ...batchFromSeed(S60 + SWAP, range(31, 63))];
  const overlaps = gate(batch).filter((p) => p.includes('recall_overlap'));
  assert.deepEqual(overlaps.map((p) => p.match(/^day (\d+)/)[1]), ['46', '49']);
});

test('recall_label_ok 금지어 = seed_recall_options.sql 사전 확인 금지어(글자까지)', () => {
  const fromSeed = SR.match(/replace\(label, '조약', ''\)\s*~ '([^']+)'/)[1];
  const fromMig = M70.match(/replace\(p_label, '조약', ''\)\s*!~ '([^']+)'/)[1];
  assert.ok(fromSeed.startsWith('기억|'));
  assert.equal(fromMig, fromSeed);
});

test('0070 down 파일은 admin_publish_content를 0044 정의 그대로 되돌린다', () => {
  const body = (sql) => {
    const i = sql.indexOf('create or replace function public.admin_publish_content');
    return sql.slice(i, sql.indexOf('end $$;', i) + 'end $$;'.length);
  };
  const down = read('supabase/down/20261116000070_publish_care_recall.down.sql');
  assert.equal(body(down), body(mig('_kakao_rereview')));
  assert.match(down, /drop function if exists public\.recall_label_ok\(text\)/);
  assert.match(M70, /revoke execute on function public\.recall_label_ok\(text\) from public, anon, authenticated/);
});
