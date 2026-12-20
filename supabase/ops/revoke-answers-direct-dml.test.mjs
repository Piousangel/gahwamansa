// 0072 answers 직접 쓰기 차단 계약·정적 검사(2026-12-20 독립 3P 감사 L-1).
// 보호하는 것:
//   (1) 0072 마이그레이션이 answers_insert 정책을 지우고 anon·authenticated(및 public)의 INSERT·UPDATE·DELETE 권한을 회수한다.
//   (2) 0072 down 파일이 한 트랜잭션으로 authenticated에만 권한을 되돌리고(anon 제외) 0002 answers_insert 정의와 같은 정책을 복원한다.
//   (3) app/src 어디에서도 .from('answers')로 직접 표 접근하지 않는다(save_answer RPC 전용 회귀 방지).
//   (4) remote-checks.sql이 answers 직접 쓰기 차단 여부를 확인한다.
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

test('0072 마이그레이션은 answers_insert 정책을 제거하고 anon·authenticated DML 권한을 회수한다', () => {
  const sql = norm(stripComments(read('supabase/migrations/20261116000072_revoke_answers_direct_dml.sql')));
  assert.match(sql, /drop policy if exists answers_insert on public\.answers;/);
  assert.match(sql, /revoke insert, update, delete on public\.answers from (?:public,\s*)?anon,\s*authenticated;/);
  assert.doesNotMatch(sql, /revoke\s+(?:all|select)\b.*on public\.answers/);
});

test('0072 down 파일은 authenticated에만 복원하고(anon 제외) 0002 answers_insert와 같은 정책을 만든다', () => {
  const down = norm(stripComments(read('supabase/down/20261116000072_revoke_answers_direct_dml.down.sql')));
  assert.match(down, /^begin;[\s\S]*commit;$/);
  assert.match(down, /grant insert, update, delete on public\.answers to authenticated;/);
  assert.doesNotMatch(down, /to\s+(?:[^;]*\b)?anon\b/);
  const m0002 = norm(stripComments(read('supabase/migrations/20261116000002_rls.sql')));
  const p0002 = m0002.match(/create policy answers_insert on public\.answers[^;]+;/);
  const pDown = down.match(/create policy answers_insert on public\.answers[^;]+;/);
  assert.ok(p0002 && pDown, 'answers_insert 정의를 찾을 수 있어야 한다');
  assert.equal(pDown[0], p0002[0]);
});

test("app/src는 .from('answers') 직접 접근이 0건이다(save_answer RPC 전용)", () => {
  const hits = [];
  for (const file of walkTs(join(root, 'app/src'))) {
    const src = readFileSync(file, 'utf8');
    if (/\.from\s*\(\s*['"`]answers['"`]\s*\)/.test(src)) hits.push(file.slice(root.length));
  }
  assert.deepEqual(hits, []);
});

test('remote-checks.sql에 0072 answers 직접 쓰기 차단 점검이 들어 있다', () => {
  const sql = stripComments(read('supabase/ops/remote-checks.sql'));
  assert.match(sql, /public\.answers/);
  assert.match(sql, /has_table_privilege\(r\.role,\s*'public\.answers',\s*pr\.priv\)/);
  assert.match(sql, /tablename\s*=\s*'answers'/);
});
