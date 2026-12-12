// 실행: node --test supabase/ops/content-60d-seed.test.mjs   (네트워크·DB 없음, 글자만 읽음)
// 보호하는 것(31~60일 시드, 대기열 87 — 초안 docs/team/content/2026-12-02-days-31-60-draft.md, 검토 반영 #316):
//   (1) seed_content_60d.sql(31~60)·seed_content_60d_winter_swap.sql(31R·32R·44R → 61·62·63) = 초안 3절·3.1 표, 글자까지 같음.
//   (2) 챙겨 드릴 거리 66줄: 0065 care_line_ok(1~17자 + SQL 금지 정규식, 공백 지운 값) 통과, 서로 다르고 1~30일 60줄과도 겹치지 않음.
//   (3) 판단어(writer.md 1-3) 0, 부모님 풀이 꼴 '좋아하' 0, 독립 금지어 0(content-care-seed·recall-options-seed 목록).
//   (4) 글자 수: ③ 보기 2~6 · ③ 질문 35 · ① 질문 30 · 첫마디 60('여쭤봐요'로 끝남) · ② 보기·④ 낱말 한글 2~4.
//   (5) 갈래 분포(설계서 7절 2번): 7일 창 먹을거리·나들이, 14일 창 소리·때·선물 — 31~60 그대로, 대체 칸을 끝에 붙인 뒤 순서로도,
//       바퀴 이음매(30→31, 60/63→1) 창까지(#317 QA-1 L2, 이음매의 알려진 빈 창은 목록으로 고정).
//   (6) 1~30일과 글자 그대로 겹침은 초안 5.1에 적힌 것만(31 군고구마·58 늦가을).
//   (7) ① 둘째 질문(DV-2가 채움, 라이터 확인 12-02 — #317 WR-1 16줄 고침): 첫 질문 꼴('…보신 적 있으세요?')과 다름, 높임, '기억'·'떠오르' 없음.
//   (8) 원격 안전: image_url 모두 pending://, 로컬 db reset 시드 목록(config.toml)에 없음,
//       begin 바로 뒤 Vault project_url 원격 차단(#317 QA-1 M1 — 60d·swap·30d, 빼면 실패).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const DOC = read('docs/team/content/2026-12-02-days-31-60-draft.md');
const S60 = read('supabase/seed_content_60d.sql');
const SWAP = read('supabase/seed_content_60d_winter_swap.sql');
const S14 = read('supabase/seed_content_14d.sql');
const S30 = read('supabase/seed_content_30d.sql');
const SR = read('supabase/seed_recall_options.sql');
const MIG = read(`supabase/migrations/${readdirSync(join(root, 'supabase/migrations')).find((f) => f.includes('_content_care_lines'))}`);

// ---- 초안 3절 표 ----
const cells = (line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim().replace(/\*\*/g, ''));
const S3 = DOC.slice(DOC.indexOf('## 3. 날마다 표'), DOC.indexOf('## 4.'));
const rows = (n) => S3.split('\n').filter((l) => l.startsWith('|')).map(cells).filter((c) => c.length === n && /^\d+R?$/.test(c[0]));
const SWAP_DAY = {'31R': 61, '32R': 62, '44R': 63};
const dayOf = (k) => SWAP_DAY[k] ?? Number(k);
const DOC_A = new Map(rows(7).map((c) => [dayOf(c[0]), {caption: c[1], q1: c[4], recall: c[5].split(' · '), keyword: c[6].replace(/\(.*\)/, '')}]));
const DOC_B = new Map(rows(5).filter((c) => c[3].includes(' → ')).map((c) => {
  const [a, careA] = c[3].split(' → ');
  const [b, careB] = c[4].split(' → ');
  return [dayOf(c[0]), {cat: c[2].replace(/\(.*\)/, '').trim(), a, b, careA, careB}];
}));
const DOC_C = new Map(rows(4).map((c) => [dayOf(c[0]), {prompt: c[1], starters: [c[2], c[3]]}]));

