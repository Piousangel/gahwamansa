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

const buttons = [...html.matchAll(/<a class="btn" href="([^"]*)"/g)].map((m) => m[1]);
a.ok(buttons.length >= 1, '신청 버튼이 있어야 함');
a.ok(buttons.every((h) => h === '{신청서 링크}'), '신청 버튼은 모두 {신청서 링크}: ' + buttons.join(', '));

a.ok(/<meta name="robots" content="noindex">/.test(html), '검색에 올리지 않음');
a.ok(/만 19세 이상/.test(visible), '성인만 모집 고지(guardrails §4)');
a.ok(/30일 안에 지워요/.test(visible), '지우는 때 고지(guardrails §4)');
// 국외 이전·거부권 고지(개인정보 보호법 제28조의8 공개 항목, CHANGES.md LG-12 거부 문장): 보관 나라 빈칸이 비면 게시되지 않는다
a.ok(html.includes('{신청서 서비스 이름}') && html.includes('{신청서 보관 나라}'), '받는 곳·나라 빈칸');
a.ok(/테스트에 초대해 드릴 수 없어요/.test(visible), '안 주셔도 된다는 것과 그 결과');
console.log('join page OK');
