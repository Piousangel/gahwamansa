import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { BANNED_WORDS, contrastRatio } from '../../scripts/day0-play-preflight.mjs';
import { CORE_BANNED_PATTERNS } from '../../scripts/check-play-dday-kit.mjs';

const require = createRequire(import.meta.url);
const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(THIS_DIR, '..');

const VOICE_HTML_PATH = path.join(THIS_DIR, 'index.html');
const VOICE_CORE_PATH = path.join(THIS_DIR, 'voice-card-core.js');
const DEMO_AUDIO_PATH = path.join(THIS_DIR, 'audio/demo-voice-greeting.m4a');
const NOT_FOUND_HTML_PATH = path.join(SITE_DIR, '404.html');

const EXPECTED_SEED_TOKENS = [
  'ginkgo2612a',
  'lunch2612b',
  'tangerine12c',
  'teacup2612d',
  'dinner2612e',
  'winter2612f',
  'walk2612g',
  'book2612h',
  'seojun2612i',
  'morning2612j',
  'meal2612k',
  'yearend2612l',
  'sunday-w01-2612',
];

function extractCssTokens(block) {
  return Object.fromEntries(
    [...block.matchAll(/--([a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]),
  );
}

function stripNonVisible(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, '\n');
}

test('T1: site/v/ 및 site/404.html 외부 CDN·폰트·트래커·네트워크·스토리지·innerHTML 0건', () => {
  assert.ok(fs.existsSync(VOICE_CORE_PATH), 'site/v/voice-card-core.js 파일이 존재해야 함');
  assert.ok(fs.existsSync(NOT_FOUND_HTML_PATH), 'site/404.html 파일이 존재해야 함');
  assert.ok(fs.existsSync(DEMO_AUDIO_PATH), 'site/v/audio/demo-voice-greeting.m4a 로컬 데모 오디오가 존재해야 함');

  const voiceHtml = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const voiceCore = fs.readFileSync(VOICE_CORE_PATH, 'utf8');
  const notFoundHtml = fs.readFileSync(NOT_FOUND_HTML_PATH, 'utf8');

  const tagAttr = /<(?!a[\s>])[a-z][^>]*?\b(?:src|srcset|href|action|poster|data|formaction)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]*/gi;
  const cssExternal = /@import|url\(\s*["']?\s*(?:https?:)?\/\//gi;
  const forbiddenApi = /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB)\b|new\s+Image\b|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new\s+Function/gi;

  for (const [name, src] of [
    ['site/v/index.html', voiceHtml],
    ['site/v/voice-card-core.js', voiceCore],
    ['site/404.html', notFoundHtml],
  ]) {
    assert.deepEqual(src.match(tagAttr) || [], [], `${name}: 외부 태그 자원 0건`);
    assert.deepEqual(src.match(cssExternal) || [], [], `${name}: 외부 CSS 자원 0건`);
    assert.deepEqual(src.match(forbiddenApi) || [], [], `${name}: 네트워크·쿠키·스토리지·innerHTML 0건`);
    assert.doesNotMatch(src, /fonts\.googleapis\.com|gtag|analytics|pixel/i, `${name}: 트래커/웹폰트 0건`);
  }

  assert.match(voiceHtml, /<meta\s+http-equiv="Content-Security-Policy"\s+content="default-src 'none';/i);
  assert.match(voiceHtml, /<meta\s+name="referrer"\s+content="no-referrer"/i);
  assert.match(notFoundHtml, /<meta\s+http-equiv="Content-Security-Policy"\s+content="default-src 'none';/i);
});

test('T2: site/v/ 및 site/404.html 금지어 38종·"구독"·감탄부호(!)·개발 크롬 0건', () => {
  const voiceHtml = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const voiceCore = fs.readFileSync(VOICE_CORE_PATH, 'utf8');
  const notFoundHtml = fs.readFileSync(NOT_FOUND_HTML_PATH, 'utf8');

  const surfaces = [
    ['site/v/index.html (visible)', stripNonVisible(voiceHtml)],
    ['site/v/index.html (raw)', voiceHtml],
    ['site/v/voice-card-core.js', voiceCore],
    ['site/404.html (visible)', stripNonVisible(notFoundHtml)],
  ];

  const extraForbidden = ['구독', '테스트', '수고했어요', '응원해요', '어르신'];
  const devChromeRe = /\b(?:Wave\s*[0-9]+|WCAG|fontScale|DEV)\b|파일럿|프리뷰/i;

  for (const [label, text] of surfaces) {
    if (!label.includes('(raw)')) {
      for (const word of [...BANNED_WORDS, ...extraForbidden]) {
        assert.equal(text.includes(word), false, `${label}: 금지어 '${word}' 검출`);
      }
      for (const { label: patLabel, re } of CORE_BANNED_PATTERNS) {
        assert.equal(re.test(text), false, `${label}: ${patLabel} 검출`);
      }
      assert.equal(devChromeRe.test(text), false, `${label}: 개발 크롬 노출 금지`);
    }
    assert.doesNotMatch(text, /[가-힣][^'"`\n<>]*!/, `${label}: 한글 감탄부호(!) 0건`);
  }
});

test('T3: 킨포크·코튼 한지 팔레트 1:1 정합 및 라이트·다크 전 텍스트 WCAG 2.1 AAA(>=7.0:1, 주CTA >=9.2:1) 수학 검증', () => {
  const html = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, '내부 style 블록 존재');
  const css = styleMatch[1];

  // 확정 하이브리드 킨포크·코튼 한지 팔레트 7색 포함 검증
  for (const hex of ['#F5EFE6', '#EBE2D5', '#231D19', '#433931', '#762A18', '#682312', '#56614E']) {
    assert.ok(css.toUpperCase().includes(hex), `확정 킨포크 토큰 ${hex} 포함 필요`);
  }

  // 조각형 캡슐 CTA(border-radius: 999px) 및 사진 프레임 무테두리(border: 0 / none) 검증
  assert.match(css, /\.btn-listen\s*\{[^}]*border-radius\s*:\s*999px/, '메인 재생 버튼은 조각형 캡슐(999px)이어야 함');
  assert.doesNotMatch(css, /\.photo-frame\s*\{[^}]*border\s*:\s*[1-9]/, '사진 매트는 1px+ 테두리 없는 무테두리여야 함');

  const rootLightMatch = css.match(/:root\s*\{([^}]+)\}/);
  const rootDarkMatch = css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]+)\}/);
  assert.ok(rootLightMatch, '라이트 :root 토큰 블록 필요');
  assert.ok(rootDarkMatch, '다크 :root 토큰 블록 필요');

  const light = extractCssTokens(rootLightMatch[1]);
  const dark = extractCssTokens(rootDarkMatch[1]);

  // 라이트 모드 핵심 대비 수학 검증
  assert.ok(contrastRatio(light.ink, light.hanji) >= 14.5, `ink/hanji >= 14.5:1 (실측 ${contrastRatio(light.ink, light.hanji).toFixed(2)})`);
  assert.ok(contrastRatio(light.meta, light.hanji) >= 9.5, `meta/hanji >= 9.5:1 (실측 ${contrastRatio(light.meta, light.hanji).toFixed(2)})`);
  assert.ok(contrastRatio(light['meta-soft'], light.pressed) >= 9.0, `meta-soft/pressed >= 9.0:1`);
  assert.ok(contrastRatio(light['on-cta'], light['wax-cta']) >= 9.2, `on-cta/wax-cta >= 9.2:1 (실측 ${contrastRatio(light['on-cta'], light['wax-cta']).toFixed(2)})`);
  assert.ok(contrastRatio(light['wax-ink'], light.hanji) >= 9.5, `wax-ink/hanji >= 9.5:1`);
  assert.ok(contrastRatio(light['wax-ink'], light.pressed) >= 8.5, `wax-ink/pressed >= 8.5:1`);

  // 다크 OLED 모드 핵심 대비 수학 검증
  for (const [fg, bg] of [
    ['ink', 'hanji'],
    ['meta', 'hanji'],
    ['meta-soft', 'pressed'],
    ['on-cta', 'wax-cta'],
    ['wax-ink', 'hanji'],
    ['wax-ink', 'pressed'],
  ]) {
    assert.ok(dark[fg] && dark[bg], `다크 토큰 누락: --${fg} 또는 --${bg}`);
    const ratio = contrastRatio(dark[fg], dark[bg]);
    assert.ok(ratio >= 7.0, `dark --${fg}/--${bg} WCAG AAA >= 7.0:1 (실측 ${ratio.toFixed(2)})`);
  }
});

