import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { BANNED_WORDS, contrastRatio } from '../../scripts/day0-play-preflight.mjs';
import { CORE_BANNED_PATTERNS } from '../../scripts/check-play-dday-kit.mjs';

const require = createRequire(import.meta.url);
const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const preview = require(path.join(THIS_DIR, 'join-preview.js'));
const recruitUtm = require(path.join(THIS_DIR, 'recruit-utm.js'));

const JOIN_HTML_PATH = path.join(THIS_DIR, '../join/index.html');
const PREVIEW_JS_PATH = path.join(THIS_DIR, 'join-preview.js');

test('ALLOWED_UTM_SOURCES는 recruit-utm.js 화이트리스트와 100% 일치한다', () => {
  assert.deepEqual([...preview.ALLOWED_UTM_SOURCES], [...recruitUtm.ALLOWED_SOURCES]);
});

test('3단계 상태 머신 전이: 1단계 코스 펼침 → 2단계 1탭 답장 및 토스트 → 예정 기능 전환 → 3단계 약속 확인 → 초기화', () => {
  let s = preview.createInitialState();
  assert.equal(s.step, 1);
  assert.equal(s.courseExpanded, false);
  assert.equal(s.replyMode, 'v1');
  assert.equal(s.selectedReply, null);
  assert.equal(s.toastVisible, false);
  assert.equal(preview.countCheckedPromises(s), 1);

  // 1단계: 오늘의 추억 놀이 토글
  s = preview.transitionState(s, { type: 'TOGGLE_COURSE' });
  assert.equal(s.step, 1);
  assert.equal(s.courseExpanded, true);

  // 1단계 → 2단계: 편지 확인하고 답장하기
  s = preview.transitionState(s, { type: 'START_REPLY_FROM_LETTER' });
  assert.equal(s.step, 2);
  assert.equal(s.replyMode, 'v1');
  assert.equal(s.toastVisible, false);

  // 2단계: 부모님 1탭 답장 선택 → 자녀 폰 미리보기 토스트 즉시 활성화
  s = preview.transitionState(s, { type: 'CHOOSE_REPLY', choice: 'well' });
  assert.equal(s.step, 2);
  assert.equal(s.selectedReply, 'well');
  assert.equal(s.toastVisible, true);
  assert.match(preview.REPLY_OPTIONS[s.selectedReply].toastTitle, /어머니가 방금 답을 보내셨어요/);

  // 두 번째 답장 선택으로 전환
  s = preview.transitionState(s, { type: 'CHOOSE_REPLY', choice: 'call' });
  assert.equal(s.selectedReply, 'call');
  assert.equal(s.toastVisible, true);

  // 2단계: 출시 후 업데이트 예정 탭 전환(정직 구분)
  s = preview.transitionState(s, { type: 'SET_REPLY_MODE', mode: 'upcoming' });
  assert.equal(s.step, 2);
  assert.equal(s.replyMode, 'upcoming');

  // 3단계: 신뢰 약속 확인 체크 토글
  s = preview.transitionState(s, { type: 'SELECT_STEP', step: 3 });
  assert.equal(s.step, 3);
  s = preview.transitionState(s, { type: 'TOGGLE_PROMISE', key: 'familyVault' });
  s = preview.transitionState(s, { type: 'TOGGLE_PROMISE', key: 'privacyChoice' });
  assert.equal(preview.countCheckedPromises(s), 3);

  // 유효하지 않은 step·choice·key·action은 상태를 오염시키지 않음
  const beforeInvalid = s;
  assert.deepEqual(preview.transitionState(s, { type: 'SELECT_STEP', step: 99 }), beforeInvalid);
  assert.deepEqual(preview.transitionState(s, { type: 'CHOOSE_REPLY', choice: '__proto__' }), beforeInvalid);
  assert.deepEqual(preview.transitionState(s, { type: 'TOGGLE_PROMISE', key: 'unknown' }), beforeInvalid);
  assert.deepEqual(preview.transitionState(s, { type: 'UNKNOWN' }), beforeInvalid);

  // 1단계부터 다시 눌러 보기
  s = preview.transitionState(s, { type: 'RESET_PREVIEW' });
  assert.deepEqual(s, preview.createInitialState());
});

