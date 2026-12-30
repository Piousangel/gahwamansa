import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { BANNED_WORDS, contrastRatio } from '../../scripts/day0-play-preflight.mjs';
import { CORE_BANNED_PATTERNS } from '../../scripts/check-play-dday-kit.mjs';

const require = createRequire(import.meta.url);
const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(THIS_DIR, '..');
const REPO_ROOT = path.resolve(SITE_DIR, '..');

const VOICE_HTML_PATH = path.join(THIS_DIR, 'index.html');
const VOICE_CORE_PATH = path.join(THIS_DIR, 'voice-card-core.js');
const VOICE_UI_PATH = path.join(THIS_DIR, 'voice-card-ui.js');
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

function stripStyleAndTagsKeepScripts(html) {
  const noComments = html.replace(/<!--[\s\S]*?-->/g, '');
  const noStyle = noComments.replace(/<style[\s\S]*?<\/style>/g, '');
  const scripts = [...noStyle.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
  const visible = noStyle.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '\n');
  return `${visible}\n${scripts}`;
}

// Node vm에서 site/v/voice-card-ui.js 런타임 동작을 직접 실행하는 경량 가짜 DOM 하네스
function mountVoiceUiInVm({
  search = '',
  hash = '',
  pathname = '/v/',
  href = '',
  userAgent = 'Mozilla/5.0 (Linux; Android 14)',
  playImpl = null,
  navigatorExtra = {},
  execCommandImpl = () => true,
  extraIds = [],
  prefersReducedMotion = false,
} = {}) {
  const coreSrc = fs.readFileSync(VOICE_CORE_PATH, 'utf8');
  const uiSrc = fs.readFileSync(VOICE_UI_PATH, 'utf8');

  const elements = Object.create(null);
  function makeEl(id, initial = {}) {
    const attrs = { ...(initial.attrs || {}) };
    const listeners = Object.create(null);
    const classes = new Set();
    const el = {
      id,
      textContent: initial.textContent || '',
      hidden: Boolean(initial.hidden),
      style: {},
      alt: '',
      value: '',
      currentTime: 0,
      duration: initial.duration ?? 6.79,
      playbackRate: 1.0,
      preservesPitch: false,
      mozPreservesPitch: false,
      webkitPreservesPitch: false,
      _reflowReads: 0,
      get offsetWidth() {
        this._reflowReads += 1;
        return 320;
      },
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        contains(c) { return classes.has(c); },
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
        if (k === 'alt') this.alt = String(v);
      },
      getAttribute(k) {
        return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
      },
      addEventListener(type, fn) {
        (listeners[type] ||= []).push(fn);
      },
      dispatch(type, ev = {}) {
        for (const fn of listeners[type] || []) fn(ev);
      },
      pause() {
        this._pauseCount = (this._pauseCount || 0) + 1;
      },
      play() {
        this._playCount = (this._playCount || 0) + 1;
        if (playImpl) return playImpl(this);
        return Promise.resolve();
      },
      focus() {},
      select() {},
      _attrs: attrs,
      _listeners: listeners,
      _playCount: 0,
      _pauseCount: 0,
    };
    return el;
  }

  const ids = [
    'listen-btn', 'listen-label', 'slow-btn', 'slow-label',
    'transcript-btn', 'transcript-btn-label', 'voice-subtitle-panel',
    'audio-status', 'time-readout', 'audio-progress', 'progress-fill',
    'wave-bars', 'connect-btn', 'share-postcard-btn', 'share-status',
    'voice-audio', 'sender-tag', 'issue-folio', 'postcard-heading',
    'postcard-date', 'postcard-photo', 'postcard-caption', 'voice-subtitle',
    'fallback-notice',
    ...extraIds,
  ];
  for (const id of ids) {
    elements[id] = makeEl(id, {
      hidden: id === 'fallback-notice',
      attrs: id === 'transcript-btn' ? { 'aria-expanded': 'true' } : id === 'slow-btn' ? { 'aria-pressed': 'true' } : {},
    });
  }

  const createdContexts = [];
  class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.destination = {};
      createdContexts.push(this);
    }
    createBiquadFilter() {
      return { type: '', frequency: { value: 0 }, Q: { value: 0 }, gain: { value: 0 }, connect() {} };
    }
    createOscillator() {
      return { type: '', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} };
    }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    }
    close() {
      this.state = 'closed';
    }
  }

  let nextTimerId = 1;
  const activeTimeouts = new Map();
  const activeIntervals = new Map();

  const fullHref = href || `https://gahwamansa.com${pathname}${search}${hash}`;
  const document = {
    title: '',
    readyState: 'complete',
    body: {
      appendChild(n) { n.parentNode = this; },
      removeChild(n) { n.parentNode = null; },
    },
    getElementById(id) {
      return elements[id] || null;
    },
    createElement(tag) {
      return makeEl(`created-${tag}`);
    },
    execCommand: execCommandImpl,
    addEventListener() {},
  };

  const windowObj = {
    location: { search, hash, pathname, href: fullHref },
    navigator: { userAgent, ...navigatorExtra },
    document,
    AudioContext: FakeAudioContext,
    URLSearchParams,
    URL,
    Date,
    Number,
    Math,
    Promise,
    matchMedia(query) {
      return { matches: query.includes('prefers-reduced-motion: reduce') ? prefersReducedMotion : false };
    },
    setTimeout(fn, ms) {
      const id = nextTimerId++;
      activeTimeouts.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) {
      activeTimeouts.delete(id);
    },
    setInterval(fn, ms) {
      const id = nextTimerId++;
      activeIntervals.set(id, { fn, ms });
      return id;
    },
    clearInterval(id) {
      activeIntervals.delete(id);
    },
  };
  windowObj.window = windowObj;

  const ctx = vm.createContext({
    ...windowObj,
    console,
  });
  vm.runInContext(coreSrc, ctx);
  vm.runInContext(uiSrc, ctx);

  return {
    elements,
    document,
    window: windowObj,
    createdContexts,
    activeTimeouts,
    activeIntervals,
    getLeakedAudioCtxCount() {
      return createdContexts.filter((c) => c.state !== 'closed').length;
    },
  };
}

