// 테스터 모집 페이지 점검: node site/join/page.test.js
// 1) 외부 자원 금지(/c 와 같은 규칙): 방문자 IP·UA가 제3자에게 가지 않게. 사용자가 누르는 <a href>와 자체 무쿠키 스크립트(../js/recruit-utm.js)만 허용.
// 2) 마케팅 가드레일 금지어(docs/team/marketing/guardrails.md §1) — 보이는 글 및 OG 메타에서 검사.
// 3) 신청 버튼은 빈칸(신청서 링크)을 가리킨다 — scripts/render-site.mjs 가 https 주소로 채우고, 비면 게시하지 않는다.
const fs = require('fs');
const path = require('path');
const a = require('assert');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

const tagAttr = /<(?!a[\s>])[a-z][^>]*?\b(?:src|srcset|href|action|poster|data|formaction)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]*/gi;
const cssExternal = /@import|url\(\s*["']?\s*(?:https?:)?\/\//gi;
const networkOrRefresh = /http-equiv\s*=\s*["']?\s*refresh|\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b|new\s+Image\b/gi;
const found = [...(html.match(tagAttr) || []), ...(html.match(cssExternal) || []), ...(html.match(networkOrRefresh) || [])];
a.deepStrictEqual(found, [], '외부 자원·네트워크 호출: ' + found.join(' | '));

// 스크립트는 자체 무쿠키 ../js/recruit-utm.js, ../js/join-preview.js, join-staging.js (defer, 빈 본문) 3개만 허용(인라인 스크립트·인라인 이벤트 0건)
const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const expectedScripts = ['../js/recruit-utm.js', '../js/join-preview.js', 'join-staging.js'];
a.strictEqual(scriptTags.length, expectedScripts.length, '자체 무쿠키 스크립트 3개(recruit-utm.js, join-preview.js, join-staging.js)만 포함해야 함');
for (let i = 0; i < expectedScripts.length; i += 1) {
  const srcEsc = expectedScripts[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  a.ok(new RegExp(`\\bsrc="${srcEsc}"`).test(scriptTags[i][1]) && /\bdefer\b/.test(scriptTags[i][1]), `스크립트는 ${expectedScripts[i]} defer 이어야 함`);
  a.strictEqual(scriptTags[i][2].trim(), '', '인라인 스크립트 금지');
}
a.deepStrictEqual(html.match(/\son[a-z]+\s*=/gi) || [], [], '인라인 이벤트 핸들러(onclick 등) 금지');

// CSP script-src 'self' 및 default-src 'none' 확인
a.ok(/<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self';/.test(html), 'CSP script-src self 선언 필요');

// 자체 스크립트 3종 무쿠키·무네트워크·무스토리지·무innerHTML 검증
for (const relJs of ['../js/recruit-utm.js', '../js/join-preview.js', './join-staging.js']) {
  const jsPath = path.join(__dirname, relJs);
  a.ok(fs.existsSync(jsPath), `site/${relJs.replace(/^\.\.\//, '')} 파일이 존재해야 함`);
  const jsSrc = fs.readFileSync(jsPath, 'utf8');
  a.deepStrictEqual(
    jsSrc.match(/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage)\b|new\s+Image\b|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new\s+Function/gi) || [],
    [],
    `${relJs} 는 쿠키·네트워크·스토리지·innerHTML 을 사용할 수 없음`,
  );
}

const visible = html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<style[\s\S]*?<\/style>/g, '')
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace(/<[^>]+>/g, ' ');
const metaContent = [...html.matchAll(/<meta\b[^>]*\bcontent="([^"]*)"/gi)].map((m) => m[1]).join(' ');
const copySurface = `${visible} ${metaContent}`;

const banned = [
  '효도', '불효', '후회하기 전에', '안부', '안심', '실시간', '지켜', '했는지 확인', '소식 없음', '연속',
  '치매', '두뇌', '뇌 건강', '인지 기능', '기억력', '노인', '깜빡', '잘하셨어요', '숙제', '귀여워',
  '무조건', '평생', '1위', '효과 보장', '돌봄', '실버', '케어', '매일',
];
const hits = banned.filter((w) => copySurface.includes(w));
a.deepStrictEqual(hits, [], '가드레일 금지어: ' + hits.join(', '));
a.ok(!/치료|예방|하루\s*\d|\d+\s*초|\d+일째/.test(copySurface), '의료·효능·시간 약속·연속 압박 표현 금지');

const buttons = [...html.matchAll(/<a class="btn" href="([^"]*)"/g)].map((m) => m[1]);
a.ok(buttons.length >= 1, '신청 버튼이 있어야 함');
a.ok(
  buttons.every((h) => h === '{신청서 링크}' || /^https:\/\/docs\.google\.com\/forms\/[^\s"'<>{}]+$/.test(h)),
  '신청 버튼은 모두 {신청서 링크} 또는 유효한 Google Forms https 주소여야 함: ' + buttons.join(', '),
);

a.ok(!/<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html), '검색 허용(noindex 제거)');
a.ok(/<meta name="referrer" content="no-referrer">/.test(html), '리퍼러 비전송');
a.ok(html.includes('href="mailto:hello@gahwamansa.com">hello@gahwamansa.com</a>'), '확정 문의 메일(hello@gahwamansa.com) 반영');
a.ok(visible.includes('행복가게'), '확정 상호(행복가게) 반영');
a.deepStrictEqual(
  html.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '').match(/\{[^{}]*\}/g) || [],
  [],
  '/join/index.html 미치환 자리표시({...}) 0건',
);

// OG / Twitter 공유 메타 & 정적 이미지 존재 검증
a.ok(/<meta property="og:type" content="website">/.test(html), 'og:type 메타 필요');
a.ok(/<meta property="og:title" content="[^"]+">/.test(html), 'og:title 메타 필요');
a.ok(/<meta property="og:description" content="[^"]+">/.test(html), 'og:description 메타 필요');
a.ok(/<meta property="og:image" content="https:\/\/gahwamansa\.com\/img\/og-join\.png">/.test(html), 'og:image 메타 필요');
a.ok(/<meta property="og:image:width" content="1200">/.test(html), 'og:image:width 1200 필요');
a.ok(/<meta property="og:image:height" content="630">/.test(html), 'og:image:height 630 필요');
a.ok(/<meta name="twitter:card" content="summary_large_image">/.test(html), 'twitter:card 메타 필요');
a.ok(fs.existsSync(path.join(__dirname, '../img/og-join.png')), 'site/img/og-join.png 파일이 존재해야 함');
a.ok(fs.existsSync(path.join(__dirname, '../img/parent-preview.png')), 'site/img/parent-preview.png 파일이 존재해야 함');
a.ok(fs.existsSync(path.join(__dirname, '../img/step1-nostalgia-day01.jpg')), 'site/img/step1-nostalgia-day01.jpg 파일이 존재해야 함');
a.ok(/<figure class="preview">[\s\S]*?<img src="\.\.\/img\/parent-preview\.png"[^>]*\balt="[^"]{10,}"/.test(html), '첫 화면 실앱 미리보기 figure 및 접근성 alt 필요');
a.ok(
  /<figure class="letter-photo-frame">[\s\S]*?미리보기 예시 · AI 그림[\s\S]*?<img src="\.\.\/img\/step1-nostalgia-day01\.jpg"[^>]*\balt="[^"]{10,}"/.test(html),
  '1단계 부모님 카드에 오인지 방지 표기(미리보기 예시 · AI 그림)와 step1-nostalgia-day01.jpg 썸네일이 포함되어야 함',
);

a.ok(/만 19세 이상/.test(visible), '성인만 모집 고지(guardrails §4)');
a.ok(/30일 안에 지워요/.test(visible), '지우는 때 고지(guardrails §4)');
// 국외 이전·거부권 고지(개인정보 보호법 제28조의8 공개 항목, CHANGES.md LG-12 거부 문장): 자리표시 또는 PR #358 확정 문구 유지
const hasTransferPlaceholder = html.includes('{신청서 서비스 이름}') && html.includes('{신청서 보관 나라}');
const hasTransferConfirmed = html.includes('Google 설문지') && html.includes('미국 등 Google 데이터센터가 있는 나라');
a.ok(hasTransferPlaceholder || hasTransferConfirmed, '받는 곳·나라 국외 이전 고지');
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

// 6) Wave 5 /join 잔여 Low 2건 해소: 3단계 .promise-banner '0' 고아 줄바꿈 방지(0건 + nowrap) 및 빈 #share-status 여백 축소
a.ok(/\.nowrap\{[^}]*white-space\s*:\s*nowrap/.test(css), '.nowrap white-space: nowrap 스타일 선언');
a.ok(
  /<div class="promise-banner">[\s\S]*?<span class="nowrap">유도 0건<\/span><\/div>/.test(html),
  '3단계 .promise-banner 끝 0 고아 줄바꿈 방지(0건 + nowrap)',
);
a.ok(!/광고·결제 유도 0</.test(html), '3단계 .promise-banner 끝 단독 숫자 0 금지');
a.ok(
  /\.share-box \.share-status:empty\{[^}]*margin-top\s*:\s*0[^}]*min-height\s*:\s*0/.test(css),
  '공유 전 빈 #share-status 불필요 하단 여백 제거(:empty)',
);

// 7) Wave 6 /join 데스크톱(>=1024px) 2열 히어로 정합 (모바일 390px 폴드·WCAG AAA 불변 보호)
a.ok(/@media\s*\(min-width\s*:\s*1024px\)/.test(css), '데스크톱 2열 히어로 미디어 쿼리(@media (min-width:1024px)) 필요');
a.ok(/\.hero-stage\{[^}]*display\s*:\s*grid[^}]*grid-template-columns\s*:/.test(css), '데스크톱 .hero-stage 2열 grid 선언 필요');
a.ok(/<div class="hero-stage">[\s\S]*?<div class="hero-copy">[\s\S]*?<div class="hero-promise">[\s\S]*?<section id="parent-demo"/.test(html), '좌측 hero-copy·hero-promise + 우측 #parent-demo 2열 구조 필요');