test('T4: 20pt+(>=20px / >=1.25rem) 본문 · 56px+ 버튼 · >=12px 간격 · 200% 가로 넘침 0px · reduced-motion · ARIA 완비', () => {
  const html = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];

  // 본문 >= 1.25rem (20px at 100%, 40px at 200%) 및 가로 넘침 방지
  assert.match(css, /body\s*\{[^}]*font-size\s*:\s*1\.25rem/, 'body 본문은 1.25rem(20px+) rem 단위여야 함');
  assert.match(css, /word-break\s*:\s*keep-all/);
  assert.match(css, /overflow-wrap\s*:\s*anywhere/);
  assert.match(css, /overflow-x\s*:\s*hidden/);
  assert.match(css, /prefers-reduced-motion\s*:\s*reduce/);
  assert.match(css, /:focus-visible/);

  // 주요 버튼 min-height >= 56px, 인접 버튼 gap >= 12px
  assert.match(css, /\.btn-listen\s*\{[^}]*min-height\s*:\s*(?:5[6-9]|[6-9][0-9])px/);
  assert.match(css, /\.btn-slow\s*\{[^}]*min-height\s*:\s*(?:5[6-9]|[6-9][0-9])px/);
  assert.match(css, /\.btn-share\s*\{[^}]*min-height\s*:\s*(?:5[6-9]|[6-9][0-9])px/);
  assert.match(css, /\.controls\s*\{[^}]*gap\s*:\s*(?:1[2-9]|[2-9][0-9])px/);

  // 시맨틱 ARIA 및 스킵 링크
  assert.match(html, /<a\s+class="skip"\s+href="#main-content"/);
  assert.match(html, /<main\s+id="main-content"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /aria-pressed=/);
  assert.match(html, /aria-expanded=/);
  assert.match(html, /role="progressbar"/);
  assert.match(html, /preservesPitch\s*=\s*true/);
});

