// remote-checks.sql 정적 동기화 회귀 테스트(원격 DB 무접촉).
// 보호하는 것:
//   (1) remote-checks.sql의 마이그레이션 하한(max(version) >= '...')이 supabase/migrations의 최신 번호와 같다.
//   (2) 앱(authenticated) 실행 가능 SECURITY DEFINER 함수 수 점검이 admin_followups.test.sql 허용 목록 수와 같다.
//   (3) 응원 문장 적재 개수 점검이 cheer-legal-approved.mjs 승인 목록 수와 같다.
//   (4) 0065~0072 핵심 보안 불변식(care 열 읽기 차단·care_lines_enabled 스위치·내부 전용 함수 실행 차단·answers 직접 DML 차단)이 들어 있다.
//   (5) 읽기 전용 역할(--read-only) 호환: vault.decrypted_secrets 또는 실행 권한이 회수된 내부 함수를 직접 호출하지 않는다.
// 실행: node --test supabase/ops/remote-checks-sync.test.mjs (CI server.yml '운영 스크립트·콘텐츠 게이트')
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {LEGAL_APPROVED_CHEER_KEYS} from './cheer-legal-approved.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const stripComments = (sql) => sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

function latestMigrationVersion() {
  const files = readdirSync(join(root, 'supabase/migrations'))
    .filter((n) => /^\d+_.*\.sql$/.test(n))
    .sort();
  assert.ok(files.length > 0, 'supabase/migrations에 마이그레이션 파일이 있어야 한다');
  return files[files.length - 1].match(/^(\d+)_/)[1];
}

function allowlistedDefinerCount() {
  const sql = stripComments(read('supabase/tests/admin_followups.test.sql'));
  const m = sql.match(/has_function_privilege\('authenticated',\s*p\.oid,\s*'execute'\)\),\s*array\[([^\]]+)\]/i);
  assert.ok(m, 'admin_followups.test.sql에서 authenticated definer 허용 목록을 찾지 못함');
  return [...m[1].matchAll(/'([^']+)'/g)].length;
}

test('remote-checks.sql 마이그레이션 하한이 supabase/migrations 최신 번호와 같다', () => {
  const sql = stripComments(read('supabase/ops/remote-checks.sql'));
  const m = sql.match(/max\(version\)\s*>=\s*'(\d+)'/);
  assert.ok(m, 'remote-checks.sql에서 max(version) >= 하한을 찾지 못함');
  assert.equal(m[1], latestMigrationVersion());
});

test('remote-checks.sql 앱 실행 가능 definer 개수가 admin_followups 허용 목록 수와 같다', () => {
  const sql = stripComments(read('supabase/ops/remote-checks.sql'));
  const m = sql.match(/has_function_privilege\('authenticated',\s*p\.oid,\s*'execute'\)\)\s*=\s*(\d+)/);
  assert.ok(m, 'remote-checks.sql에서 authenticated definer 개수 점검을 찾지 못함');
  const expected = allowlistedDefinerCount();
  assert.equal(Number(m[1]), expected);
  assert.match(sql, new RegExp(`'앱 실행 가능 definer ${expected}개`));
});

test('remote-checks.sql 응원 문장 적재 개수가 법률 승인 키 수와 같다', () => {
  const sql = stripComments(read('supabase/ops/remote-checks.sql'));
  const m = sql.match(/from public\.cheer_texts\)\s*=\s*(\d+)/);
  assert.ok(m, 'remote-checks.sql에서 cheer_texts 개수 점검을 찾지 못함');
  assert.equal(Number(m[1]), LEGAL_APPROVED_CHEER_KEYS.length);
});

test('remote-checks.sql이 0065·0068·0069·0072·0073·0074 보안 불변식을 모두 점검한다', () => {
  const sql = stripComments(read('supabase/ops/remote-checks.sql'));
  // 0065: content_questions care_a·care_b 열 직접 읽기 차단 + care_lines_enabled 스위치
  assert.match(sql, /has_column_privilege\(r\.role,\s*'public\.content_questions',\s*col\.name,\s*'select'\)/);
  assert.match(sql, /'care_a',\s*'care_b'/);
  assert.match(sql, /name\s*=\s*'care_lines_enabled'/);
  // 0065·0068·0069: 내부 전용 게이트 함수 실행 권한 회수
  assert.match(sql, /'public\.care_lines_visible\(uuid\)'/);
  assert.match(sql, /'public\.parent_month_scope\(uuid\)'/);
  assert.match(sql, /'public\.consent_versions\(\)'/);
  // 0072: answers 직접 쓰기 차단
  assert.match(sql, /has_table_privilege\(r\.role,\s*'public\.answers',\s*pr\.priv\)/);
  // 0073: family_letters·parent_voice_replies 직접 쓰기 차단 + family-media 비공개 버킷 + 정리 큐 service_role 전용
  assert.match(sql, /'public\.family_letters',\s*'public\.parent_voice_replies'/);
  assert.match(sql, /has_table_privilege\(r\.role,\s*tbl\.name,\s*pr\.priv\)/);
  assert.match(sql, /tablename\s+in\s*\('family_letters',\s*'parent_voice_replies'\)/);
  assert.match(sql, /from\s+storage\.buckets[\s\S]*id\s*=\s*'family-media'[\s\S]*not\s+public[\s\S]*file_size_limit\s*=\s*524288/);
  assert.match(sql, /'public\.family_media_delete_claim\(int\)'/);
  assert.match(sql, /'public\.family_media_delete_record\(bigint,boolean,text\)'/);
  assert.match(sql, /'public\.family_media_delete_queue'/);
  // 0074: 5번째 pg_cron 잡(family-media-cleanup) + family_media_cleanup_kick service_role 전용
  assert.match(sql, /jobname\s+in\s*\('purge-expired-data',\s*'push-daily',\s*'push-events',\s*'kakao-unlink',\s*'family-media-cleanup'\)\)\s*=\s*5/);
  assert.match(sql, /'public\.family_media_cleanup_kick\(timestamptz\)'/);
});

test('remote-checks.sql은 읽기 전용 역할로 실행할 수 없는 복호화 뷰·내부 함수 직접 호출이 없다', () => {
  const sql = stripComments(read('supabase/ops/remote-checks.sql'));
  const withoutStrings = sql.replace(/'(?:''|[^'])*'/g, "''");
  assert.doesNotMatch(withoutStrings, /\bvault\.decrypted_secrets\b/i);
  assert.doesNotMatch(withoutStrings, /public\.(?:care_lines_visible|parent_month_scope|consent_versions|stale_anonymous_users)\s*\(/i);
  // server_flags 읽기는 모두 RLS 우회 여부(rolbypassrls or rolsuper)로 감싼다
  const flagNames = new Set([...sql.matchAll(/from\s+public\.server_flags\s+where\s+name\s*=\s*'([^']+)'/g)].map((m) => m[1]));
  assert.ok(flagNames.size >= 3, 'server_flags 점검은 고유 플래그 3종 이상이어야 한다');
  for (const name of ['dev_reset_enabled', 'pass_on_store_enabled', 'care_lines_enabled']) {
    assert.ok(flagNames.has(name), `server_flags 점검에 ${name}이 빠져 있다`);
  }
  assert.ok((sql.match(/rolbypassrls\s+or\s+rolsuper/g) ?? []).length >= 4);
});
