import {copy} from '../src/copy/copy';

// 문구 전체(copy.ko.json 의 모든 키)를 훑는다. _meta 는 개발 메모라 제외.
function strings(v: unknown, path: string, out: [string, string][] = []): [string, string][] {
  if (typeof v === 'string') {
    out.push([path, v]);
  } else if (Array.isArray(v)) {
    v.forEach((x, i) => strings(x, `${path}[${i}]`, out));
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      strings(x, path ? `${path}.${k}` : k, out);
    }
  }
  return out;
}
const all = strings(copy, '').filter(([p]) => p !== '_meta');

const BANNED_EVERYWHERE = [/아직/, /못 ?했/, /미완료/, /\d+일째/, /틀렸/, /치매|치료|예방/, /진단|호전|감시|이상 ?감지|자동 ?결제|무료 ?체험/];

test('전 문구에 금지어가 없다', () => {
  expect(all.length).toBeGreaterThan(50);
  const hits = all.filter(([, s]) => BANNED_EVERYWHERE.some(re => re.test(s)));
  expect(hits).toEqual([]);
});

test('자녀 화면 문구에 "어르신"이 없다', () => {
  const childPaths = /^(child|delete\.child|cheers)\b/;
  const hits = all.filter(([p, s]) => childPaths.test(p) && /어르신/.test(s));
  expect(hits).toEqual([]);
});

test('Stage A: 구형 인지코스 폴더·키·도장·구형 AI 옛 사진 안내가 완전 제거되었다', () => {
  const fs = require('fs');
  const path = require('path');
  expect(fs.existsSync(path.join(__dirname, '../src/features/course'))).toBe(false);
  expect('recall' in copy).toBe(false);
  expect('pass_on' in copy).toBe(false);
  expect('keyboard' in copy).toBe(false);
  expect('done' in copy).toBe(false);
  expect('history' in copy).toBe(false);
  expect('photo' in copy).toBe(false);
  expect('paid' in copy).toBe(false);
  expect('expiry_banner' in copy.child).toBe(false);
  expect(copy.app_info.ai_title).toBe('가족 기록 보호 약속');
  expect(copy.app_info.ai_photo).toBe('우리 가족의 사진과 목소리는 AI 학습에 사용하지 않으며 100% 가족 소유예요');
});

test('확정 키: 탭 이름, 지우기 확인 단어, 가족 기록 보호 약속, 서비스 이름', () => {
  expect(copy.child.tab_album).toBe('앨범');
  expect(copy.child.tab_past).toBe('지난 날');
  expect(copy.delete.child.type_word).toBe('지우기');
  expect(copy.delete.child.type_hint).toContain('지우기');
  expect(copy.brand.name).toBe('가화만사성');
  expect(copy.connect.greeting).toBe('안녕하세요, 해님이에요');
  expect(copy.settings.delete_hint).toBe('가족 사진과 목소리 기록이 지워지고 연결도 풀려요');
  expect(copy.delete.parent.step1_body).toBe('가족 사진과 목소리 기록이 모두 지워져요. 가족과 연결도 풀려요');
});

test('계정 지우기 로그인 풀림: 어르신용은 로그인 대신 문의하기로(익명 계정은 다시 들어오면 새 계정)', () => {
  const p = copy.delete.signed_out_parent;
  expect([p.title, p.body, p.button].some(s => /로그인/.test(s))).toBe(false);
  expect(p.button).toBe(copy.app_info.contact);
  expect(`${p.title}${p.body}`).not.toMatch(/@|https?:/);
  expect(p.body).toMatch(/가족 확인 뒤/);
  expect(p.body).toMatch(/가족이 대신 문의/);
  expect(copy.delete.signed_out.button).toBe('다시 로그인하기');
});

test('어르신 지우기 두 갈래(#156 M1·H1·H2, 법률 11-20): 지킬 수 없는 약속·단정을 쓰지 않는다', () => {
  const d = copy.delete;
  const elder = [d.parent.done_none, d.parent.done_unsure];
  for (const x of elder) {
    const text = `${x.title}${x.body}`;
    expect(text).not.toMatch(/로그인|서버|@|https?:/);
    expect(text).not.toMatch(/가족 확인 뒤 지워 드려요/);
    expect(text).not.toMatch(/모든 정보|모두 지웠/);
  }
  expect('signed_out_parent_unlinked' in d).toBe(false);
  expect(`${d.signed_out_parent.title}${d.signed_out_parent.body}`).not.toMatch(/\d+일|\{기간\}/);
  expect(d.parent.done_none.title).not.toMatch(/없었어요/);
});

test("C8: '되돌릴 수 없어요'는 빨간 머리글(warn_label) 한 번만 — 본문에 겹쳐 쓰지 않는다", () => {
  const c = copy.delete.child;
  expect(c.warn_label).toBe('되돌릴 수 없어요');
  for (const body of [c.keep_body, c.last_body, copy.child.delete_none.body]) {
    expect(body).not.toMatch(/되돌릴 수 없어요/);
  }
});