test('배우자·형제 공유 URL은 허용된 무쿠키 UTM만 보존하고 임의 쿼리·해시·XSS 주입을 전면 차단한다', () => {
  const cleanKakao = preview.buildShareUrl(
    'https://gahwamansa.com/join?utm_source=KAKAO&utm_medium=share&utm_campaign=gahwa_launch&utm_content=family-card&evil=%3Cscript%3Ealert(1)%3C/script%3E#secret-hash',
  );
  assert.equal(
    cleanKakao,
    'https://gahwamansa.com/join?utm_source=kakao&utm_medium=share&utm_campaign=gahwa_launch&utm_content=family-card',
  );

  // 로컬 서버 테스트 환경(/join/)에서도 허용 UTM 보존
  const localUrl = preview.buildShareUrl('http://127.0.0.1:41234/join/?utm_source=kakao&foo=bar');
  assert.equal(localUrl, 'http://127.0.0.1:41234/join/?utm_source=kakao');

  // 미허용 utm_source · XSS · 경로 조작 · 프로토콜 주입 차단
  const injected = preview.buildShareUrl(
    'https://gahwamansa.com/join?utm_source=unknown_evil&utm_medium="><script>&utm_campaign=../etc/passwd&utm_content=javascript:alert(1)',
  );
  assert.equal(injected, 'https://gahwamansa.com/join');
  assert.equal(
    preview.buildShareUrl('https://gahwamansa.com/join-evil?utm_source=kakao'),
    'https://gahwamansa.com/join?utm_source=kakao',
  );
  assert.equal(
    preview.buildShareUrl('https://gahwamansa.com/join/index.html?utm_source=family&extra=1'),
    'https://gahwamansa.com/join/index.html?utm_source=family',
  );
  // 허용 호스트 외 임의 origin 및 비-HTTPS 공개 호스트는 DEFAULT_SHARE_ORIGIN으로 안전 폴백
  assert.equal(
    preview.buildShareUrl('https://evil.example/join?utm_source=kakao'),
    'https://gahwamansa.com/join?utm_source=kakao',
  );
  assert.equal(
    preview.buildShareUrl('https://gahwamansa.com.evil.example/join/?utm_source=kakao'),
    'https://gahwamansa.com/join?utm_source=kakao',
  );
  assert.equal(
    preview.buildShareUrl('http://gahwamansa.com/join?utm_source=kakao'),
    'https://gahwamansa.com/join?utm_source=kakao',
  );
  assert.equal(
    preview.buildShareUrl('https://www.gahwamansa.com/join?utm_source=kakao'),
    'https://www.gahwamansa.com/join?utm_source=kakao',
  );
  assert.equal(
    preview.buildShareUrl('http://localhost:8080/join/?utm_source=kakao'),
    'http://localhost:8080/join/?utm_source=kakao',
  );

  // 모든 허용 utm_source가 공유 링크 생성 → recruit-utm 읽기 → 신청서 URL 부착까지 무쿠키로 100% 왕복 정합한다
  const formUrl = 'https://docs.google.com/forms/d/e/1FAIpQLSetCkSafzgp_HtjF06vMqw8mZCB59b3EVWRg_ra4R6qnKVLJQ/viewform';
  for (const src of recruitUtm.ALLOWED_SOURCES) {
    const shared = preview.buildShareUrl(`https://gahwamansa.com/join?utm_source=${src.toUpperCase()}&ignored=1`);
    const parsedShared = new URL(shared);
    assert.equal(recruitUtm.readUtmSource(parsedShared.search), src);
    assert.equal(recruitUtm.applyUtmToFormUrl(formUrl, recruitUtm.readUtmSource(parsedShared.search)), `${formUrl}?utm_source=${src}`);
  }

  // 비-http(s) URL 및 깨진 입력은 안전 기본 공개 URL로 폴백
  assert.equal(preview.buildShareUrl('javascript:alert(1)'), 'https://gahwamansa.com/join');
  assert.equal(preview.buildShareUrl('file:///tmp/join/index.html?utm_source=kakao'), 'https://gahwamansa.com/join?utm_source=kakao');
  assert.equal(preview.buildShareUrl('not a url'), 'https://gahwamansa.com/join');

  const payload = preview.buildSharePayload('https://gahwamansa.com/join?utm_source=kakao');
  assert.equal(payload.url, 'https://gahwamansa.com/join?utm_source=kakao');
  assert.ok(payload.clipboardText.includes(payload.url));
  assert.ok(payload.clipboardText.includes('큰 글씨 화면'));
});