// 8) Wave 4B-2 킨포크·코튼 한지 비주얼 통일 · "구독"/감탄부호 0건 · 56px+ CTA · 야간 OLED/16쪽 책자 탭 · site/v/ 연결
const lightTokens = extractTokens(rootLightMatch[1]);
a.strictEqual(lightTokens.bg.toUpperCase(), '#F5EFE6', '라이트 배경은 코튼 한지 #F5EFE6 이어야 함');
a.strictEqual(lightTokens.ink.toUpperCase(), '#231D19', '라이트 주 텍스트는 에스프레소 잉크 #231D19 이어야 함');
a.strictEqual(lightTokens.sub.toUpperCase(), '#433931', '라이트 보조 텍스트는 메타 잉크 #433931 이어야 함');
a.strictEqual(lightTokens.btn.toUpperCase(), '#762A18', '라이트 주 CTA는 딥 밀랍 #762A18 이어야 함');
a.strictEqual(lightTokens['on-btn'].toUpperCase(), '#FAF6F0', '라이트 CTA 텍스트는 웜 크림 #FAF6F0 이어야 함');
a.ok(contrastRatio(lightTokens['on-btn'], lightTokens.btn) >= 9.2, '주 CTA 대비 >= 9.2:1 (9.22:1)');
a.ok(/\.btn\{[^}]*min-height\s*:\s*(?:3\.625rem|3\.5rem|56px|58px)/.test(css), '주 CTA 최소 높이 56px(3.5rem) 이상');
a.ok(!copySurface.includes('구독'), '/join 본문·메타에 "구독" 문구 0건');
a.ok(!/[가-힣][^'"`\n<>]*!/.test(copySurface), '/join 본문·메타에 한글 감탄부호(!) 0건');
a.ok(/거실 탁자 위 큰 글씨 액자와 16쪽 한지 책자/.test(visible), '1st-fold 킨포크 헤드라인 포함');
a.ok(/야간/.test(visible) && /탁상 시계|밤 시계/.test(visible), '야간 탁상 시계 탭 포함');
a.ok(/16쪽/.test(visible) && /href="\.\.\/v\//.test(html), 'site/v/ 음성 엽서 바로 체험 링크 연결');
a.ok(/숨은 참조/.test(visible), '2주 비공개 테스트 숨은 참조 안내 포함');

// 9) Wave 4B-2 Round 2 (M-04 & L-04): 탭·모드 버튼 간격 >= 12px · 내부 표기(v1/OLED) 순화 · 모바일 hero-lead 가독성 · decoding=async
const smallGapBlocks = [...css.matchAll(/(?:\.step-tabs|\.mode-switch)\{[^}]*\bgap\s*:\s*(\d+)px/g)]
  .map((m) => Number(m[1]))
  .filter((n) => n < 12);
a.deepStrictEqual(smallGapBlocks, [], '.step-tabs 및 .mode-switch 버튼 간격은 전 브레이크포인트에서 >= 12px 이어야 함');
a.ok(!/\(v1\)/.test(visible), '사용자 노출 본문에 내부 버전 표기 (v1) 0건 (L-04)');
a.ok(!/\bOLED\b/.test(visible), '사용자 노출 본문에 하드웨어 약어 OLED 0건 (L-04)');
a.ok(/@media\s*\(max-width:520px\)\{[\s\S]*?\.hero-lead\{[^}]*font-size\s*:\s*1\.(?:1875|25)rem/.test(css), '모바일 <=520px .hero-lead >= 1.1875rem 유지 (L-04)');
a.ok(/<img\s+src="\.\.\/img\/step1-nostalgia-day01\.jpg"[^>]*\bdecoding="async"/.test(html), 'step1 썸네일 decoding="async" 포함');
a.ok(/<img\s+src="\.\.\/img\/parent-preview\.png"[^>]*\bdecoding="async"/.test(html), 'parent-preview decoding="async" 포함');

const styleCss = fs.readFileSync(path.join(__dirname, '../style.css'), 'utf8');
a.ok(styleCss.toUpperCase().includes('#F5EFE6') && styleCss.toUpperCase().includes('#762A18'), 'site/style.css 도 킨포크·코튼 한지 토큰으로 통일');

console.log('join page OK');
