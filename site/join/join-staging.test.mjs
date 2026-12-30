import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BANNED_WORDS, contrastRatio } from '../../scripts/day0-play-preflight.mjs';
import { CORE_BANNED_PATTERNS } from '../../scripts/check-play-dday-kit.mjs';
import { PLACEHOLDER_KEYS, render } from '../../scripts/render-site.mjs';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '../..');
const JOIN_HTML_PATH = path.join(THIS_DIR, 'index.html');
const JOIN_STAGING_PATH = path.join(THIS_DIR, 'join-staging.js');

function makeFakeElement(id, attrs = {}) {
  const attrMap = { ...attrs };
  const classes = new Set();
  const listeners = Object.create(null);
  return {
    id,
    hidden: Boolean(attrs.hidden),
    textContent: '',
    offsetWidth: 320,
    style: {},
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) {
          classes.add(c);
        } else {
          classes.delete(c);
        }
      },
      contains(c) { return classes.has(c); },
    },
    setAttribute(k, v) { attrMap[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrMap, k) ? attrMap[k] : null; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatch(type, ev = {}) {
      for (const fn of listeners[type] || []) fn({ preventDefault() {}, ...ev });
    },
    focus() { this._focused = true; },
    _focused: false,
  };
}

function mountJoinStagingInVm({ prefersReducedMotion = false } = {}) {
  const src = fs.readFileSync(JOIN_STAGING_PATH, 'utf8');
  const heroStage = makeFakeElement('join-hero-stage');
  const stepTabs = [
    makeFakeElement('tab-step-1', { 'data-step-tab': '1' }),
    makeFakeElement('tab-step-2', { 'data-step-tab': '2' }),
    makeFakeElement('tab-step-3', { 'data-step-tab': '3' }),
  ];
  const stepPanels = [
    makeFakeElement('panel-step-1', { 'data-step-panel': '1' }),
    makeFakeElement('panel-step-2', { 'data-step-panel': '2', hidden: true }),
    makeFakeElement('panel-step-3', { 'data-step-panel': '3', hidden: true }),
  ];
  const roleTabs = [
    makeFakeElement('role-tab-child', { 'data-role-guide-tab': 'child', 'aria-selected': 'true' }),
    makeFakeElement('role-tab-parent', { 'data-role-guide-tab': 'parent', 'aria-selected': 'false' }),
  ];
  const rolePanels = [
    makeFakeElement('role-panel-child', { 'data-role-guide-panel': 'child' }),
    makeFakeElement('role-panel-parent', { 'data-role-guide-panel': 'parent' }),
  ];
  const promiseItems = [
    makeFakeElement('promise-1', { 'data-promise-key': 'noAdsPaywall', 'aria-pressed': 'true' }),
    makeFakeElement('promise-2', { 'data-promise-key': 'familyVault', 'aria-pressed': 'false' }),
  ];
  const shareBtn = makeFakeElement('share-family-btn');
  const shareStatus = makeFakeElement('share-status');
  const sealToast = makeFakeElement('join-seal-toast');
  const sealToastText = makeFakeElement('join-seal-toast-text');
  const byId = {
    'join-hero-stage': heroStage,
    'share-family-btn': shareBtn,
    'share-status': shareStatus,
    'join-seal-toast': sealToast,
    'join-seal-toast-text': sealToastText,
  };

  let timerId = 1;
  const timers = new Map();
  const doc = {
    readyState: 'complete',
    getElementById(id) { return byId[id] || null; },
    querySelector(sel) {
      if (sel === '.hero-stage') return heroStage;
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '[data-step-tab]') return stepTabs;
      if (sel === '[data-step-panel]') return stepPanels;
      if (sel === '[data-role-guide-tab]') return roleTabs;
      if (sel === '[data-role-guide-panel]') return rolePanels;
      if (sel === '[data-promise-key]') return promiseItems;
      if (sel === '[data-go-step], [data-action="start-reply"], [data-reply-mode]') return [];
      return [];
    },
    addEventListener() {},
  };

  const win = {
    document: doc,
    matchMedia(query) {
      return { matches: query.includes('prefers-reduced-motion: reduce') ? prefersReducedMotion : false };
    },
    setTimeout(fn, ms) {
      const id = timerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    requestAnimationFrame(fn) { fn(); return 1; },
  };
  win.window = win;

  const ctx = vm.createContext({ ...win, console });
  vm.runInContext(src, ctx);
  return { heroStage, stepTabs, stepPanels, roleTabs, rolePanels, promiseItems, shareBtn, shareStatus, sealToast, sealToastText, timers };
}

