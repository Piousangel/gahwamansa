// 테스터 모집 페이지 점검: node site/join/page.test.js
// 1) 외부 자원 금지(/c 와 같은 규칙): 방문자 IP·UA가 제3자에게 가지 않게. 사용자가 누르는 <a href>는 허용.
// 2) 마케팅 가드레일 금지어(docs/team/marketing/guardrails.md §1) — 보이는 글에서만 센다(주석·style 제외).
// 3) 신청 버튼은 빈칸(신청서 링크)을 가리킨다 — scripts/render-site.mjs 가 https 주소로 채우고, 비면 게시하지 않는다.
const fs = require('fs');
const path = require('path');
const a = require('assert');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

const tagAttr = /<(?!a[\s>])[a-z][^>]*?\b(?:src|srcset|href|action|poster|data|formaction)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]*/gi;
const cssExternal = /@import|url\(\s*["']?\s*(?:https?:)?\/\//gi;
const other = /<script\b|http-equiv\s*=\s*["']?\s*refresh|\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b|new\s+Image\b/gi;
const found = [...(html.match(tagAttr) || []), ...(html.match(cssExternal) || []), ...(html.match(other) || [])];
a.deepStrictEqual(found, [], '외부 자원·스크립트: ' + found.join(' | '));

const visible = html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<style[\s\S]*?<\/style>/g, '')
  .replace(/<[^>]+>/g, ' ');
const banned = [
  '효도', '불효', '후회하기 전에', '안부', '안심', '실시간', '지켜', '했는지 확인', '소식 없음', '연속',
  '치매', '두뇌', '뇌 건강', '인지 기능', '기억력', '노인', '깜빡', '잘하셨어요', '숙제', '귀여워',
  '무조건', '평생', '1위', '효과 보장', '돌봄', '실버', '케어',
];
const hits = banned.filter((w) => visible.includes(w));
a.deepStrictEqual(hits, [], '가드레일 금지어: ' + hits.join(', '));
a.ok(!/치료|예방/.test(visible), '의료·효능 금지 표현(치료·예방) 금지');

const buttons = [...html.matchAll(/<a class="btn" href="([^"]*)"/g)].map((m) => m[1]);
a.ok(buttons.length >= 1, '신청 버튼이 있어야 함');
a.ok(buttons.every((h) => h === '{신청서 링크}'), '신청 버튼은 모두 {신청서 링크}: ' + buttons.join(', '));

a.ok(/<meta name="robots" content="noindex">/.test(html), '검색에 올리지 않음');
a.ok(/<meta name="referrer" content="no-referrer">/.test(html), '리퍼러 비전송');
a.ok(/만 19세 이상/.test(visible), '성인만 모집 고지(guardrails §4)');
a.ok(/30일 안에 지워요/.test(visible), '지우는 때 고지(guardrails §4)');
// 국외 이전·거부권 고지(개인정보 보호법 제28조의8 공개 항목, CHANGES.md LG-12 거부 문장): 보관 나라 빈칸이 비면 게시되지 않는다
a.ok(html.includes('{신청서 서비스 이름}') && html.includes('{신청서 보관 나라}'), '받는 곳·나라 빈칸');
a.ok(/테스트에 초대해 드릴 수 없어요/.test(visible), '안 주셔도 된다는 것과 그 결과');

// 4) 시니어 200% 큰 글씨 · 모바일 접근성 · WCAG AAA 대비 · 랜드마크 구조 점검
const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
a.ok(styleMatch, '내부 style 블록이 있어야 함');
const css = styleMatch[1];
a.ok(/word-break\s*:\s*keep-all/.test(css), '한국어 낱말 단위 줄바꿈(word-break: keep-all)');
a.ok(/overflow-wrap\s*:\s*anywhere/.test(css), '긴 이메일·URL 가로 넘침 방지(overflow-wrap: anywhere)');
a.ok(/:focus-visible/.test(css), '키보드·스위치 접근성 focus-visible 스타일');
a.ok(/\.touch-link\{[^}]*min-height\s*:\s*48px/.test(css), '.touch-link 최소 터치 높이 48px 선언');
a.ok(/\.skip:focus,\.skip:focus-visible\{[^}]*min-height\s*:\s*48px/.test(css), '.skip 포커스 시 최소 터치 높이 48px 선언');
a.ok(/\.skip:focus,\.skip:focus-visible\{[^}]*max-width\s*:\s*calc\(100vw\s*-\s*24px\)/.test(css), '.skip 포커스 시 뷰포트 폭 제한(calc(100vw - 24px))');
a.ok(/<a class="skip" href="#main-content">/.test(html) && /<main id="main-content"/.test(html), '본문 바로가기 스킵 링크와 대상 main 랜드마크');
a.ok(/<header class="brand">/.test(html) && /<\/main>\s*<footer>/.test(html), '최상위 header/main/footer 랜드마크 분리');

// 모든 링크가 CTA(.btn) · 스킵(.skip) · 48px 이상 터치 링크(.touch-link) 중 하나여야 함
const linkTags = [...html.matchAll(/<a\s+([^>]+)>/g)].map((m) => m[1]);
a.ok(linkTags.length >= 4, '신청 버튼·방침·문의·스킵 링크가 있어야 함');
a.ok(
  linkTags.every((attrs) => /\bclass="(?:btn|skip|touch-link)"/.test(attrs)),
  '모든 링크는 48px 이상 터치 영역 클래스를 가져야 함: ' + linkTags.join(' | '),
);

function parseHex(hex) {
  const clean = hex.replace('#', '');
  const nums = [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16) / 255);
  return nums.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
}
function contrastRatio(hexA, hexB) {
  const lum = (hex) => {
    const [r, g, b] = parseHex(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(hexA);
  const l2 = lum(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function extractTokens(block) {
  return Object.fromEntries([...block.matchAll(/--([a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}
const rootLightMatch = css.match(/:root\{([^}]+)\}/);
const rootDarkMatch = css.match(/@media\s*\(prefers-color-scheme:dark\)\{:root\{([^}]+)\}\}/);
a.ok(rootLightMatch && rootDarkMatch, '라이트·다크 토큰 블록이 있어야 함');
for (const [mode, raw] of [['light', rootLightMatch[1]], ['dark', rootDarkMatch[1]]]) {
  const t = extractTokens(raw);
  a.ok(contrastRatio(t.ink, t.bg) >= 7.5, `${mode} ink/bg WCAG AAA(>=7.50): ${contrastRatio(t.ink, t.bg).toFixed(2)}`);
  a.ok(contrastRatio(t.sub, t.bg) >= 7.5, `${mode} sub/bg WCAG AAA(>=7.50): ${contrastRatio(t.sub, t.bg).toFixed(2)}`);
  a.ok(contrastRatio(t.sub, t.card) >= 7.5, `${mode} sub/card WCAG AAA(>=7.50): ${contrastRatio(t.sub, t.card).toFixed(2)}`);
  a.ok(contrastRatio(t['on-btn'], t.btn) >= 7.5, `${mode} on-btn/btn WCAG AAA(>=7.50): ${contrastRatio(t['on-btn'], t.btn).toFixed(2)}`);
}

// 5) B안 외부 테스터 12가족 모집 핵심 가치 정합화 점검
a.ok(/12가족/.test(visible), '12가족 모집 안내가 포함되어야 함');
a.ok(/가족의 따뜻한 편지|오늘의 가족 편지/.test(visible), 'B안 가족 편지 가치가 반영되어야 함');
a.ok(/큰 글씨/.test(visible), '부모님 전용 큰 글씨 안내가 포함되어야 함');
a.ok(/카카오톡 초대 링크/.test(visible), '카카오톡 초대 링크 1탭 연결 안내가 포함되어야 함');
a.ok(/결제 유도/.test(visible) && /광고/.test(visible), '결제 유도·광고 없음 안내가 포함되어야 함');

console.log('join page OK');