// ---- 시드 ----
const s = "'((?:[^']|'')*)'";
const un = (t) => t.replaceAll("''", "'");
function parse(sql) {
  const photos = new Map(), questions = new Map(), recall = new Map();
  for (const m of sql.matchAll(new RegExp(`\\((\\d+), '(pending://[^']*)', ${s}, ${s}, array\\[${s}, ${s}\\]\\)`, 'g'))) {
    photos.set(+m[1], {url: m[2], caption: un(m[3]), keyword: un(m[4]), q1: un(m[5]), q2: un(m[6])});
  }
  // 질문 행 끝 주석의 갈래: '-- 31일 · 먹을거리(구수 / 달콤)'
  for (const m of sql.matchAll(new RegExp(`\\((\\d+), ${s}, ${s}, ${s}, ${s}, ${s}, ${s}, ${s}\\),?\\s+-- \\S+ · ([^\\n(]+)`, 'g'))) {
    questions.set(+m[1], {a: un(m[2]), b: un(m[3]), prompt: un(m[4]), starters: [un(m[5]), un(m[6])], careA: un(m[7]), careB: un(m[8]), cat: m[9].trim()});
  }
  const block = sql.slice(sql.indexOf('insert into seed_recall values'));
  for (const m of block.slice(0, block.indexOf('\n;')).matchAll(/\((\d+), (\d), '([^']*)'\)/g)) {
    recall.set(+m[1], [...(recall.get(+m[1]) ?? []), [+m[2], m[3]]]);
  }
  return {photos, questions, recall};
}
const MAIN = parse(S60);
const SW = parse(SWAP);
const DAYS = Array.from({length: 30}, (_, i) => 31 + i);
const ALL_DAYS = [...DAYS, 61, 62, 63];
const P = new Map([...MAIN.photos, ...SW.photos]);
const Q = new Map([...MAIN.questions, ...SW.questions]);
const R = new Map([...MAIN.recall, ...SW.recall]);

test('시드를 읽었다: 31~60 본 파일 30일 + 대체 파일 61~63, 날마다 사진·질문·② 보기 3개', () => {
  assert.deepEqual([...MAIN.photos.keys()], DAYS);
  assert.deepEqual([...MAIN.questions.keys()], DAYS);
  assert.deepEqual([...MAIN.recall.keys()], DAYS);
  assert.deepEqual([...SW.photos.keys()], [61, 62, 63]);
  assert.deepEqual([...SW.questions.keys()], [61, 62, 63]);
  assert.deepEqual([...SW.recall.keys()], [61, 62, 63]);
  for (const d of ALL_DAYS) assert.deepEqual(R.get(d).map((x) => x[0]), [1, 2, 3], `${d} slot`);
  assert.equal(DOC_A.size, 33);
});

test('시드 = 초안 3절·3.1 표(사진 이름·④ 낱말·① 첫 질문·② 보기·③ 보기·질문·첫마디·챙겨 드릴 거리·갈래), 글자 그대로', () => {
  for (const d of ALL_DAYS) {
    const p = P.get(d), q = Q.get(d), a = DOC_A.get(d), b = DOC_B.get(d), c = DOC_C.get(d);
    assert.deepEqual({caption: p.caption, keyword: p.keyword, q1: p.q1}, {caption: a.caption, keyword: a.keyword, q1: a.q1}, `${d} 사진`);
    assert.deepEqual(R.get(d).map((x) => x[1]), a.recall, `${d} ② 보기`);
    assert.deepEqual({a: q.a, b: q.b, careA: q.careA, careB: q.careB, cat: q.cat}, b, `${d} ③·챙겨 드릴 거리`);
    assert.deepEqual({prompt: q.prompt, starters: q.starters}, c, `${d} ③ 질문·첫마디`);
  }
});

