// 0073 가족 사진·음성 편지 및 1탭 어르신 음성 답장 정적 계약·보안 불변식 테스트(원격 DB 무접촉).
// 보호하는 것:
//   (1) Private Storage 버킷 family-media(public=false, 512KB, audio/mp4·image/jpeg) + H-1 강화 Storage RLS(can_read_family_media, 어르신 consent+m4a, UPDATE 금지).
//   (2) 독립 테이블 family_letters·parent_voice_replies·family_media_delete_queue 생성(기존 cheers 무변경) + 0072 직접 DML 차단 승계.
//   (3) SECURITY DEFINER RPC 6개(authenticated: send_family_letter·get_parent_latest_letter·mark_family_letters_read·save_parent_voice_reply·get_child_voice_replies·can_read_family_media)
//       + service_role 전용 2개(family_media_delete_claim·family_media_delete_record).
//   (4) M-2 AFTER DELETE 단일화 트리거(enqueue_family_media_delete) + withdraw_consent·account_delete_core·admin_delete_answers·dev_reset_today·purge_expired_data 동기화.
//   (5) 0073 down 파일이 한 트랜잭션으로 모든 정책·트리거·RPC·표·제약을 깔끔히 롤백한다.
//   (6) app/src 어디에서도 .from('family_letters')·.from('parent_voice_replies') 직접 표 접근이 0건이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const stripComments = (sql) => sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();