test('T1: site/v/ 및 site/404.html 외부 CDN·폰트·트래커·네트워크·스토리지·innerHTML 0건 + 엄격 CSP script-src self + noindex (L-02)', () => {
  assert.ok(fs.existsSync(VOICE_CORE_PATH), 'site/v/voice-card-core.js 파일이 존재해야 함');
  assert.ok(fs.existsSync(VOICE_UI_PATH), 'site/v/voice-card-ui.js 외부 스크립트 파일이 존재해야 함 (L-02)');
  assert.ok(fs.existsSync(NOT_FOUND_HTML_PATH), 'site/404.html 파일이 존재해야 함');
  assert.ok(fs.existsSync(DEMO_AUDIO_PATH), 'site/v/audio/demo-voice-greeting.m4a 로컬 데모 오디오가 존재해야 함');

  const voiceHtml = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const voiceCore = fs.readFileSync(VOICE_CORE_PATH, 'utf8');
  const voiceUi = fs.readFileSync(VOICE_UI_PATH, 'utf8');
  const notFoundHtml = fs.readFileSync(NOT_FOUND_HTML_PATH, 'utf8');

  const tagAttr = /<(?!a[\s>])[a-z][^>]*?\b(?:src|srcset|href|action|poster|data|formaction)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]*/gi;
  const cssExternal = /@import|url\(\s*["']?\s*(?:https?:)?\/\//gi;
  const forbiddenApi = /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB)\b|new\s+Image\b|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new\s+Function/gi;

  for (const [name, src] of [
    ['site/v/index.html', voiceHtml],
    ['site/v/voice-card-core.js', voiceCore],
    ['site/v/voice-card-ui.js', voiceUi],
    ['site/404.html', notFoundHtml],
  ]) {
    assert.deepEqual(src.match(tagAttr) || [], [], `${name}: 외부 태그 자원 0건`);
    assert.deepEqual(src.match(cssExternal) || [], [], `${name}: 외부 CSS 자원 0건`);
    assert.deepEqual(src.match(forbiddenApi) || [], [], `${name}: 네트워크·쿠키·스토리지·innerHTML 0건`);
    assert.doesNotMatch(src, /fonts\.googleapis\.com|gtag|analytics|pixel/i, `${name}: 트래커/웹폰트 0건`);
  }

  // L-02: noindex + strict CSP script-src 'self' (no 'unsafe-inline') + 인라인 스크립트/이벤트 0건
  assert.match(voiceHtml, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"/i, '사적 가족 엽서 noindex, nofollow 메타 필요');
  assert.match(
    voiceHtml,
    /<meta\s+http-equiv="Content-Security-Policy"\s+content="default-src 'none';\s*script-src 'self';/i,
    '엄격 CSP script-src self (unsafe-inline 금지)',
  );
  assert.match(voiceHtml, /<meta\s+name="referrer"\s+content="no-referrer"/i);
  assert.deepEqual(voiceHtml.match(/\son[a-z]+\s*=/gi) || [], [], '인라인 이벤트 핸들러 0건');
  const scriptTags = [...voiceHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.equal(scriptTags.length, 2, '외부 defer 스크립트 2개(voice-card-core.js, voice-card-ui.js)만 허용');
  for (const [, attrs, body] of scriptTags) {
    assert.ok(/\bdefer\b/.test(attrs), '모든 스크립트는 defer여야 함');
    assert.equal(body.trim(), '', '인라인 스크립트 본문 0건');
  }
  assert.match(notFoundHtml, /<meta\s+http-equiv="Content-Security-Policy"\s+content="default-src 'none';/i);
});

test('T2: site/v/(HTML·JS) 및 site/404.html(인라인 스크립트 포함) 금지어 38종·"구독"·감탄부호(!)·개발 크롬 0건 (M-01)', () => {
  const voiceHtml = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const voiceCore = fs.readFileSync(VOICE_CORE_PATH, 'utf8');
  const voiceUi = fs.readFileSync(VOICE_UI_PATH, 'utf8');
  const notFoundHtml = fs.readFileSync(NOT_FOUND_HTML_PATH, 'utf8');

  // M-01: <script> 문자열까지 포함하여 전수 금지어 스캔
  const surfaces = [
    ['site/v/index.html (visible+scripts)', stripStyleAndTagsKeepScripts(voiceHtml)],
    ['site/v/voice-card-core.js', voiceCore],
    ['site/v/voice-card-ui.js', voiceUi],
    ['site/404.html (visible+scripts)', stripStyleAndTagsKeepScripts(notFoundHtml)],
  ];

  const extraForbidden = ['구독', '테스트', '수고했어요', '응원해요', '어르신'];
  const devChromeRe = /\b(?:Wave\s*[0-9]+|WCAG|fontScale|DEV)\b|파일럿|프리뷰/i;

  for (const [label, text] of surfaces) {
    for (const word of [...BANNED_WORDS, ...extraForbidden]) {
      assert.equal(text.includes(word), false, `${label}: 금지어 '${word}' 검출`);
    }
    for (const { label: patLabel, re } of CORE_BANNED_PATTERNS) {
      assert.equal(re.test(text), false, `${label}: ${patLabel} 검출`);
    }
    assert.equal(devChromeRe.test(text), false, `${label}: 개발 크롬 노출 금지`);
    assert.doesNotMatch(text, /[가-힣][^'"`\n<>]*!/, `${label}: 한글 감탄부호(!) 0건`);
  }
});

test('T3: 킨포크·코튼 한지 팔레트 1:1 정합 및 라이트·다크(눌림 상태 포함) 전 텍스트 WCAG 2.1 AAA(>=7.0:1) 수학 검증 (M-04)', () => {
  const html = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, '내부 style 블록 존재');
  const css = styleMatch[1];

  for (const hex of ['#F5EFE6', '#EBE2D5', '#231D19', '#433931', '#762A18', '#682312', '#56614E']) {
    assert.ok(css.toUpperCase().includes(hex), `확정 킨포크 토큰 ${hex} 포함 필요`);
  }

  assert.match(css, /\.btn-listen\s*\{[^}]*border-radius\s*:\s*999px/, '메인 재생 버튼은 조각형 캡슐(999px)이어야 함');
  assert.doesNotMatch(css, /\.photo-frame\s*\{[^}]*border\s*:\s*[1-9]/, '사진 매트는 1px+ 테두리 없는 무테두리여야 함');

  const rootLightMatch = css.match(/:root\s*\{([^}]+)\}/);
  const rootDarkMatch = css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]+)\}/);
  assert.ok(rootLightMatch, '라이트 :root 토큰 블록 필요');
  assert.ok(rootDarkMatch, '다크 :root 토큰 블록 필요');

  const light = extractCssTokens(rootLightMatch[1]);
  const dark = extractCssTokens(rootDarkMatch[1]);

  assert.ok(contrastRatio(light.ink, light.hanji) >= 14.5, `ink/hanji >= 14.5:1`);
  assert.ok(contrastRatio(light.meta, light.hanji) >= 9.5, `meta/hanji >= 9.5:1`);
  assert.ok(contrastRatio(light['meta-soft'], light.pressed) >= 9.0, `meta-soft/pressed >= 9.0:1`);
  assert.ok(contrastRatio(light['on-cta'], light['wax-cta']) >= 9.2, `on-cta/wax-cta >= 9.2:1`);
  assert.ok(contrastRatio(light['on-cta'], light['wax-cta-pressed']) >= 7.0, `light on-cta/wax-cta-pressed >= 7.0:1`);
  assert.ok(contrastRatio(light['wax-ink'], light.hanji) >= 9.5, `wax-ink/hanji >= 9.5:1`);
  assert.ok(contrastRatio(light['wax-ink'], light.pressed) >= 8.5, `wax-ink/pressed >= 8.5:1`);

  // M-04: 다크 모드 wax-cta-pressed 눌림 상태 포함 전 쌍 WCAG AAA (>= 7.0:1)
  for (const [fg, bg] of [
    ['ink', 'hanji'],
    ['meta', 'hanji'],
    ['meta-soft', 'pressed'],
    ['on-cta', 'wax-cta'],
    ['on-cta', 'wax-cta-pressed'],
    ['wax-ink', 'hanji'],
    ['wax-ink', 'pressed'],
  ]) {
    assert.ok(dark[fg] && dark[bg], `다크 토큰 누락: --${fg} 또는 --${bg}`);
    const ratio = contrastRatio(dark[fg], dark[bg]);
    assert.ok(ratio >= 7.0, `dark --${fg}/--${bg} WCAG AAA >= 7.0:1 (실측 ${ratio.toFixed(2)})`);
  }
});

