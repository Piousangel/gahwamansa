// 앱 밖 안내지(부모님 한 장·시설 안내지·가족 쌍 안내 글)가 지금 빌드와 같은 말을 쓰는지 본다.
// 11-25 시설 안내지의 [좋아요]·[싫어요]가 동의 v6 문구 교체(fdaa377c) 뒤에도 남아 있었다 → 버튼 이름을 앱 문구와 대조한다.
// 근거·목록: docs/team/marketing/2026-12-16-tester-family-kit.md 6절, guardrails.md §1, copyBan.test.ts.
import {copy} from '../src/copy/copy';

declare const __dirname: string;
const fs: {readFileSync(f: string, e: 'utf8'): string} = require('fs');
const path: {join(...p: string[]): string} = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const MK = 'docs/team/marketing/';
const CARD = read(`${MK}2026-12-16-parent-install-card.html`);
const FACILITY = read(`${MK}2026-11-25-facility-handout.html`);
const KIT = read(`${MK}2026-12-16-tester-family-kit.md`);
const INVITE = read('site/c/index.html');

// 앱 문구 값(개발 메모 _키 제외)
function values(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') {
    out.push(v);
  } else if (Array.isArray(v)) {
    v.forEach(x => values(x, out));
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (!k.startsWith('_')) {
        values(x, out);
      }
    }
  }
  return out;
}
const APP = new Set(values(copy));
// 초대 페이지(/c) 버튼
const INVITE_BUTTONS = [...INVITE.matchAll(/<a class="btn"[^>]*><span>([^<]+)<\/span>/g)].map(m => m[1]);
// Google Play 화면 말(우리 빌드 밖) — [대조] 미확인: U7 뒤 실제 테스트 링크로 맞춘다(kit 5절)
const PLAY = ['테스터 되기', '설치'];

const BLOCK_ELEMENTS = /<\/?(?:p|li|ol|ul|h1|h2|h3|div|main|section|footer)\b[^>]*>/g;
function visibleLines(html: string): string[] {
  const body = html.slice(html.indexOf('<body'));
  return body
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(BLOCK_ELEMENTS, '\n')
    .replace(/<[^>]+>/g, '')
    .split('\n')
    .map(l => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}
function block(md: string, name: string): string[] {
  const m = md.match(new RegExp(`<!-- ${name}:start -->\\s*\`\`\`\\n([\\s\\S]*?)\\n\`\`\`\\s*<!-- ${name}:end -->`));
  if (!m) {
    throw new Error(`블록 없음: ${name}`);
  }
  return m[1]
    .split('\n')
    .map(l => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}
// [오너: …] 는 채울 빈칸이라 버튼이 아니다(시설 안내지)
const labels = (text: string) => [...text.matchAll(/\[([^\]\n]+)\]/g)].map(m => m[1]).filter(l => !l.startsWith('오너:'));

const KIT_BLOCKS = ['kit:ask', 'kit:mail', 'card'].map(n => [n, block(KIT, n)] as const);
const TEXTS: [string, string][] = [
  ['부모님 안내 그림', visibleLines(CARD).join('\n')],
  ['시설 안내지', visibleLines(FACILITY).join('\n')],
  ...KIT_BLOCKS.map(([n, lines]) => [`kit ${n}`, lines.join('\n')] as [string, string]),
];

test('초대 페이지 버튼을 읽었다(정규식이 /c 모양과 맞는지)', () => {
  expect(INVITE_BUTTONS).toContain('Play 스토어에서 받기');
});

test('안내지 HTML에 외부 자원·스크립트가 없다(/c·/join 과 같은 규칙)', () => {
  const tagAttr = /<(?!a[\s>])[a-z][^>]*?\b(?:src|srcset|href|action|poster|data|formaction)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]*/gi;
  const cssExternal = /@import|url\(\s*["']?\s*(?:https?:)?\/\//gi;
  const other = /<script\b|http-equiv\s*=\s*["']?\s*refresh|\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b|new\s+Image\b/gi;
  for (const html of [CARD, FACILITY]) {
    const found = [...(html.match(tagAttr) ?? []), ...(html.match(cssExternal) ?? []), ...(html.match(other) ?? [])];
    expect(found).toEqual([]);
  }
});

test('대괄호 버튼 이름은 모두 앱 문구·/c 버튼·Play 화면 말 중 하나다', () => {
  const allowed = (l: string) => APP.has(l) || INVITE_BUTTONS.includes(l) || PLAY.includes(l);
  const bad = TEXTS.flatMap(([n, t]) => labels(t).filter(l => !allowed(l)).map(l => `${n}: [${l}]`));
  expect(bad).toEqual([]);
  // 검사가 빈 목록으로 통과하지 않게
  expect(labels(TEXTS[0][1]).length).toBeGreaterThanOrEqual(5);
  expect(labels(TEXTS[1][1]).length).toBeGreaterThanOrEqual(5);
});

test('가드레일 금지어·앱 공통 금지어가 없다', () => {
  // guardrails §1(=/join page.test.js 목록) + copyBan BANNED_EVERYWHERE
  const words = [
    '효도', '불효', '후회하기 전에', '안부', '안심', '실시간', '지켜', '했는지 확인', '소식 없음', '연속',
    '치매', '두뇌', '뇌 건강', '인지 기능', '기억력', '노인', '깜빡', '잘하셨어요', '숙제', '귀여워',
    '무조건', '평생', '1위', '효과 보장', '돌봄', '실버', '케어',
  ];
  const res = [/아직/, /못 ?했/, /미완료/, /\d+일째/, /틀렸/, /치매|치료|예방/];
  const hits = TEXTS.flatMap(([n, t]) => [
    ...words.filter(w => t.includes(w)).map(w => `${n}: ${w}`),
    ...res.filter(re => re.test(t)).map(re => `${n}: ${re}`),
  ]);
  expect(hits).toEqual([]);
});

test('부모님 안내 그림에는 시키는 말(하세요)이 없다', () => {
  expect(TEXTS[0][1]).not.toMatch(/하세요/);
});

test('kit 3절 블록과 부모님 안내 그림의 글이 줄마다 같다', () => {
  expect(visibleLines(CARD)).toEqual(block(KIT, 'card'));
});