function walkTs(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkTs(p, out);
    else if (/\.(ts|tsx|js|jsx|mts|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

const MIG_PATH = 'supabase/migrations/20261116000073_family_letters_voice.sql';
const DOWN_PATH = 'supabase/down/20261116000073_family_letters_voice.down.sql';

test('0073 마이그레이션은 family-media 비공개 버킷과 H-1 강화 Storage RLS(can_read_family_media·어르신 consent+m4a·UPDATE 금지)를 설정한다', () => {
  const sql = norm(stripComments(read(MIG_PATH)));
  assert.match(sql, /insert into storage\.buckets[\s\S]*'family-media'[\s\S]*false,\s*524288,\s*array\['audio\/mp4',\s*'image\/jpeg'\]/);
  assert.match(sql, /create function public\.can_read_family_media\(p_name text\) returns boolean[\s\S]*?security definer set search_path = ''/);
  assert.match(sql, /revoke execute on function public\.can_read_family_media\(text\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.can_read_family_media\(text\) to authenticated;/);
  assert.match(sql, /create policy family_media_select on storage\.objects for select to authenticated using \(\s*bucket_id = 'family-media' and public\.can_read_family_media\(name\)\s*\);/);
  assert.match(sql, /create policy family_media_insert on storage\.objects for insert to authenticated[\s\S]*public\.my_role\(\) = 'parent' and public\.my_consented\(\) and name ~ '\\\.m4a\$'/);
  assert.match(sql, /create policy family_media_delete on storage\.objects for delete to authenticated/);
  assert.doesNotMatch(sql, /create policy [a-z0-9_]+ on storage\.objects for (?:update|all)\b/);
  assert.match(sql, /split_part\(name,\s*'\/',\s*1\)\s*=\s*public\.my_family_id\(\)::text/);
  assert.match(sql, /split_part\(name,\s*'\/',\s*2\)\s*=\s*public\.my_profile_id\(\)::text/);
});

test('0073 마이그레이션은 기존 cheers를 건드리지 않고 독립 표에 0072 직접 DML 차단을 승계한다', () => {
  const sql = norm(stripComments(read(MIG_PATH)));
  assert.doesNotMatch(sql, /alter table public\.cheers\b/);
  assert.match(sql, /create table public\.family_letters\s*\(/);
  assert.match(sql, /create table public\.parent_voice_replies\s*\(/);
  assert.match(sql, /create table public\.family_media_delete_queue\s*\(/);
  assert.match(sql, /check\s*\(\(voice_path is null\)\s*=\s*\(voice_duration_ms is null\)\)/);
  assert.match(sql, /alter table public\.family_letters enable row level security;/);
  assert.match(sql, /alter table public\.parent_voice_replies enable row level security;/);
  assert.match(sql, /revoke insert, update, delete, truncate(?:, references, trigger)? on public\.family_letters, public\.parent_voice_replies from public, anon, authenticated;/);
  assert.match(sql, /revoke all on public\.family_media_delete_queue from public, anon, authenticated, service_role;/);
  assert.doesNotMatch(sql, /create policy [a-z0-9_]+ on public\.(?:family_letters|parent_voice_replies) for (?:insert|update|delete|all)\b/);
});

test('0073 신규 SECURITY DEFINER RPC(authenticated 6 + service_role 2)와 M-2 AFTER DELETE 트리거·삭제 경로가 동기화된다', () => {
  const sql = norm(stripComments(read(MIG_PATH)));
  for (const fn of [
    'can_read_family_media',
    'send_family_letter',
    'get_parent_latest_letter',
    'mark_family_letters_read',
    'save_parent_voice_reply',
    'get_child_voice_replies',
    'family_media_delete_claim',
    'family_media_delete_record',
  ]) {
    assert.match(sql, new RegExp(`create function public\\.${fn}\\s*\\([\\s\\S]*?security definer set search_path = ''`));
  }
  assert.match(sql, /revoke execute on function[\s\S]*public\.send_family_letter[\s\S]*public\.get_parent_latest_letter[\s\S]*public\.mark_family_letters_read[\s\S]*public\.save_parent_voice_reply[\s\S]*public\.get_child_voice_replies[\s\S]*from public, anon;/);
  assert.match(sql, /grant execute on function[\s\S]*public\.send_family_letter[\s\S]*public\.get_parent_latest_letter[\s\S]*public\.mark_family_letters_read[\s\S]*public\.save_parent_voice_reply[\s\S]*public\.get_child_voice_replies[\s\S]*to authenticated;/);
  assert.match(sql, /revoke execute on function[\s\S]*public\.family_media_delete_claim\(int\)[\s\S]*public\.family_media_delete_record\(bigint, boolean, text\)[\s\S]*from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function[\s\S]*public\.family_media_delete_claim\(int\)[\s\S]*public\.family_media_delete_record\(bigint, boolean, text\)[\s\S]*to service_role;/);
  // M-2 AFTER DELETE 단일화 트리거 + 5개 삭제 경로 동기화
  assert.match(sql, /create trigger family_letters_media_delete after delete on public\.family_letters for each row execute function public\.enqueue_family_media_delete\(\);/);
  assert.match(sql, /create trigger parent_voice_replies_media_delete after delete on public\.parent_voice_replies for each row execute function public\.enqueue_family_media_delete\(\);/);
  assert.match(sql, /create or replace function public\.withdraw_consent\(\)[\s\S]*delete from public\.parent_voice_replies/);
  assert.match(sql, /create or replace function public\.account_delete_core\(p_profile uuid\)[\s\S]*delete from public\.family_letters[\s\S]*delete from public\.parent_voice_replies/);
  assert.match(sql, /create or replace function public\.admin_delete_answers\([\s\S]*delete from public\.parent_voice_replies/);
  assert.match(sql, /create or replace function public\.dev_reset_today\(\)[\s\S]*delete from public\.parent_voice_replies/);
  assert.match(sql, /create or replace function public\.purge_expired_data\([\s\S]*delete from public\.family_letters where sent_at < p_now - interval '31 days'[\s\S]*delete from public\.parent_voice_replies where session_date < v_today - 30/);
});

test('0073 down 파일은 한 트랜잭션으로 정책·트리거·RPC·함수 복원·표·제약을 롤백한다', () => {
  const down = norm(stripComments(read(DOWN_PATH)));
  assert.match(down, /^begin;[\s\S]*commit;$/);
  assert.match(down, /drop policy if exists family_media_select on storage\.objects;/);
  assert.match(down, /drop policy if exists family_media_insert on storage\.objects;/);
  assert.match(down, /drop policy if exists family_media_delete on storage\.objects;/);
  assert.match(down, /drop function if exists public\.can_read_family_media\(text\);/);
  assert.match(down, /drop function if exists public\.send_family_letter/);
  assert.match(down, /drop function if exists public\.get_parent_latest_letter/);
  assert.match(down, /drop function if exists public\.mark_family_letters_read/);
  assert.match(down, /drop function if exists public\.save_parent_voice_reply/);
  assert.match(down, /drop function if exists public\.get_child_voice_replies/);
  assert.match(down, /drop function if exists public\.family_media_delete_claim/);
  assert.match(down, /drop function if exists public\.family_media_delete_record/);
  assert.match(down, /drop trigger if exists family_letters_media_delete on public\.family_letters;/);
  assert.match(down, /drop trigger if exists parent_voice_replies_media_delete on public\.parent_voice_replies;/);
  assert.match(down, /create or replace function public\.admin_delete_answers/);
  assert.match(down, /create or replace function public\.dev_reset_today/);
  assert.match(down, /drop table if exists public\.family_media_delete_queue;/);
  assert.match(down, /drop table if exists public\.parent_voice_replies;/);
  assert.match(down, /drop table if exists public\.family_letters;/);
});

test("app/src는 .from('family_letters')·.from('parent_voice_replies') 직접 접근이 0건이다(RPC 전용)", () => {
  const hits = [];
  for (const file of walkTs(join(root, 'app/src'))) {
    const src = readFileSync(file, 'utf8');
    if (/\.from\s*\(\s*['"`](?:family_letters|parent_voice_replies)['"`]\s*\)/.test(src)) {
      hits.push(file.slice(root.length));
    }
  }
  assert.deepEqual(hits, []);
});