test('T4: 20pt+(>=1.25rem) 본문 · 56px+ 버튼 · >=12px 간격 · 200% 가로 넘침 0px · reduced-motion · ARIA · 이미지 CLS 방어', () => {
  const html = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const uiSrc = fs.readFileSync(VOICE_UI_PATH, 'utf8');
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];

  assert.match(css, /body\s*\{[^}]*font-size\s*:\s*1\.25rem/);
  assert.match(css, /word-break\s*:\s*keep-all/);
  assert.match(css, /overflow-wrap\s*:\s*anywhere/);
  assert.match(css, /overflow-x\s*:\s*hidden/);
  assert.match(css, /prefers-reduced-motion\s*:\s*reduce/);
  assert.match(css, /:focus-visible/);

  assert.match(css, /\.btn-listen\s*\{[^}]*min-height\s*:\s*(?:5[6-9]|[6-9][0-9])px/);
  assert.match(css, /\.btn-slow\s*\{[^}]*min-height\s*:\s*(?:5[6-9]|[6-9][0-9])px/);
  assert.match(css, /\.btn-share\s*\{[^}]*min-height\s*:\s*(?:5[6-9]|[6-9][0-9])px/);
  assert.match(css, /\.controls\s*\{[^}]*gap\s*:\s*(?:1[2-9]|[2-9][0-9])px/);

  assert.match(html, /<a\s+class="skip"\s+href="#main-content"/);
  assert.match(html, /<main\s+id="main-content"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /aria-pressed=/);
  assert.match(html, /aria-expanded=/);
  assert.match(html, /role="progressbar"/);
  assert.match(html, /<img\s+id="postcard-photo"[^>]*\bwidth="\d+"[^>]*\bheight="\d+"[^>]*\bdecoding="async"/);
  assert.match(uiSrc, /preservesPitch\s*=\s*true/);
});