test('shareOrCopyFamilyLink: Web Share 성공, AbortError 취소 무에러 처리, Clipboard 및 textarea 폴백 검증', async () => {
  const href = 'https://gahwamansa.com/join?utm_source=kakao';

  // 1) Web Share 성공
  let sharedArgs = null;
  const resShare = await preview.shareOrCopyFamilyLink({
    currentHref: href,
    nav: {
      share: async (data) => {
        sharedArgs = data;
      },
    },
  });
  assert.equal(resShare.ok, true);
  assert.equal(resShare.method, 'web-share');
  assert.equal(sharedArgs.url, href);

  // 2) Web Share 사용자 취소(AbortError) → 폴백 복사나 에러 없이 조용히 종료
  let clipboardCalled = false;
  const resAbort = await preview.shareOrCopyFamilyLink({
    currentHref: href,
    nav: {
      share: async () => {
        const err = new Error('User cancelled');
        err.name = 'AbortError';
        throw err;
      },
      clipboard: {
        writeText: async () => {
          clipboardCalled = true;
        },
      },
    },
  });
  assert.equal(resAbort.ok, true);
  assert.equal(resAbort.cancelled, true);
  assert.equal(resAbort.method, 'web-share-cancelled');
  assert.equal(clipboardCalled, false);

  // 3) navigator.clipboard.writeText 성공
  let copiedText = '';
  const resClip = await preview.shareOrCopyFamilyLink({
    currentHref: href,
    nav: {
      clipboard: {
        writeText: async (text) => {
          copiedText = text;
        },
      },
    },
  });
  assert.equal(resClip.ok, true);
  assert.equal(resClip.method, 'clipboard');
  assert.ok(copiedText.includes(href));

  // 4) Clipboard 실패 → 숨김 readonly textarea + execCommand('copy') 폴백 및 DOM 정리
  let appended = null;
  let removed = false;
  let execCmd = '';
  const mockDoc = {
    body: {
      appendChild(el) {
        appended = el;
        el.parentNode = this;
      },
      removeChild(el) {
        if (el === appended) removed = true;
      },
    },
    createElement(tag) {
      assert.equal(tag, 'textarea');
      return {
        value: '',
        attrs: {},
        style: {},
        parentNode: null,
        setAttribute(k, v) {
          this.attrs[k] = v;
        },
        focus() {},
        select() {},
        setSelectionRange() {},
      };
    },
    execCommand(cmd) {
      execCmd = cmd;
      return true;
    },
  };
  const resFallback = await preview.shareOrCopyFamilyLink({
    currentHref: href,
    nav: {
      clipboard: {
        writeText: async () => {
          throw new Error('Insecure context');
        },
      },
    },
    doc: mockDoc,
  });
  assert.equal(resFallback.ok, true);
  assert.equal(resFallback.method, 'textarea-copy');
  assert.equal(execCmd, 'copy');
  assert.equal(removed, true, '폴백 textarea는 즉시 DOM에서 제거되어야 함');
  assert.ok(appended.value.includes(href));
  assert.equal(appended.attrs.readonly, '');

  // 5) 데스크톱 브라우저(win 존재 + pointer: fine + 비모바일 UA)는 OS 공유 팝업 대신 즉시 클립보드 복사 우선
  let desktopShareCalled = false;
  let desktopCopied = '';
  const resDesktop = await preview.shareOrCopyFamilyLink({
    currentHref: href,
    win: {
      matchMedia: () => ({ matches: false }),
    },
    nav: {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/159.0.0.0 Safari/537.36',
      share: async () => {
        desktopShareCalled = true;
      },
      clipboard: {
        writeText: async (text) => {
          desktopCopied = text;
        },
      },
    },
  });
  assert.equal(resDesktop.ok, true);
  assert.equal(resDesktop.method, 'clipboard');
  assert.equal(desktopShareCalled, false);
  assert.ok(desktopCopied.includes(href));
});

test('무쿠키·무스토리지·무네트워크·무innerHTML·무인라인스크립트·무인라인onclick 보안 계약 검증', () => {
  const jsSrc = fs.readFileSync(PREVIEW_JS_PATH, 'utf8');
  const htmlSrc = fs.readFileSync(JOIN_HTML_PATH, 'utf8');

  const forbiddenApiRe =
    /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB)\b|new\s+Image\b|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new\s+Function/gi;
  assert.deepEqual(jsSrc.match(forbiddenApiRe) || [], [], 'join-preview.js 금지 API 0건');

  const inlineHandlers = htmlSrc.match(/\son[a-z]+\s*=/gi) || [];
  assert.deepEqual(inlineHandlers, [], '인라인 이벤트 핸들러(onclick 등) 0건');

  const scripts = [...htmlSrc.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 2, '외부 자체 defer 스크립트 2개만 허용');
  for (const [, attrs, body] of scripts) {
    assert.ok(/\bdefer\b/.test(attrs), '모든 스크립트는 defer여야 함');
    assert.equal(body.trim(), '', '인라인 스크립트 본문 0건');
  }
  assert.ok(
    htmlSrc.includes(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self';`),
    'CSP default-src none / script-src self 유지',
  );
});

