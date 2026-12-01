// 실행: node --test supabase/ops/staging-tester-reset.test.mjs   (네트워크·DB 없음, 글자만 읽음 — CI server.yml '운영 스크립트·콘텐츠 게이트')
// 보호하는 것: staging 테스터 v5 동의·답 초기화 SQL(staging-tester-v6-reset-2026-12-01.sql)의 안전 모양.
//   (1) [B]는 한 트랜잭션이고, **가드와 모든 쓰기가 do 블록 하나**다(#311 QA-3 H1 — 선택 실행·아랫부분 재실행으로 가드를 건너뛰는 길 없음).
//       do 블록 밖은 begin·set_config·select·commit뿐. 블록 안에서 가드 4갈래가 첫 쓰기보다 먼저.
//   (2) 저장소에는 자리표시만 있다(실제 ref를 적어 커밋하지 않음) — 오너가 SQL Editor에서 바꾼다.
//   (3) 대상 조건이 [A]·[B]·[C] 모두 같은 게이트(parent_month_scope)·심사 가족 제외를 쓴다(세는 것과 지우는 것이 어긋나지 않게).
//   (4) 답·② 원문을 백업하지 않는다(#311 M1, 리드 결정) — 기록 표는 개수·옛 버전·시각만, 권한 회수 + RLS. [D] 파기는 주석.
// 실제 DB 실행(가드 다섯 갈래·부분 실행·본 실행·멱등)은 supabase/ops/tester-reset-check.sh(임시 스택).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const SQL = readFileSync(fileURLToPath(new URL('./staging-tester-v6-reset-2026-12-01.sql', import.meta.url)), 'utf8');
const section = (k) => {
  const start = SQL.indexOf(`\n-- [${k}]`);
  assert.ok(start >= 0, `절 [${k}] 없음`);
  const next = SQL.indexOf('\n-- [', start + 1);
  return SQL.slice(start, next < 0 ? undefined : next);
};
// 주석 줄을 뺀 실행문(줄 끝 주석도 지움)
const code = (s) => s.split('\n').filter((l) => !l.trim().startsWith('--')).map((l) => l.replace(/\s+--.*$/, '')).join('\n');
const WRITE = /\b(insert\s+into|update\s+public|delete\s+from|create\s+(temp\s+)?table|alter\s+table|revoke|grant|drop|truncate|for\s+update)\b/i;

function splitB() {
  const b = code(section('B'));
  const s = b.indexOf('do $$');
  const e = b.indexOf('end $$;');
  assert.ok(s >= 0 && e > s, '[B]에 do 블록 하나');
  assert.equal(b.indexOf('do $$', s + 1), -1, 'do 블록은 하나뿐');
  return {b, block: b.slice(s, e), outside: b.slice(0, s) + b.slice(e + 'end $$;'.length)};
}

test('[B] 한 트랜잭션 — begin으로 시작해 commit으로 끝나고 중간에 다른 commit·rollback 없음', () => {
  const b = code(section('B')).trim();
  assert.match(b, /^begin;/);
  assert.match(b, /commit;$/);
  assert.equal((b.match(/\b(commit|rollback);/g) ?? []).length, 1);
});

test('[B] do 블록 밖에는 쓰기가 없다 — 가드를 빼고 쓰기만 실행할 길이 없음(H1)', () => {
  const {outside} = splitB();
  assert.doesNotMatch(outside, WRITE);
  const stmts = outside.split(';').map((x) => x.trim()).filter(Boolean);
  for (const st of stmts) assert.match(st, /^(begin|commit|select)\b/i, `do 블록 밖 문장은 begin·select·commit만: ${st.slice(0, 60)}`);
});