test('T5: 12월호 시드 13개 토큰 전수 파싱(?id/#token//v/token) · 에셋 실존 · 미지 토큰 안전 폴백 검증', () => {
  const core = require(VOICE_CORE_PATH);
  assert.equal(Object.keys(core.VOICE_POSTCARDS).length, 13, '12월호 시드 13개 토큰이 모두 등록되어야 함');

  for (const token of EXPECTED_SEED_TOKENS) {
    const resolved = core.resolvePostcard({ search: `?id=${token}`, hash: '', pathname: '/v/' });
    assert.equal(resolved.isFallback, false, `${token}: 시드 매칭 성공`);
    assert.equal(resolved.token, token);
    assert.ok(resolved.card.senderName.length >= 2);
    assert.ok(resolved.card.dateLabel.length >= 4);
    assert.ok(resolved.card.transcript.length >= 15);
    assert.ok(resolved.card.durationSec >= 10);
    assert.ok(fs.existsSync(path.join(THIS_DIR, resolved.card.photo)), `${token}: 사진 실존 (${resolved.card.photo})`);
    assert.ok(fs.existsSync(path.join(THIS_DIR, resolved.card.audio)), `${token}: 오디오 실존 (${resolved.card.audio})`);

    assert.equal(core.extractTokenFromLocation({ search: '', hash: `#${token}`, pathname: '/v/' }), token);
    assert.equal(core.extractTokenFromLocation({ search: '', hash: '', pathname: `/v/${token}` }), token);
    assert.equal(core.extractTokenFromLocation({ search: '', hash: '', pathname: `/v/${token}/` }), token);
  }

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

test('T8 (H-01): ?audio= 프로토콜 상대(//evil.com) 및 Path Traversal(../) 전면 차단 VM 회귀 테스트', () => {
  const core = require(VOICE_CORE_PATH);
  assert.equal(typeof core.resolveSafeAudioSrc, 'function', 'resolveSafeAudioSrc 헬퍼가 존재해야 함');
  assert.equal(core.resolveSafeAudioSrc('//evil.com/pwn.m4a'), 'audio/demo-voice-greeting.m4a');
  assert.equal(core.resolveSafeAudioSrc('/../../etc/passwd'), 'audio/demo-voice-greeting.m4a');
  assert.equal(core.resolveSafeAudioSrc('audio/../../c/index.html'), 'audio/demo-voice-greeting.m4a');
  assert.equal(core.resolveSafeAudioSrc('https://evil.com/a.m4a'), 'audio/demo-voice-greeting.m4a');
  assert.equal(core.resolveSafeAudioSrc('audio/demo-voice-greeting.m4a'), 'audio/demo-voice-greeting.m4a');

  const attacks = [
    '?id=ginkgo2612a&audio=//evil.com/pwn.m4a',
    '?id=ginkgo2612a&audio=/../../etc/passwd',
    '?id=ginkgo2612a&audio=audio/../../c/index.html',
    '?id=ginkgo2612a&audio=https://evil.com/x.m4a',
  ];
  for (const q of attacks) {
    const { elements } = mountVoiceUiInVm({ search: q });
    assert.equal(
      elements['voice-audio'].getAttribute('src'),
      'audio/demo-voice-greeting.m4a',
      `공격 벡터 ${q} 가 audio src를 변조하지 않아야 함`,
    );
  }
});

test('T9 (H-02): 빠른 연속 클릭(재생→멈춤→재생) 이중 재생 0건 및 AudioContext/타이머 누수 0건 VM 경합 테스트', async () => {
  // 시나리오 A: 재생 #1 → 멈춤(AbortError 거부 예약) → 재생 #2 정상 재생 중 #1 reject 도착 → 이중 재생 0건
  const pendingRejects = [];
  let playAttempt = 0;
  const envA = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    playImpl() {
      playAttempt += 1;
      if (playAttempt === 1) {
        return new Promise((_res, rej) => {
          pendingRejects.push(rej);
        });
      }
      return Promise.resolve();
    },
  });

  envA.elements['listen-btn'].dispatch('click'); // 재생 #1
  envA.elements['listen-btn'].dispatch('click'); // 멈춤
  envA.elements['listen-btn'].dispatch('click'); // 재생 #2 (성공)

  const abortErr = new Error('The play() request was interrupted');
  abortErr.name = 'AbortError';
  pendingRejects[0](abortErr);
  await new Promise((r) => setImmediate(r));

  assert.equal(envA.createdContexts.length, 0, 'AbortError 및 이전 세션 거부로 폴백 AudioContext가 생성되면 안 됨(이중 재생 0건)');
  assert.equal(envA.elements['listen-btn'].getAttribute('aria-pressed'), 'true', '재생 #2 상태가 유지되어야 함');
  assert.equal(envA.elements['listen-label'].textContent, '듣기 멈추기', 'L-03: 재생 중 라벨이 실제 정지 동작과 정합해야 함');

  // 시나리오 B: 연속 실패(NotAllowedError) 클릭 후 정지 시 AudioContext 0 / interval 0 / timeout 0 누수 검증
  const rejectors = [];
  const envB = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    playImpl() {
      return new Promise((_res, rej) => {
        rejectors.push(rej);
      });
    },
  });

  envB.elements['listen-btn'].dispatch('click'); // 1차 시도
  envB.elements['listen-btn'].dispatch('click'); // 정지
  envB.elements['listen-btn'].dispatch('click'); // 2차 시도
  // 1차(구세션)와 2차(현세션) 모두 NotAllowedError로 실패
  const err1 = new Error('NotAllowedError');
  err1.name = 'NotAllowedError';
  const err2 = new Error('NotAllowedError');
  err2.name = 'NotAllowedError';
  rejectors[0](err1);
  rejectors[1](err2);
  await new Promise((r) => setImmediate(r));

  assert.equal(envB.createdContexts.length, 1, '구세션 실패는 무시하고 현재 세션 폴백 1개만 생성해야 함');
  envB.elements['listen-btn'].dispatch('click'); // 최종 정지
  assert.equal(envB.getLeakedAudioCtxCount(), 0, '정지 후 미닫힘 AudioContext 0건');
  assert.equal(envB.activeIntervals.size, 0, '정지 후 잔존 setInterval 0건');
  assert.equal(envB.activeTimeouts.size, 0, '정지 후 잔존 setTimeout 0건');
});