test('T5: 12월호 시드 13개 토큰 전수 파싱(?id/#token//v/token) · 에셋 실존 · 미지 토큰 안전 폴백 검증', () => {
  const core = require(VOICE_CORE_PATH);
  assert.equal(Object.keys(core.VOICE_POSTCARDS).length, 13, '12월호 시드 13개 토큰이 모두 등록되어야 함');

  for (const token of EXPECTED_SEED_TOKENS) {
    const resolved = core.resolvePostcard({ search: `?id=${token}`, hash: '', pathname: '/v/' });
    assert.equal(resolved.isFallback, false, `${token}: 시드 매칭 성공`);
    assert.equal(resolved.token, token);
    assert.ok(resolved.card.senderName.length >= 2, `${token}: 화자 이름`);
    assert.ok(resolved.card.dateLabel.length >= 4, `${token}: 날짜`);
    assert.ok(resolved.card.transcript.length >= 15, `${token}: 큰 글씨 자막`);
    assert.ok(resolved.card.durationSec >= 10, `${token}: 재생 길이`);
    assert.ok(fs.existsSync(path.join(THIS_DIR, resolved.card.photo)), `${token}: 사진 실존 (${resolved.card.photo})`);
    assert.ok(fs.existsSync(path.join(THIS_DIR, resolved.card.audio)), `${token}: 오디오 실존 (${resolved.card.audio})`);

    // #token, /v/<token>, /v/<token>/ 라우팅 모두 동일하게 파싱
    assert.equal(core.extractTokenFromLocation({ search: '', hash: `#${token}`, pathname: '/v/' }), token);
    assert.equal(core.extractTokenFromLocation({ search: '', hash: '', pathname: `/v/${token}` }), token);
    assert.equal(core.extractTokenFromLocation({ search: '', hash: '', pathname: `/v/${token}/` }), token);
  }

  // 알 수 없는 토큰 및 XSS 시도 시 안전 대표 엽서 폴백 + 안내 문구
  const unknown = core.resolvePostcard({ search: '?id=unknown-xyz-999', hash: '', pathname: '/v/' });
  assert.equal(unknown.isFallback, true);
  assert.equal(unknown.requestedToken, 'unknown-xyz-999');
  assert.ok(unknown.fallbackNotice.includes('대표 가족 엽서'));
  assert.equal(unknown.card.token, 'ginkgo2612a');

  const xss = core.extractTokenFromLocation({ search: '?id=<script>alert(1)</script>', hash: '', pathname: '/v/' });
  assert.equal(/[<>"'()]/.test(xss), false, 'XSS 특수문자 제거');
});

test('T6: 음성 공유 CTA(추적 파라미터 0건) 및 /join/ 책자 만들기 CTA 검증', () => {
  const core = require(VOICE_CORE_PATH);
  const html = fs.readFileSync(VOICE_HTML_PATH, 'utf8');

  assert.match(html, /이 목소리 엽서 가족에게 나누기/);
  assert.match(html, /우리 집도 16쪽 한지 사진책 만들기/);
  assert.match(html, /href="\/join\/"/);

  // 공유 URL은 utm/fbclid 등 추적 파라미터를 0건으로 제거한다
  const cleanUrl = core.buildCleanShareUrl(
    'https://gahwamansa.com/v/?id=tangerine12c&utm_source=kakao&fbclid=abc123&evil=1',
    'tangerine12c',
  );
  assert.equal(cleanUrl, 'https://gahwamansa.com/v/?id=tangerine12c');
  assert.equal(core.formatTime(84), '1:24');
  assert.equal(core.formatTime(18), '0:18');
});

test('T7: site/404.html 정적 호스팅 /v/<token> 안전 리다이렉트 및 WCAG AAA 검증', () => {
  const html = fs.readFileSync(NOT_FOUND_HTML_PATH, 'utf8');
  assert.match(html, /\/v\//);
  assert.match(html, /window\.location\.replace/);
  assert.match(html, /href="\/join\/"/);
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const light = extractCssTokens(css.match(/:root\s*\{([^}]+)\}/)[1]);
  assert.ok(contrastRatio(light.ink, light.hanji) >= 14.0);
  assert.ok(contrastRatio(light['on-cta'], light['wax-cta']) >= 9.0);
});