test('의학적 효능·마케팅 가드레일 금지어 0건(HTML 본문·메타 + join-preview.js 전체)', () => {
  const jsSrc = fs.readFileSync(PREVIEW_JS_PATH, 'utf8');
  const htmlSrc = fs.readFileSync(JOIN_HTML_PATH, 'utf8');
  const visibleHtml = htmlSrc
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, '\n');
  const metaContent = [...htmlSrc.matchAll(/<meta\b[^>]*\bcontent="([^"]*)"/gi)].map((m) => m[1]).join('\n');
  const surfaces = [
    ['site/join/index.html', `${visibleHtml}\n${metaContent}`],
    ['site/js/join-preview.js', jsSrc],
  ];

  for (const [label, text] of surfaces) {
    for (const word of BANNED_WORDS) {
      assert.equal(text.includes(word), false, `${label}: 가드레일 금지어 '${word}' 검출`);
    }
    for (const { label: patLabel, re } of CORE_BANNED_PATTERNS) {
      assert.equal(re.test(text), false, `${label}: ${patLabel} 검출`);
    }
    assert.equal(/어르신/.test(text), false, `${label}: '어르신' 표기 대신 '부모님' 사용`);
  }
});

test('부모님 폰 프레임 내부 한지·먹색·버튼·배지·자녀 토스트 색상은 모두 WCAG AAA(>=7.0:1)를 충족한다', () => {
  const pairs = [
    ['부모님 기본 먹색/한지', '#1C1917', '#FAF6EE'],
    ['부모님 보조 먹색/한지', '#4E341D', '#FAF6EE'],
    ['부모님 보조 먹색/카드', '#4E341D', '#FFFFFF'],
    ['썸네일 오인지 방지 배지', '#4E341D', '#EFE5D6'],
    ['부모님 주버튼 텍스트/배경', '#FFFFFF', '#6E411B'],
    ['부모님 보조버튼 텍스트/배경', '#2B1A0D', '#F3EADB'],
    ['이번 테스트 배지', '#1C4B24', '#EDF4EC'],
    ['출시 후 예정 배지', '#5A3615', '#F5ECE0'],
    ['자녀 토스트 본문/배경', '#FAF6EE', '#1C1917'],
    ['자녀 토스트 메타 라벨/배경', '#F6D6A8', '#352E28'],
  ];
  for (const [name, fg, bg] of pairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 7.0, `${name} (${fg} on ${bg}) 대비 ${ratio.toFixed(2)}:1 < 7.0:1`);
  }
});

test('initJoinPreview 공유 버튼 연속 클릭 경합 시 마지막 요청 결과만 #share-status에 반영한다', async () => {
  const listeners = Object.create(null);
  const shareBtn = {
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
  };
  const shareStatus = { textContent: '' };
  const section = {
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
  };
  const doc = {
    getElementById(id) {
      if (id === 'parent-demo') return section;
      if (id === 'share-family-btn') return shareBtn;
      if (id === 'share-status') return shareStatus;
      return null;
    },
  };

  const resolvers = [];
  const win = {
    location: { href: 'https://gahwamansa.com/join?utm_source=kakao' },
    matchMedia: () => ({ matches: false }),
    navigator: {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      clipboard: {
        writeText() {
          return new Promise((resolve, reject) => {
            resolvers.push({ resolve, reject });
          });
        },
      },
    },
  };

  preview.initJoinPreview(doc, win);
  assert.equal(typeof listeners.click, 'function');

  // 1차 클릭(실패 예정) 후 즉시 2차 클릭(성공 예정)
  listeners.click();
  listeners.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(resolvers.length, 2);

  // 2차가 먼저 완료 → 성공 문구 반영
  resolvers[1].resolve();
  await new Promise((r) => setImmediate(r));
  assert.match(shareStatus.textContent, /복사했어요/);

  // 1차가 뒤늦게 실패해도 최신 성공 문구를 덮어쓰지 않아야 함
  resolvers[0].reject(new Error('stale failure'));
  await new Promise((r) => setImmediate(r));
  assert.match(shareStatus.textContent, /복사했어요/);
});