test('T10 (M-02): ?sender=/?role= 발신자 스푸핑 차단, ?code= 엽서 토큰 충돌 해소 및 16자 상한 VM 테스트', () => {
  const core = require(VOICE_CORE_PATH);

  // ?code=123456 은 엽서 토큰이 아니라 초대 코드 전용이어야 함
  assert.equal(core.extractTokenFromLocation({ search: '?code=123456', hash: '', pathname: '/v/' }), '');
  const codeOnly = mountVoiceUiInVm({ search: '?code=123456' });
  assert.equal(codeOnly.elements['fallback-notice'].hidden, true, '?code=123456 단독 접근 시 폴백 오류 배너가 노출되지 않아야 함');
  assert.equal(codeOnly.elements['connect-btn'].getAttribute('href'), '/c#123456');

  // 5,000자 초대 코드 16자 상한 절단
  const longCode = mountVoiceUiInVm({ search: `?code=${'A'.repeat(5000)}` });
  assert.equal(longCode.elements['connect-btn'].getAttribute('href'), `/c#${'A'.repeat(16)}`);

  // ?sender=/?role= 사칭 및 5,000자 DoS 전면 차단
  const spoofed = mountVoiceUiInVm({ search: '?id=ginkgo2612a&sender=국민은행보안팀&role=긴급공지' });
  assert.equal(spoofed.elements['sender-tag'].textContent, '막내 지은');
  assert.ok(!spoofed.elements['postcard-heading'].textContent.includes('국민은행보안팀'));
  assert.ok(!spoofed.document.title.includes('국민은행보안팀'));

  const flood = mountVoiceUiInVm({ search: `?sender=${'가'.repeat(5000)}&role=${'나'.repeat(5000)}` });
  assert.ok(flood.elements['sender-tag'].textContent.length <= 20);
});

