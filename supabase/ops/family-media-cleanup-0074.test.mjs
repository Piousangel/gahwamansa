// 0074 가족 미디어 스토리지 정리 cron + Edge Function 정적 계약·보안 불변식 테스트(원격 DB 무접촉).
// 보호하는 것:
//   (1) 0074 마이그레이션이 push_kick 허용 목록에 family-media-cleanup을 추가하되 0047 D6 권한 회수(public/anon/authenticated/service_role)를 유지한다.
//   (2) family_media_cleanup_kick(timestamptz)이 SECURITY DEFINER + set search_path = '' + service_role 전용이며, 직접 net.http_post나 vault를 호출하지 않고 push_kick만 부른다.
//   (3) pg_cron 잡 'family-media-cleanup' ('*/15 * * * *') 등록 및 supabase/down/0074*.down.sql이 한 트랜잭션으로 unschedule·drop·push_kick 복원을 수행한다.
//   (4) supabase/config.toml에 [functions.family-media-cleanup] verify_jwt = false가 등록되고, Edge Function 진입점이 POST 전용·x-cron-secret 상수시간 검증(safeEqual)을 강제한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const stripComments = (sql) => sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();

const MIG_PATH = 'supabase/migrations/20261116000074_family_media_cleanup_cron.sql';
const DOWN_PATH = 'supabase/down/20261116000074_family_media_cleanup_cron.down.sql';
const FN_PATH = 'supabase/functions/family-media-cleanup/index.ts';
const CONFIG_PATH = 'supabase/config.toml';

test('0074 마이그레이션은 push_kick 허용 목록·권한 회수(0047 D6)·family_media_cleanup_kick·15분 pg_cron을 안전하게 설정한다', () => {
  const sql = norm(stripComments(read(MIG_PATH)));
  assert.match(sql, /create or replace function public\.push_kick\(p_function text\) returns jsonb[\s\S]*?security definer set search_path = ''/);
  assert.match(sql, /'push-daily',\s*'push-events',\s*'kakao-unlink',\s*'family-media-cleanup'/);
  assert.match(sql, /revoke execute on function public\.push_kick\(text\) from public, anon, authenticated, service_role;/);

  const kickMatch = sql.match(/create function public\.family_media_cleanup_kick\(p_now timestamptz default now\(\)\) returns jsonb[\s\S]*?as \$\$([\s\S]*?)\$\$;/);
  assert.ok(kickMatch, 'family_media_cleanup_kick 정의를 찾지 못함');
  assert.match(sql, /create function public\.family_media_cleanup_kick\(p_now timestamptz default now\(\)\) returns jsonb language plpgsql security definer set search_path = ''/);
  // family_media_cleanup_kick은 직접 pg_net이나 vault를 건드리지 않고 push_kick만 호출한다(key_hygiene 불변식)
  assert.doesNotMatch(kickMatch[1], /net\.http_/);
  assert.doesNotMatch(kickMatch[1], /vault\.decrypted_secrets/);
  assert.match(kickMatch[1], /return public\.push_kick\('family-media-cleanup'\);/);

  assert.match(sql, /revoke execute on function public\.family_media_cleanup_kick\(timestamptz\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.family_media_cleanup_kick\(timestamptz\) to service_role;/);
  assert.match(sql, /select cron\.schedule\('family-media-cleanup',\s*'\*\/15 \* \* \* \*',\s*'select public\.family_media_cleanup_kick\(\)'\);/);
});

test('0074 down 파일은 한 트랜잭션으로 cron 해제·kick 삭제·push_kick 복원을 수행한다', () => {
  const down = norm(stripComments(read(DOWN_PATH)));
  assert.match(down, /^begin;[\s\S]*commit;$/);
  assert.match(down, /select cron\.unschedule\('family-media-cleanup'\)/);
  assert.match(down, /drop function if exists public\.family_media_cleanup_kick\(timestamptz\);/);
  assert.match(down, /create or replace function public\.push_kick\(p_function text\)[\s\S]*?'push-daily',\s*'push-events',\s*'kakao-unlink'\)/);
  assert.match(down, /revoke execute on function public\.push_kick\(text\) from public, anon, authenticated, service_role;/);
});

test('family-media-cleanup Edge Function은 config.toml verify_jwt=false 및 x-cron-secret 상수시간 검증을 강제한다', () => {
  const toml = read(CONFIG_PATH);
  assert.match(toml, /\[functions\.family-media-cleanup\]\s*\nverify_jwt\s*=\s*false/);

  const fn = read(FN_PATH);
  assert.match(fn, /req\.method\s*!==\s*'POST'/);
  assert.match(fn, /safeEqual\s*\(\s*req\.headers\.get\('x-cron-secret'\)/);
  assert.match(fn, /status:\s*403/);
  assert.match(fn, /runFamilyMediaCleanup/);
});
