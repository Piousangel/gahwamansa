// 실행: node --test supabase/ops/staging-tester-reset.test.mjs   (네트워크·DB 없음, 글자만 읽음 — CI server.yml '운영 스크립트·콘텐츠 게이트')
// 보호하는 것: staging 테스터 v5 동의·답 초기화 SQL(staging-tester-v6-reset-2026-12-01.sql)의 안전 모양.
//   (1) [B]는 한 트랜잭션이고, 가드(ref 형식·Vault project_url 대조·dev_reset_enabled)가 어떤 쓰기보다 먼저다.
//   (2) 저장소에는 자리표시만 있다(실제 ref를 적어 커밋하지 않음) — 오너가 SQL Editor에서 바꾼다.
//   (3) 대상 조건이 [A]·[B]·[C] 모두 같은 게이트(parent_month_scope)·심사 가족 제외를 쓴다(세는 것과 지우는 것이 어긋나지 않게).
//   (4) 백업이 삭제·갱신보다 먼저, 백업 표는 앱·anon·서비스 역할 권한 회수 + RLS. [D] 파기는 주석(날짜 되면 사람이 실행).
// 실제 DB 실행(가드 다섯 갈래·본 실행·멱등)은 supabase/ops/tester-reset-check.sh(임시 스택).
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
// 주석 줄을 뺀 실행문
const code = (s) => s.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

test('[B] 한 트랜잭션 — begin으로 시작해 commit으로 끝나고 중간에 다른 commit·rollback 없음', () => {
  const b = code(section('B')).trim();
  assert.match(b, /^begin;/);
  assert.match(b, /commit;$/);
  assert.equal((b.match(/\b(commit|rollback);/g) ?? []).length, 1);
});

test('[B] 가드가 어떤 쓰기보다 먼저 — ref 형식, Vault project_url 대조, dev_reset_enabled', () => {
  const b = code(section('B'));
  const guardEnd = b.indexOf('end $$;');
  const firstWrite = b.search(/\b(insert into|update public|delete from|create table if not exists)\b/);
  assert.ok(guardEnd > 0 && firstWrite > guardEnd, '가드 do 블록 뒤에만 쓰기');
  const guard = b.slice(0, guardEnd);
  assert.match(guard, /\^\[a-z\]\{20\}\$/, 'ref 형식(소문자 20자) 검사');
  assert.match(guard, /vault\.decrypted_secrets where name = 'project_url'/);
  assert.match(guard, /'https:\/\/' \|\| v_ref \|\| '\.supabase\.co'/);
  assert.match(guard, /server_flag\('dev_reset_enabled'\)/);
  assert.equal((guard.match(/raise exception/g) ?? []).length, 4, '멈춤 4갈래(형식·Vault 없음·주소 다름·스위치 꺼짐)');
});

test('저장소에는 자리표시만 — 실제 ref(소문자 20자)를 적어 커밋하지 않는다', () => {
  assert.match(section('B'), /set_config\('bumo\.reset_ref', '<staging-ref>', true\)/);
  assert.doesNotMatch(code(SQL), /'[a-z]{20}'/);
  assert.doesNotMatch(SQL, /[a-z]{20}\.supabase\.co/);
});

test('대상 조건이 [A]·[B]·[C]에서 같다 — parent_month_scope 미통과 + 동의 중 + 심사 가족 제외', () => {
  const cond = /p\.role = 'parent' and p\.consented_at is not null and not f\.is_review and not public\.parent_month_scope\(p\.id\)/;
  assert.match(section('A'), cond);
  assert.equal((section('B').match(new RegExp(cond.source, 'g')) ?? []).length, 2, '[B] 대상 표 + 남은 대상 확인');
  assert.match(section('C'), /not public\.parent_month_scope\(p\.id\) and not f\.is_review/);
});

test('백업이 삭제·갱신보다 먼저, 백업 표는 권한 회수 + RLS, [D] 파기는 주석', () => {
  const b = code(section('B'));
  const lastBackup = b.lastIndexOf('insert into public._backup_tester_v6_20261201_');
  for (const w of ['update public.notification_queue', 'delete from public.answers', 'update public.profiles']) {
    assert.ok(b.indexOf(w) > lastBackup, `${w}는 백업 뒤`);
  }
  for (const t of ['profiles', 'answers', 'recall', 'pass_on']) {
    assert.match(b, new RegExp(`public\\._backup_tester_v6_20261201_${t}`));
    assert.match(b, new RegExp(`alter table public\\._backup_tester_v6_20261201_${t} enable row level security`));
  }
  assert.match(b, /from public, anon, authenticated, service_role;/);
  assert.equal(code(section('D')).trim(), '', '[D]는 주석만(실행은 2027-01-01 사람이)');
  assert.match(section('D'), /drop table public\._backup_tester_v6_20261201_profiles/);
});

test('[A]·[C]는 읽기만', () => {
  for (const k of ['A', 'C']) assert.doesNotMatch(code(section(k)), /\b(insert|update|delete|drop|create|alter|truncate)\b/i, `[${k}]`);
});
