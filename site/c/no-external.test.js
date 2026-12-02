// 초대 안내 페이지는 방문자 IP·UA를 제3자에게 보내지 않는다(외부 글꼴·스크립트·스타일 금지).
// 방침에 이 전송이 적혀 있지 않으므로(privacy 6절) 외부 자원을 넣으면 방침과 사실이 어긋난다.
const fs = require('fs');
const path = require('path');
const a = require('assert');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)\s*=\s*"(https?:)?\/\/[^"]+"/g)].map((m) => m[0]);
const css = [...html.matchAll(/url\(\s*['"]?(https?:)?\/\/[^)]+\)|@import[^;]*https?:/g)].map((m) => m[0]);
a.deepStrictEqual(refs.concat(css), [], '외부 자원: ' + refs.concat(css).join(', '));
console.log('no-external OK');