test('T11 (M-03 & L-01): 12월호 시드 13토큰 앱↔웹 1:1 교차 정합 및 한국어 받침 조사(이/가) 검증', () => {
  const core = require(VOICE_CORE_PATH);
  const magSrc = fs.readFileSync(path.join(REPO_ROOT, 'app/src/shared/magazineLayoutCore.ts'), 'utf8');
  const demoSrc = fs.readFileSync(path.join(REPO_ROOT, 'app/src/data/stageADemoData.ts'), 'utf8');

  // M-03: ginkgo2612a(3쪽)은 앱 magazineLayoutCore baseEntries[0](막내 지은, 서촌 돌담길, photoSeochonFilm)과 1:1 일치
  assert.match(demoSrc, /senderName:\s*'지은'[\s\S]*?senderRoleLabel:\s*'막내'[\s\S]*?서촌 돌담길/);
  const first = core.VOICE_POSTCARDS.ginkgo2612a;
  assert.equal(first.senderRole, '막내');
  assert.equal(first.senderName, '지은');
  assert.equal(first.photo, 'img/photo-seochon-film.jpg');
  assert.ok(first.caption.includes('서촌 돌담길'));
  assert.ok(first.transcript.includes('서촌 돌담길'));
  assert.ok(fs.existsSync(path.join(THIS_DIR, first.photo)), 'site/v/img/photo-seochon-film.jpg 에셋 실존');

  // 앱 magazineLayoutCore.ts 에 정의된 13개 토큰 전수가 웹 카탈로그에 1:1 존재하는지 교차 검증
  const appTokens = [...magSrc.matchAll(/voiceToken:\s*(?:[A-Za-z0-9_?.]+\s*\?\?\s*)?'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(appTokens, EXPECTED_SEED_TOKENS, '앱 12월호 13토큰 목록이 웹 13토큰과 순서·키 100% 일치');
  for (const token of appTokens) {
    assert.ok(core.VOICE_POSTCARDS[token], `웹 카탈로그에 앱 토큰 ${token} 존재`);
  }

  // L-01: 한국어 받침 종성 기반 주격 조사 이/가 자연 결합 (13토큰 전수 비문 0건)
  assert.equal(core.withSubjectParticle('사위 현우'), '사위 현우가');
  assert.equal(core.withSubjectParticle('아들 민수'), '아들 민수가');
  assert.equal(core.withSubjectParticle('어머니 박영자'), '어머니 박영자가');
  assert.equal(core.withSubjectParticle('막내 지은'), '막내 지은이');
  assert.equal(core.withSubjectParticle('큰딸 수진'), '큰딸 수진이');
  assert.equal(core.withSubjectParticle('손자 서준'), '손자 서준이');

  for (const card of Object.values(core.VOICE_POSTCARDS)) {
    const payload = core.buildSharePayload('https://gahwamansa.com/v/', card);
    assert.doesNotMatch(payload.text, /(?:현우|민수|박영자)이\s/, `${card.token}: 받침 없는 이름 뒤 오조사 '이' 금지`);
  }
});

test('T12 (M-05 & L-03): 모바일 공유 실패 시 clipboard 3단 폴백 + shareReqId 경합 방어 + loadedmetadata 배속 재적용 및 error 폴백', async () => {
  // 1) 모바일 navigator.share 가 NotAllowedError 거부 시 navigator.clipboard.writeText() 우선 폴백
  let clipWritten = '';
  let execCalled = false;
  const envShare = mountVoiceUiInVm({
    search: '?id=tangerine12c',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile',
    navigatorExtra: {
      share: async () => {
        const e = new Error('Permission denied');
        e.name = 'NotAllowedError';
        throw e;
      },
      clipboard: {
        writeText: async (text) => {
          clipWritten = text;
        },
      },
    },
    execCommandImpl() {
      execCalled = true;
      return true;
    },
  });

  envShare.elements['share-postcard-btn'].dispatch('click');
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.ok(clipWritten.includes('https://gahwamansa.com/v/?id=tangerine12c'), 'clipboard.writeText() 로 2단 폴백해야 함');
  assert.equal(execCalled, false, 'clipboard 성공 시 execCommand 폴백 불필요');
  assert.match(envShare.elements['share-status'].textContent, /복사했어요/);

  // 2) 공유 버튼 연속 클릭 경합: 1차 요청이 2차 성공 이후 늦게 실패해도 최신 성공 문구 보존
  const clipResolvers = [];
  const envRace = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    navigatorExtra: {
      clipboard: {
        writeText() {
          return new Promise((resolve, reject) => {
            clipResolvers.push({ resolve, reject });
          });
        },
      },
    },
    execCommandImpl() {
      return false;
    },
  });

  envRace.elements['share-postcard-btn'].dispatch('click');
  envRace.elements['share-postcard-btn'].dispatch('click');
  await new Promise((r) => setImmediate(r));
  assert.equal(clipResolvers.length, 2);
  clipResolvers[1].resolve();
  await new Promise((r) => setImmediate(r));
  assert.match(envRace.elements['share-status'].textContent, /복사했어요/);
  clipResolvers[0].reject(new Error('stale failure'));
  await new Promise((r) => setImmediate(r));
  assert.match(envRace.elements['share-status'].textContent, /복사했어요/, '이전 요청 실패가 최신 성공 상태를 덮어쓰면 안 됨');

  // 3) L-03: loadedmetadata / playing 시 0.85x 배속 재적용 및 <audio> error 이벤트 폴백 연동
  const envAudio = mountVoiceUiInVm({ search: '?id=ginkgo2612a' });
  const audio = envAudio.elements['voice-audio'];
  audio.playbackRate = 1.0; // iOS Safari 로드 시 1.0 리셋 모사
  audio.duration = 6.79;
  audio.dispatch('loadedmetadata');
  assert.equal(audio.playbackRate, 0.85, 'loadedmetadata 시 0.85x 배속 재적용');
  assert.equal(audio.preservesPitch, true);
  assert.equal(envAudio.elements['time-readout'].textContent, '0:00 / 0:07', '실제 로드된 샘플 길이(0:07)로 표기 정합');

  audio.playbackRate = 1.0;
  audio.dispatch('playing');
  assert.equal(audio.playbackRate, 0.85, 'playing 시 0.85x 배속 재적용');

  envAudio.elements['listen-btn'].dispatch('click');
  audio.dispatch('error');
  assert.equal(envAudio.createdContexts.length, 1, '<audio> error 이벤트 발생 시 Web Audio 폴백으로 안전 전환');
});