test('지우기 시간 초과(#208): 끊김·실패를 단정하지 않고, 다시 하기가 무엇을 하는지 말한다', () => {
  const t = copy.delete.timeout;
  expect(`${t.title}${t.body}`).not.toMatch(/끊겼|지워지지 않았|지웠어요/);
  expect(t.title).toMatch(/알 수 없어요/);
  expect(t.body).toContain(t.button);
});

test('호칭은 조사 없이 의/께/뒤 띄어쓰기로만 쓴다', () => {
  const bad = all.filter(([, s]) => /\{호칭\}(은|는|이|가|을|를|과|와)(?![가-힣])/.test(s));
  expect(bad).toEqual([]);
});

test('A5: 없앤 닫기 말을 버튼으로 쓰지 않는다', () => {
  const RETIRED = ['그만둘래요', '그대로 둘래요', '괜찮아요', '나중에 할게요', '취소', '돌아가기'];
  const hits = all.filter(([, s]) => RETIRED.includes(s));
  expect(hits).toEqual([]);
});

test("A5: '알겠어요'는 정보만 읽고 닫는 곳에만", () => {
  const ok = all.filter(([, s]) => s === '알겠어요').map(([p]) => p).sort();
  expect(ok).toEqual(['dismiss.ack', 'errors.push_denied.button', 'settings.preview.ok'].sort());
});

test('W-09: 버튼 키 규칙 — 닫기·다음에·안 ○○요 가 키 이름과 맞는다', () => {
  const DECLINE = /^안 \S.*요$/;
  const LATER_KEYS_NOT_BUTTON = ['relation.later'];
  const EXCEPT = ['consent.decline'];
  const last = (p: string) => p.split('.').pop() ?? '';
  const bad: string[] = [];
  for (const [p, s] of all) {
    if (EXCEPT.includes(p)) {
      continue;
    }
    const k = last(p);
    if (/close$/.test(k) && s !== '닫기') {
      bad.push(`${p}: close 키인데 '${s}'`);
    }
    if (k === 'later' && !LATER_KEYS_NOT_BUTTON.includes(p) && s !== '다음에') {
      bad.push(`${p}: later 키인데 '${s}'`);
    }
    if (/cancel$/.test(k) && s !== '닫기' && !DECLINE.test(s)) {
      bad.push(`${p}: cancel 키는 '닫기' 또는 '안 ○○요'`);
    }
    if (/^(no|offer_no|decline)$|_decline$/.test(k) && !DECLINE.test(s)) {
      bad.push(`${p}: 거절 키는 '안 ○○요'인데 '${s}'`);
    }
    if (s === '닫기' && !/(close|cancel|keep)$/.test(k)) {
      bad.push(`${p}: '닫기'는 close·cancel·keep 키에만`);
    }
    if (s === '다음에' && k !== 'later') {
      bad.push(`${p}: '다음에'는 later 키에만`);
    }
  }
  expect(bad).toEqual([]);
});

test("W-09: 뒤로 목적지(nav.to)는 모두 '…로'이고 '이전'·'뒤로'가 없다, '‹ 이전' 문구는 없다", () => {
  const to = Object.entries(copy.nav.to);
  expect(to.length).toBeGreaterThan(20);
  expect(to.filter(([, v]) => !/로$/.test(v) || /이전|뒤로/.test(v))).toEqual([]);
  expect(all.filter(([, s]) => /‹ ?이전|이전 화면/.test(s))).toEqual([]);
});

test('B안 토스 시니어 오인지 ④: 교정된 핵심 안내·행동 버튼은 질문형(?)이 아닌 행동유도형 문구다', () => {
  const actionTexts = [
    ['first.question', copy.first.question],
    ['bgm.offer_title', copy.bgm.offer_title],
    ['child.cheer.title', copy.child.cheer.title],
    ['errors.rate_limited.body', copy.errors.rate_limited.body],
    ['errors.busy.body', copy.errors.busy.body],
    ['errors.server.body', copy.errors.server.body],
    ['letter.listen', copy.letter.listen],
    ['code.greeting_title', copy.code.greeting_title],
    ['connect_confirm.yes_letter', copy.connect_confirm.yes_letter],
    ['letter.voice_play', copy.letter.voice_play],
    ['letter.reply_button', copy.letter.reply_button],
    ['voice_reply.title', copy.voice_reply.title],
    ['voice_reply.tap_to_speak', copy.voice_reply.tap_to_speak],
    ['voice_reply.done_speaking', copy.voice_reply.done_speaking],
    ['voice_reply.send_to_family', copy.voice_reply.send_to_family],
    ['child.letter.send_photo', copy.child.letter.send_photo],
    ['child.letter.send_voice', copy.child.letter.send_voice],
  ];
  const questions = actionTexts.filter(([, text]) => /\?\s*$/.test(text));
  expect(questions).toEqual([]);
  expect(copy.push.family_letter.body).not.toMatch(/안부/);
});
