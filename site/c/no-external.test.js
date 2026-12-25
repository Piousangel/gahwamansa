// 초대 안내 페이지는 방문자 IP·UA를 제3자에게 보내지 않는다(외부 글꼴·스크립트·스타일·이미지·요청 금지).
// 방침에 이 전송이 적혀 있지 않으므로(privacy 6절) 외부 자원을 넣으면 방침과 사실이 어긋난다.
// 사용자가 눌러야 가는 일반 링크(<a href>)는 허용한다.
const fs = require('fs');
const path = require('path');
const a = require('assert');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const platformJs = fs.readFileSync(path.join(__dirname, 'platform.js'), 'utf8');

// 1) <a> 말고 다른 태그의 자원 속성이 외부(스킴 또는 //)를 가리키면 안 된다. 따옴표 종류·대소문자·따옴표 없음 모두.
const tagAttr = /<(?!a[\s>])[a-z][^>]*?\b(?:src|srcset|href|action|poster|data|formaction)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]*/gi;
// 2) CSS 외부 불러오기
const cssExternal = /@import|url\(\s*["']?\s*(?:https?:)?\/\//gi;
// 3) 자동 이동·인라인 JS의 네트워크 호출
const other = /http-equiv\s*=\s*["']?\s*refresh|\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b|new\s+Image\b/gi;

const found = [
  ...(html.match(tagAttr) || []),
  ...(html.match(cssExternal) || []),
  ...(html.match(other) || []),
  ...(platformJs.match(other) || []),
];
a.deepStrictEqual(found, [], '외부 자원·요청: ' + found.join(' | '));
a.strictEqual(/innerHTML/.test(html) || /innerHTML/.test(platformJs), false, 'XSS 방어: innerHTML 금지');

// 시험 자체 점검: 흔한 우회 형태를 실제로 잡는지
const bad = [
  '<link href="https://fonts.googleapis.com/x" rel="stylesheet">',
  "<link href='//fonts.googleapis.com/x'>",
  '<script src=//cdn.example.com/a.js></script>',
  '<IMG SRC="https://x.test/a.png">',
  '<style>@import "x.css";</style>',
  '<style>p{background:url(//x.test/a.png)}</style>',
  '<meta http-equiv=refresh content="0;url=//x.test">',
  '<script>fetch("/x")</script>',
];
for (const b of bad) {
  const hit = (b.match(tagAttr) || []).length + (b.match(cssExternal) || []).length + (b.match(other) || []).length;
  a.ok(hit > 0, '못 잡음: ' + b);
}
a.strictEqual((('<a href="https://play.google.com/x">').match(tagAttr) || []).length, 0, '<a> 링크는 허용');
console.log('no-external OK');