test('T13 (Wave 9B): site/v/ 한지 봉투 열림 이징(0-CLS · No-JS 즉시 표시 · prefers-reduced-motion 안전 폴백)', () => {
  const html = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];

  // No-JS 기본 상태는 opacity: 1 / 숨김 없음, GPU 합성 속성(transform/opacity)만 애니메이션
  assert.match(css, /@keyframes\s+hanji-envelope-unfold\s*\{[\s\S]*?transform\s*:[\s\S]*?opacity\s*:/);
  assert.doesNotMatch(
    css.match(/@keyframes\s+hanji-envelope-unfold\s*\{[\s\S]*?\}\s*\}/)?.[0] || '',
    /\b(?:height|width|margin|padding|top|left)\s*:/,
    '한지 봉투 열림 키프레임은 레이아웃 속성을 변경하지 않아야 함(0-CLS)',
  );
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.envelope-unfold[\s\S]*?animation\s*:\s*none/);

  // JS + 일반 모션 환경 -> envelope-unfold 클래스 및 data-envelope-state="unfolded"
  const envMotion = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    extraIds: ['envelope-sheet', 'listen-breath-wrap', 'amber-breath-ring'],
    prefersReducedMotion: false,
  });
  assert.equal(envMotion.elements['envelope-sheet'].classList.contains('envelope-unfold'), true);
  assert.equal(envMotion.elements['envelope-sheet'].getAttribute('data-envelope-state'), 'unfolded');

  // prefers-reduced-motion: reduce -> 모션 클래스 미부착 + data-envelope-state="reduced"
  const envReduced = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    extraIds: ['envelope-sheet', 'listen-breath-wrap', 'amber-breath-ring'],
    prefersReducedMotion: true,
  });
  assert.equal(envReduced.elements['envelope-sheet'].classList.contains('envelope-unfold'), false);
  assert.equal(envReduced.elements['envelope-sheet'].getAttribute('data-envelope-state'), 'reduced');
});

test('T14 (Wave 9B): site/v/ 호박빛 음성 호흡 파동 링(>=2200ms · 0-flash · reduced-motion 정적 고대비 · 비텍스트 >=3.0:1)', () => {
  const html = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];

  assert.match(html, /id="listen-breath-wrap"/);
  assert.match(html, /id="amber-breath-ring"/);
  assert.match(css, /@keyframes\s+amber-breath-pulse/);
  const durMatch = css.match(/amber-breath-pulse\s+(\d+(?:\.\d+)?)(ms|s)/);
  assert.ok(durMatch, 'amber-breath-pulse 주기 선언 필요');
  const periodMs = durMatch[2] === 's' ? Number(durMatch[1]) * 1000 : Number(durMatch[1]);
  assert.ok(periodMs >= 2200, `호박빛 호흡 주기는 >= 2200ms (3Hz 미만) 이어야 함 (실측 ${periodMs}ms)`);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.amber-breath-ring[\s\S]*?animation\s*:\s*none/);

  // 라이트/다크 호박빛 링 비텍스트 명암비 >= 3.0:1 (SC 1.4.11)
  const light = extractCssTokens(css.match(/:root\s*\{([^}]+)\}/)[1]);
  const dark = extractCssTokens(css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]+)\}/)[1]);
  assert.ok(light['amber-ring'] && dark['amber-ring'], '--amber-ring 라이트/다크 토큰 선언 필요');
  assert.ok(contrastRatio(light['amber-ring'], light.pressed) >= 3.0, '라이트 호박빛 링 >= 3.0:1');
  assert.ok(contrastRatio(dark['amber-ring'], dark.pressed) >= 3.0, '다크 호박빛 링 >= 3.0:1');

  // 일반 모션 재생 -> breathing / 정지 -> idle
  const env = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    extraIds: ['envelope-sheet', 'listen-breath-wrap', 'amber-breath-ring'],
    prefersReducedMotion: false,
  });
  assert.equal(env.elements['listen-breath-wrap'].getAttribute('data-breath-state'), 'idle');
  env.elements['listen-btn'].dispatch('click');
  assert.equal(env.elements['listen-breath-wrap'].classList.contains('is-playing'), true);
  assert.equal(env.elements['listen-breath-wrap'].getAttribute('data-breath-state'), 'breathing');
  env.elements['listen-btn'].dispatch('click');
  assert.equal(env.elements['listen-breath-wrap'].classList.contains('is-playing'), false);
  assert.equal(env.elements['listen-breath-wrap'].getAttribute('data-breath-state'), 'idle');

  // prefers-reduced-motion 재생 -> static-active (정적 고대비 링 + 상태 텍스트)
  const envReduced = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    extraIds: ['envelope-sheet', 'listen-breath-wrap', 'amber-breath-ring'],
    prefersReducedMotion: true,
  });
  envReduced.elements['listen-btn'].dispatch('click');
  assert.equal(envReduced.elements['listen-breath-wrap'].classList.contains('is-playing'), true);
  assert.equal(envReduced.elements['listen-breath-wrap'].getAttribute('data-breath-state'), 'static-active');
  assert.match(envReduced.elements['audio-status'].textContent, /재생 중/);
});

