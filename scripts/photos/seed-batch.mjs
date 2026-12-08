// 시드 SQL → 게시 묶음(대기열 91). publish-content.mjs --from-seed 가 쓴다. 순수 함수만 — 테스트: node --test supabase/ops/publish-batch.test.mjs
// 읽는 표(seed_content_30d.sql·seed_content_60d.sql·seed_content_60d_winter_swap.sql·seed_recall_options.sql 꼴):
//   insert into seed_photos values (day, 'pending://day-N', '설명', '낱말', array['① 질문', ...]), ...
//   insert into seed_questions values (day, '보기A', '보기B', '③ 질문', '첫마디A', '첫마디B', 'care_a', 'care_b'), ...
//   insert into seed_recall values (day, slot, '② 보기'), ...
// 여러 파일을 이어 붙여 넘겨도 된다(15~30일은 seed_content_30d.sql + seed_recall_options.sql — ② 보기가 따로 있음).
// 시드의 image_url(pending://)은 버리고 사진 파일 이름 day-NN.jpg(content/photos 아래, 두 자리 이상)를 붙인다 — 실제 주소는 업로드 뒤 스크립트가 만든다.

const S = "'((?:[^']|'')*)'";
const un = (t) => t.replaceAll("''", "'");

// `insert into <table> values` 다음부터 줄 머리의 ';'까지(여러 파일·여러 블록이면 모두)
function blocks(sql, table) {
  const out = [];
  const head = `insert into ${table} values`;
  let i = sql.indexOf(head);
  while (i >= 0) {
    const end = sql.indexOf('\n;', i);
    out.push(sql.slice(i + head.length, end < 0 ? undefined : end));
    i = sql.indexOf(head, i + head.length);
  }
  return out;
}

/** 시드 SQL 글 → {photos, questions, recall} (day → 값). 같은 날이 두 번 나오면 예외(어느 쪽을 게시할지 모름). */
export function parseSeed(sql) {
  const photos = new Map();
  const questions = new Map();
  const recall = new Map();
  const put = (map, day, v, what) => {
    if (map.has(day)) throw new Error(`시드에 ${day}일 ${what}이(가) 두 번 있어요`);
    map.set(day, v);
  };
  for (const b of blocks(sql, 'seed_photos')) {
    for (const m of b.matchAll(new RegExp(`\\((\\d+), '[^']*', ${S}, ${S}, array\\[((?:${S}(?:, )?)*)\\]\\)`, 'g'))) {
      const qs = [...m[4].matchAll(new RegExp(S, 'g'))].map((x) => un(x[1]));
      put(photos, +m[1], {caption: un(m[2]), keyword: un(m[3]), recall_questions: qs}, '사진 행');
    }
  }
  for (const b of blocks(sql, 'seed_questions')) {
    for (const m of b.matchAll(new RegExp(`\\((\\d+), ${S}, ${S}, ${S}, ${S}, ${S}, ${S}, ${S}\\)`, 'g'))) {
      put(questions, +m[1], {option_a: un(m[2]), option_b: un(m[3]), prompt: un(m[4]), starter_a: un(m[5]), starter_b: un(m[6]), care_a: un(m[7]), care_b: un(m[8])}, '질문 행');
    }
  }
  for (const b of blocks(sql, 'seed_recall')) {
    for (const m of b.matchAll(new RegExp(`\\((\\d+), (\\d+), ${S}\\)`, 'g'))) {
      const day = +m[1];
      const slots = recall.get(day) ?? [];
      if (slots.some((s) => s[0] === +m[2])) throw new Error(`시드에 ${day}일 ② 보기 ${m[2]}번이 두 번 있어요`);
      slots.push([+m[2], un(m[3])]);
      recall.set(day, slots);
    }
  }
  return {photos, questions, recall};
}

/** '31-37' · '31,32,33' · '61' → [31..37] */
export function parseDays(spec) {
  const days = [];
  for (const part of String(spec ?? '').split(',')) {
    const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error(`--days 형식: 31-37 또는 31,32 (받은 값 ${spec})`);
    const [a, b] = [+m[1], +(m[2] ?? m[1])];
    if (b < a) throw new Error(`--days ${part}: 끝이 시작보다 작아요`);
    for (let d = a; d <= b; d++) days.push(d);
  }
  return days;
}

/**
 * 고른 날의 게시 묶음(publish-content.mjs JSON 입력과 같은 모양). 한 날이라도 사진·질문·② 보기 3개가 다 없으면 예외 — 반쪽 묶음을 만들지 않는다.
 * 돌려주는 항목: {day_index, photo, caption, keyword, recall_questions, prompt, option_a, option_b, starter_a, starter_b, care_a, care_b, recall_options}
 */
export function batchFromSeed(sql, days) {
  const {photos, questions, recall} = parseSeed(sql);
  return days.map((d) => {
    const p = photos.get(d);
    const q = questions.get(d);
    const r = (recall.get(d) ?? []).slice().sort((x, y) => x[0] - y[0]);
    const missing = [!p && '사진 행', !q && '질문 행', r.map((x) => x[0]).join() !== '1,2,3' && '② 보기 slot 1·2·3'].filter(Boolean);
    if (missing.length) throw new Error(`시드에 ${d}일 ${missing.join('·')}이(가) 없어요(파일을 더 넘기세요 — 15~30일은 seed_recall_options.sql도)`);
    return {day_index: d, photo: `day-${String(d).padStart(2, '0')}.jpg`, ...p, ...q, recall_options: r.map((x) => x[1])};
  });
}