test('[B] do 블록 안에서 가드 4갈래가 첫 쓰기·잠금보다 먼저 — ref 형식, Vault project_url 대조, dev_reset_enabled', () => {
  const {block} = splitB();
  const firstWrite = block.search(/\b(insert\s+into|update\s+public|delete\s+from|create\s+(temp\s+)?table|alter\s+table|revoke|perform\s+1\s+from)\b/i);
  const lastRaise = block.lastIndexOf('raise exception');
  assert.ok(firstWrite > 0 && lastRaise > 0 && lastRaise < firstWrite, '모든 raise가 첫 쓰기 앞');
  const guard = block.slice(0, firstWrite);
  assert.match(guard, /\^\[a-z\]\{20\}\$/, 'ref 형식(소문자 20자) 검사');
  assert.match(guard, /vault\.decrypted_secrets where name = 'project_url'/);
  assert.match(guard, /'https:\/\/' \|\| v_ref \|\| '\.supabase\.co'/);
  assert.match(guard, /server_flag\('dev_reset_enabled'\)/);
  assert.equal((guard.match(/raise exception/g) ?? []).length, 4, '멈춤 4갈래(형식·Vault 없음·주소 다름·스위치 꺼짐)');
  assert.equal((block.match(/raise exception/g) ?? []).length, 4, '가드 밖 raise 없음');
});

test('저장소에는 자리표시만 — 실제 ref(소문자 20자)를 적어 커밋하지 않는다', () => {
  assert.match(section('B'), /set_config\('bumo\.reset_ref', '<staging-ref>', true\)/);
  assert.doesNotMatch(code(SQL), /'[a-z]{20}'/);
  assert.doesNotMatch(SQL, /[a-z]{20}\.supabase\.co/);
});

test('대상 조건이 [A]·[B]·[C]에서 같다 — parent_month_scope 미통과 + 동의 중 + 심사 가족 제외', () => {
  const cond = /p\.role = 'parent' and p\.consented_at is not null and not f\.is_review and not public\.parent_month_scope\(p\.id\)/;
  assert.match(section('A'), cond);
  assert.equal((section('B').match(new RegExp(cond.source, 'g')) ?? []).length, 3, '[B] 잠금 + 대상 표 + 남은 대상 확인');
  assert.match(section('C'), /not public\.parent_month_scope\(p\.id\) and not f\.is_review/);
});

test('[B] 잠근 뒤 대상을 정한다(L1) — for update가 대상 표 만들기보다 먼저', () => {
  const {block} = splitB();
  const lock = block.search(/for update of p/);
  assert.ok(lock > 0 && lock < block.indexOf('create temp table _reset_targets'));
});

test('답·② 원문을 백업하지 않는다(M1) — 기록 표는 개수·옛 버전·시각만, 권한 회수 + RLS, [D]는 주석', () => {
  const {block} = splitB();
  assert.doesNotMatch(block, /\(like public\.(answers|recall_picks|pass_on_picks)\)/);
  assert.doesNotMatch(block, /select\s+[a-z]\.\*/i, '원문 행 복사(select x.*) 없음');
  assert.match(block, /create table if not exists public\._backup_tester_v6_20261201\s*\(profile_id uuid, family_id uuid, is_test boolean, old_consented_at timestamptz, old_consent_version text,\s*answers_deleted int, recall_deleted int, pass_on_deleted int, reset_at timestamptz\)/);
  const lastBackup = block.indexOf('insert into public._backup_tester_v6_20261201');
  for (const w of ['update public.notification_queue', 'delete from public.answers', 'update public.profiles']) {
    assert.ok(block.indexOf(w) > lastBackup, `${w}는 개수 기록 뒤`);
  }
  assert.match(block, /revoke all on public\._backup_tester_v6_20261201 from public, anon, authenticated, service_role;/);
  assert.match(block, /alter table public\._backup_tester_v6_20261201 enable row level security/);
  assert.equal(code(section('D')).trim(), '', '[D]는 주석만(실행은 2027-01-01 사람이)');
  assert.match(section('D'), /drop table public\._backup_tester_v6_20261201;/);
});

test('[A]·[C]는 읽기만, [A]는 형식 밖 버전 칸(bad_format)을 보여 준다(L3)', () => {
  for (const k of ['A', 'C']) assert.doesNotMatch(code(section(k)), /\b(insert|update|delete|drop|create|alter|truncate)\b/i, `[${k}]`);
  assert.match(section('A'), /consent_version !~ '\^v\[0-9\]\{1,3\}\$'\) as bad_format/);
});