test('J1 (Wave 9B): site/join/join-staging.js 외부 defer 스크립트 실존 · 엄격 CSP · 금지 API 0건 · 금지어 0건', () => {
  assert.ok(fs.existsSync(JOIN_STAGING_PATH), 'site/join/join-staging.js 파일이 존재해야 함');
  const html = fs.readFileSync(JOIN_HTML_PATH, 'utf8');
  const js = fs.readFileSync(JOIN_STAGING_PATH, 'utf8');

  assert.match(html, /<script\s+src="join-staging\.js"\s+defer><\/script>/);
  assert.deepEqual(html.match(/\son[a-z]+\s*=/gi) || [], [], '인라인 이벤트 핸들러 0건');
  assert.match(html, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self';/);

  const forbiddenApi = /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB)\b|new\s+Image\b|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new\s+Function/gi;
  assert.deepEqual(js.match(forbiddenApi) || [], [], 'join-staging.js 금지 API 0건');

  for (const w of [...BANNED_WORDS, '구독', '매월', '양장본', '프리뷰', '어르신']) {
    assert.equal(js.includes(w), false, `join-staging.js 금지어 '${w}' 검출`);
  }
  for (const { label, re } of CORE_BANNED_PATTERNS) {
    assert.equal(re.test(js), false, `join-staging.js ${label} 검출`);
  }
  assert.doesNotMatch(js, /[가-힣][^'"`\n<>]*!/, 'join-staging.js 감탄부호 0건');
});

test('J2 (Wave 9B): 한지 초대장 봉투 열림 이징(0-CLS) · 자녀/부모님 초대 안내 탭(>=12px, >=48px, 20pt+) · reduced-motion 폴백', () => {
  const html = fs.readFileSync(JOIN_HTML_PATH, 'utf8');
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];

  assert.match(css, /@keyframes\s+join-hanji-unfold/);
  assert.match(css, /@keyframes\s+join-panel-reveal/);
  assert.match(css, /@keyframes\s+join-seal-spring/);
  assert.match(css, /\.role-guide-tabs\{[^}]*gap\s*:\s*(?:1[2-9]|[2-9]\d)px/);
  assert.match(css, /\.role-guide-tab\{[^}]*min-height\s*:\s*(?:4[89]|[5-9]\d)px/);
  assert.match(css, /\.role-guide-tab\{[^}]*font-size\s*:\s*1\.(?:25|3\d*)rem/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?animation\s*:\s*none/);

  // 일반 모션: 한지 봉투 열림 + 자녀/부모님 탭 전환 이징
  const normal = mountJoinStagingInVm({ prefersReducedMotion: false });
  assert.equal(normal.heroStage.getAttribute('data-envelope-state'), 'unfolded');
  assert.equal(normal.heroStage.classList.contains('hanji-envelope-enter'), true);
  assert.equal(normal.rolePanels[0].hidden, false);
  assert.equal(normal.rolePanels[1].hidden, true);

  normal.roleTabs[1].dispatch('click');
  assert.equal(normal.roleTabs[1].getAttribute('aria-selected'), 'true');
  assert.equal(normal.rolePanels[1].hidden, false);
  assert.equal(normal.rolePanels[0].hidden, true);
  assert.equal(normal.rolePanels[1].classList.contains('panel-hanji-reveal'), true);

  // 키보드 ArrowLeft 로 자녀 탭 복귀
  normal.roleTabs[1].dispatch('keydown', { key: 'ArrowLeft' });
  assert.equal(normal.roleTabs[0].getAttribute('aria-selected'), 'true');
  assert.equal(normal.rolePanels[0].hidden, false);
  assert.equal(normal.roleTabs[0]._focused, true);

  // prefers-reduced-motion: reduce -> 모션 클래스 미부착 + 즉시 전환
  const reduced = mountJoinStagingInVm({ prefersReducedMotion: true });
  assert.equal(reduced.heroStage.getAttribute('data-envelope-state'), 'reduced');
  assert.equal(reduced.heroStage.classList.contains('hanji-envelope-enter'), false);
  reduced.roleTabs[1].dispatch('click');
  assert.equal(reduced.rolePanels[1].hidden, false);
  assert.equal(reduced.rolePanels[1].classList.contains('panel-hanji-reveal'), false);
});

test('J3 (Wave 9B): 링크 복사/약속 확인 시 따뜻한 매화 낙관 인장 체크 + 스프링 토스트 여운 & WCAG AAA 대비', () => {
  const html = fs.readFileSync(JOIN_HTML_PATH, 'utf8');
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];

  assert.match(html, /id="join-seal-toast"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(css, /\.join-seal-toast\.is-visible/);
  // 매화 낙관 대비 검증 (#FAF6F0 on #762A18 >= 9.2:1, #682312 on #FAF6F0 >= 10.0:1)
  assert.ok(contrastRatio('#FAF6F0', '#762A18') >= 9.2);
  assert.ok(contrastRatio('#682312', '#FAF6F0') >= 10.0);

  const env = mountJoinStagingInVm({ prefersReducedMotion: false });
  env.shareBtn.dispatch('click');
  assert.equal(env.sealToast.classList.contains('is-visible'), true);
  assert.equal(env.sealToast.getAttribute('data-seal-feedback'), 'active');
  assert.ok(env.sealToastText.textContent.length >= 6);

  env.promiseItems[1].dispatch('click');
  assert.equal(env.promiseItems[1].classList.contains('seal-check-pop'), true);
});

test('J4 (Wave 9B): render-site.mjs 정적 빌드 및 /tmp 심링크 CLI 실행 시 join/join-staging.js 포함(테스트 파일 제외)', () => {
  const allValues = {
    ...Object.fromEntries(PLACEHOLDER_KEYS.map(([, k]) => [k, 'X'])),
    joinFormUrl: 'https://forms.example.com/abc',
    domain: 'gahwamansa.com',
  };
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wave9-join-render-'));
  const outDir = path.join(tmpRoot, 'out');
  const valPath = path.join(tmpRoot, 'values.json');
  const linkScript = path.join(tmpRoot, 'render-site-link.mjs');
  try {
    const res = render({ values: allValues, outDir });
    assert.equal(res.ok, true);
    assert.ok(fs.existsSync(path.join(outDir, 'join/index.html')));
    assert.ok(fs.existsSync(path.join(outDir, 'join/join-staging.js')), 'join/join-staging.js 가 복사되어야 함');
    assert.ok(!fs.existsSync(path.join(outDir, 'join/page.test.js')), 'join/page.test.js 는 제외되어야 함');
    assert.ok(!fs.existsSync(path.join(outDir, 'join/join-staging.test.mjs')), 'join/join-staging.test.mjs 는 제외되어야 함');

    // /tmp 심링크 실행 정합
    const symOut = path.join(tmpRoot, 'sym-out');
    fs.writeFileSync(valPath, JSON.stringify(allValues), 'utf8');
    fs.symlinkSync(path.join(REPO_ROOT, 'scripts/render-site.mjs'), linkScript);
    execFileSync(process.execPath, [linkScript, '--values', valPath, '--out', symOut], { encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(symOut, 'join/join-staging.js')));
    assert.ok(fs.existsSync(path.join(symOut, 'v/voice-card-ui.js')));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