test('T15 (Wave 9B): site/v/ 공유 완료 따뜻한 매화 낙관 체크 토스트(role=status · aria-live=polite · reduced-motion 안전)', async () => {
  const html = fs.readFileSync(VOICE_HTML_PATH, 'utf8');
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];

  assert.match(html, /id="share-status"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(css, /\.share-status\.is-seal-toast/);
  assert.match(css, /@keyframes\s+seal-toast-settle/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.share-status\.is-seal-toast[\s\S]*?animation\s*:\s*none/);

  const env = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    navigatorExtra: {
      clipboard: {
        writeText: async () => {},
      },
    },
    extraIds: ['envelope-sheet', 'listen-breath-wrap', 'amber-breath-ring'],
    prefersReducedMotion: false,
  });

  env.elements['share-postcard-btn'].dispatch('click');
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.equal(env.elements['share-status'].classList.contains('is-seal-toast'), true);
  assert.equal(env.elements['share-status'].getAttribute('data-seal-toast'), 'visible');
  assert.match(env.elements['share-status'].textContent, /복사했어요/);
});

test('T16 (Wave 9B-R2 M-03): 반복 공유 시 강제 리플로우(offsetWidth) 재트리거 + 취소(AbortError)·수동 폴백 시 축하 낙관 미부여', async () => {
  // 1) 반복 성공 클릭 시 강제 리플로우 수행
  const envRepeat = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    navigatorExtra: {
      clipboard: { writeText: async () => {} },
    },
    extraIds: ['envelope-sheet', 'listen-breath-wrap', 'amber-breath-ring'],
    prefersReducedMotion: false,
  });
  envRepeat.elements['share-postcard-btn'].dispatch('click');
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  const readsAfterFirst = envRepeat.elements['share-status']._reflowReads;
  assert.ok(readsAfterFirst >= 1, '첫 성공 공유에서 강제 리플로우(offsetWidth) 읽기 필요');

  envRepeat.elements['share-postcard-btn'].dispatch('click');
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.ok(
    envRepeat.elements['share-status']._reflowReads > readsAfterFirst,
    '재클릭 시에도 강제 리플로우로 seal-toast-settle 애니메이션이 재트리거되어야 함',
  );

  // 2) 모바일 공유 취소(AbortError) -> 축하 매화 낙관(.is-seal-toast) 미부여
  const envCancel = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile',
    navigatorExtra: {
      share: async () => {
        const e = new Error('cancelled');
        e.name = 'AbortError';
        throw e;
      },
    },
    extraIds: ['envelope-sheet', 'listen-breath-wrap', 'amber-breath-ring'],
    prefersReducedMotion: false,
  });
  envCancel.elements['share-postcard-btn'].dispatch('click');
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.match(envCancel.elements['share-status'].textContent, /공유 창을 닫았어요/);
  assert.equal(envCancel.elements['share-status'].classList.contains('is-seal-toast'), false, '공유 취소 시 축하 매화 낙관 금지');
  assert.equal(envCancel.elements['share-status'].getAttribute('data-seal-toast'), 'neutral');

  // 3) 클립보드·execCommand 모두 실패(수동 URL 폴백) -> 축하 매화 낙관 미부여
  const envManual = mountVoiceUiInVm({
    search: '?id=ginkgo2612a',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    navigatorExtra: {
      clipboard: { writeText: async () => { throw new Error('blocked'); } },
    },
    execCommandImpl: () => false,
    extraIds: ['envelope-sheet', 'listen-breath-wrap', 'amber-breath-ring'],
    prefersReducedMotion: false,
  });
  envManual.elements['share-postcard-btn'].dispatch('click');
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.match(envManual.elements['share-status'].textContent, /^주소:/);
  assert.equal(envManual.elements['share-status'].classList.contains('is-seal-toast'), false, '수동 폴백 시 축하 매화 낙관 금지');
  assert.equal(envManual.elements['share-status'].getAttribute('data-seal-toast'), 'neutral');
});