// ---- care_line_ok ----
const squash = (t) => t.replace(/\s+/g, '');
const SQL_RE = MIG.match(/regexp_replace\(regexp_replace\(p_line, '\\s\+', '', 'g'\), '([^']*)', '', 'g'\) !~ '([^']*)'/);
const careLineOk = (t) => [...t].length >= 1 && [...t].length <= 17 && !new RegExp(SQL_RE[2]).test(squash(t).replace(new RegExp(SQL_RE[1], 'g'), ''));
const CARE = ALL_DAYS.flatMap((d) => [Q.get(d).careA, Q.get(d).careB]);
const OLD_CARE = [...(S14 + S30).matchAll(new RegExp(`\\((\\d+), ${s}, ${s}, ${s}, (?:${s}, ${s}, )?${s}, ${s}\\)`, 'g'))].flatMap((m) => [m[7], m[8]]);

test('챙겨 드릴 거리 66줄: 0065 care_line_ok 통과, 서로 다름, 1~30일 60줄과 겹치지 않음', () => {
  assert.ok(SQL_RE, 'care_line_ok 정규식을 찾지 못함');
  assert.equal(CARE.length, 66);
  assert.deepEqual(CARE.filter((t) => !careLineOk(t)), []);
  assert.equal(new Set(CARE).size, 66);
  assert.equal(OLD_CARE.length, 60);
  assert.deepEqual(CARE.filter((t) => OLD_CARE.includes(t)), []);
});

// ---- 판단어·금지어 ----
const JUDGE = ['취향', '알아서', '마음 가는', '좋아하시는']; // writer.md 1-3
const TEXTS = ALL_DAYS.flatMap((d) => {
  const p = P.get(d), q = Q.get(d);
  return [p.caption, p.keyword, p.q1, p.q2, ...R.get(d).map((x) => x[1]), q.a, q.b, q.prompt, ...q.starters, q.careA, q.careB];
});
const BANNED = ['아직', '못했', '미완료', '일째', '틀렸', '치매', '치료', '예방', '효도', '안부', '안심', '건강', '뇌', '노인', '숙제', '잘하셨', '확인',
  '지켜', '실시간', '효능', '좋아하시니까', '기억', '몸에좋', '에좋', '높이', '낮추', '낮춰', '잘되', '되살', '혈압', '혈당', '당뇨', '관절', '무릎', '허리',
  '면역', '소화', '변비', '불면', '뼈', '근육', '살빠', '다이어트', '피로']; // content-care-seed 목록('약'은 ② 목록에서 따로)
const BANNED_RECALL = ['기억', '모르', '안나', '건강', '병원', '아프', '치매', '약', '교회', '성당', '부처', '제사', '차례', '장례', '국화', '무덤', '산소',
  '피난', '전쟁', '결혼', '환갑', '고향', '술', '막걸리', '소주', '엄마', '아빠', '어머니', '아버지', '할머니', '할아버지', '남편', '아내', '형편', '연속', '최고', '잘하'];

test("판단어 0 · '좋아하' 0 · 금지어 0(모든 글: 사진 이름·① 질문 둘·② 보기·③·첫마디·챙겨 드릴 거리)", () => {
  assert.equal(TEXTS.length, 33 * 14);
  assert.deepEqual(TEXTS.flatMap((t) => JUDGE.filter((w) => t.includes(w)).map((w) => `${t} ← ${w}`)), []);
  assert.deepEqual(TEXTS.filter((t) => t.includes('좋아하')), []);
  assert.deepEqual(TEXTS.flatMap((t) => BANNED.filter((w) => squash(t).includes(w)).map((w) => `${t} ← ${w}`)), []);
  const recall = ALL_DAYS.flatMap((d) => R.get(d).map((x) => x[1]));
  assert.deepEqual(recall.flatMap((l) => BANNED_RECALL.filter((w) => l.includes(w)).map((w) => `${l} ← ${w}`)), []);
});

// ---- 글자 수 ----
const len = (t) => [...t].length;
test('글자 수: ③ 보기 2~6 · ③ 질문 ≤35 · ① 질문 둘 ≤30 · 첫마디 ≤60·여쭤봐요 · ② 보기·④ 낱말 한글 2~4', () => {
  const bad = [];
  for (const d of ALL_DAYS) {
    const p = P.get(d), q = Q.get(d);
    for (const o of [q.a, q.b]) if (len(o) < 2 || len(o) > 6) bad.push(`${d} ③ 보기 ${o}`);
    if (len(q.prompt) > 35) bad.push(`${d} ③ 질문`);
    for (const x of [p.q1, p.q2]) if (len(x) > 30) bad.push(`${d} ① ${x}(${len(x)})`);
    for (const st of q.starters) if (len(st) > 60 || !st.endsWith('여쭤봐요')) bad.push(`${d} 첫마디 ${st}`);
    for (const [, l] of R.get(d)) if (!/^[가-힣]{2,4}$/.test(l)) bad.push(`${d} ② ${l}`);
    if (!/^[가-힣]{2,4}$/.test(p.keyword)) bad.push(`${d} ④ ${p.keyword}`);
  }
  assert.deepEqual(bad, []);
  assert.equal(new Set(ALL_DAYS.flatMap((d) => Q.get(d).starters)).size, 66, '첫마디 서로 다름');
  assert.equal(new Set(ALL_DAYS.map((d) => P.get(d).keyword)).size, 33, '④ 낱말 서로 다름');
});

// ---- 갈래 분포 ----
const CATS = ['먹을거리', '나들이', '소리', '때', '선물·즐길 거리'];
// 순서(커서가 보여 주는 차례)에 대해 7일 창 먹을거리·나들이, 14일 창 소리·때·선물을 본다. 어긋난 창을 돌려준다.
// 1~30일 갈래(설계서 2절 표 '갈래' 칸) — 바퀴 이음매(60/63 → 1) 창을 보려고 읽는다(#317 QA-1 L2)
const AXES = read('docs/team/2026-11-26-content-axes.md');
const OLD_CAT = new Map(AXES.slice(AXES.indexOf('## 2. 30일 배치표'), AXES.indexOf('## 3. 기존 시드와 바뀌는 날')).split('\n')
  .filter((l) => l.startsWith('|')).map(cells).filter((c) => c.length === 5 && /^\d+$/.test(c[0])).map((c) => [Number(c[0]), c[2].replace(/\(.*\)/, '').trim()]));
const ONE_TO_30 = Array.from({length: 30}, (_, i) => i + 1);
// '18~ 14일 때' 꼴 메시지에서 창 시작일을 읽어, 창이 1~30일 쪽(이음매 앞)에서 시작했는지 = 이음매를 걸쳤는지(18~30 다음은 31 이후)
const seamCross = (m, last) => Number(m.split('~')[0]) <= last;
const catOf = (d) => (d <= 30 ? OLD_CAT.get(d) : Q.get(d).cat);
// seam = 앞 바퀴 끝에서 이어 붙일 1~30일 수. seam > 0이면 이음매를 걸친 창만 본다.
function windowMisses(order, seam = 0) {
  const full = seam ? [...order, ...Array.from({length: seam}, (_, i) => i + 1)] : order;
  const cat = full.map(catOf);
  const miss = [];
  const crosses = (i, w) => !seam || (i < order.length && i + w > order.length);
  for (let i = 0; i + 7 <= cat.length; i++) if (crosses(i, 7)) for (const k of ['먹을거리', '나들이']) if (!cat.slice(i, i + 7).includes(k)) miss.push(`${full[i]}~ 7일 ${k}`);
  for (let i = 0; i + 14 <= cat.length; i++) if (crosses(i, 14)) for (const k of ['소리', '때', '선물·즐길 거리']) if (!cat.slice(i, i + 14).includes(k)) miss.push(`${full[i]}~ 14일 ${k}`);
  return miss;
}
const count = (days) => CATS.map((k) => days.filter((d) => Q.get(d).cat === k).length);

test('갈래 분포: 31~60 합 9/8/5/4/4, 7일 창 24개·14일 창 17개 모두 채움(설계서 7절 2번)', () => {
  assert.deepEqual(count(DAYS), [9, 8, 5, 4, 4]);
  assert.deepEqual(ALL_DAYS.filter((d) => !CATS.includes(Q.get(d).cat)), []);
  assert.deepEqual(windowMisses(DAYS), []);
  assert.equal(OLD_CAT.size, 30);
  assert.deepEqual([...OLD_CAT.values()].filter((k) => !CATS.includes(k)), []);
  // 바퀴 이음매(60 → 1): 1~30일 앞쪽(1 때·2 소리·3·4 먹을거리, 나들이는 5일)이 설계서상 고르지 않아 1곳이 빈다.
  //   알려진 빈 창만 허용(늘거나 바뀌면 실패) — 31~60을 고칠 일이 아니라 1~30 앞쪽 배치의 몫(PR #317 본문).
  assert.deepEqual(windowMisses(DAYS.slice(-13), 13), ['58~ 7일 나들이'], '바퀴 이음매(60 → 1)');
  assert.deepEqual(windowMisses(ONE_TO_30.slice(-13).concat(DAYS.slice(0, 13)), 0).filter((m) => !/^\d+~/.test(m) || seamCross(m, 30)), [], '30 → 31 이음매');
});

test('대체 칸: 바뀌는 칸과 같은 갈래, 끝(61~63)에 붙인 뒤 커서 차례로 31~63 안쪽 창 유지, 이음매 빈 창은 알려진 것만(대기열 88)', () => {
  assert.deepEqual([61, 62, 63].map((d) => Q.get(d).cat), [31, 32, 44].map((d) => Q.get(d).cat));
  // 2월 넷째 주 교체 뒤 커서 차례: 31·32·44 은퇴, 61~63은 60 다음(content_next_day = day_index 순)
  const after = [...DAYS.filter((d) => ![31, 32, 44].includes(d)), 61, 62, 63];
  assert.deepEqual(count(after), [9, 8, 5, 4, 4]);
  assert.deepEqual(windowMisses(after), []);
  // 교체 뒤 이음매(63 → 1): 56 선물 다음 14일(57~63·1~7)에 선물이 없다(1~30 첫 선물은 8일). 알려진 빈 창만 허용.
  assert.deepEqual(windowMisses(after.slice(-13), 13), ['57~ 14일 선물·즐길 거리'], '바퀴 이음매(63 → 1)');
  // 교체 뒤 이음매(30 → 33): 32(나들이)가 빠져 27~30·33~35 창에 나들이가 없다 — 끝에 붙이는 안(A)의 대가, 알려진 빈 창만 허용(PR #317 결정).
  assert.deepEqual(windowMisses(ONE_TO_30.slice(-13).concat(after.slice(0, 13)), 0).filter((m) => seamCross(m, 30)), ['27~ 7일 나들이'], '30 → 33 이음매');
});

// ---- 1~30일 겹침 ----
const OLD = new Map();
const add = (kind, d, v) => OLD.set(v, [...(OLD.get(v) ?? []), `${d}일 ${kind}`]);
for (const m of (S14 + S30).matchAll(new RegExp(`\\((\\d+),\\s+'pending://day-\\d+',\\s+${s},\\s+${s}`, 'g'))) { add('사진 이름', m[1], m[2]); add('④ 낱말', m[1], m[3]); }
for (const m of (S14 + S30).matchAll(new RegExp(`\\((\\d+), ${s}, ${s}, ${s}, (?:${s}, ${s}, )?${s}, ${s}\\)`, 'g'))) { add('③ 보기', m[1], m[2]); add('③ 보기', m[1], m[3]); }
for (const m of SR.matchAll(/\((\d+), (\d), '([^']*)'\)/g)) add('② 보기', m[1], m[3]);

test('1~30일과 글자 그대로 겹침 = 초안 5.1에 적힌 2건뿐(31 ③ 군고구마 · 58 ③ 늦가을)', () => {
  assert.ok(OLD.size > 200, `1~30일 값 ${OLD.size}개`);
  const dup = [];
  for (const d of ALL_DAYS) {
    const p = P.get(d), q = Q.get(d);
    for (const [k, v] of [['사진 이름', p.caption], ['④ 낱말', p.keyword], ['③ 보기', q.a], ['③ 보기', q.b], ...R.get(d).map((x) => ['② 보기', x[1]])]) {
      if (OLD.has(v)) dup.push(`${d} ${k} ${v}`);
    }
  }
  assert.deepEqual(dup, ['31 ③ 보기 군고구마', '58 ③ 보기 늦가을']);
});

// ---- ① 둘째 질문 ----
test('① 둘째 질문(라이터 확인 12-02, #317 WR-1): 첫 질문 꼴과 다름·높임·기억/떠오르/생각나 없음·서로 다름, 파일에 표시', () => {
  const bad = [];
  for (const d of ALL_DAYS) {
    const {q1, q2} = P.get(d);
    if (/보신 적 있으세요\?$/.test(q2) || q2 === q1) bad.push(`${d} 첫 질문 꼴: ${q2}`);
    if (!/(세요|요)\?$/.test(q2)) bad.push(`${d} 물음 꼴: ${q2}`);
    if (/기억|떠오르|떠올라|생각나/.test(q2)) bad.push(`${d} ${q2}`);
    if (/(적|날이?) 있어요\?|봤어요\?|떠올라요\?/.test(q2)) bad.push(`${d} 높임: ${q2}`);
  }
  assert.deepEqual(bad, []);
  assert.equal(new Set(ALL_DAYS.map((d) => P.get(d).q2)).size, 33);
  for (const f of [S60, SWAP]) assert.match(f.slice(0, 2000), /라이터 확인\(12-02\)/);
  assert.equal((S60.match(/①둘째 라이터 확인\(12-02\)/g) ?? []).length, 30);
  assert.equal((SWAP.match(/①둘째 라이터 확인\(12-02\)/g) ?? []).length, 3);
});

// ---- 원격 안전 ----
test('image_url 모두 pending://day-N(게시는 admin_publish_content가 거부), 로컬 db reset 시드 목록에 없음', () => {
  for (const d of ALL_DAYS) assert.equal(P.get(d).url, `pending://day-${d}`);
  const cfg = read('supabase/config.toml');
  assert.ok(!/seed_content_60d/.test(cfg.slice(cfg.indexOf('[db.seed]'), cfg.indexOf('[db.seed]') + 600)));
  assert.match(S60, /원격에서 실행하지 않는다/);
  assert.match(SWAP, /원격에서 실행하지 않는다/);
});

// #317 QA-1 M1: 머리말 경고만으로는 SQL Editor 수동 실행을 막지 못한다 → begin 바로 뒤에서 원격이면 예외(전체 롤백)
test('원격 차단: 60d·winter_swap·30d 모두 begin 바로 뒤 Vault project_url이면 raise exception', () => {
  const GUARD = /\nbegin;\ndo \$\$ begin\n(?:\s*--[^\n]*\n)?\s*if exists \(select 1 from vault\.secrets where name = 'project_url'\) then\n\s*raise exception '[^']+';\n\s*end if;\nend \$\$;\n/;
  for (const [name, f] of [['seed_content_60d', S60], ['seed_content_60d_winter_swap', SWAP], ['seed_content_30d', S30]]) {
    assert.match(f, GUARD, `${name}: 원격 차단 없음`);
    assert.equal((f.match(/^begin;$/gm) ?? []).length, 1, `${name}: begin 하나`);
    assert.ok(f.indexOf('vault.secrets') < f.indexOf('insert into public.'), `${name}: 차단이 첫 insert보다 앞`);
  }
});
