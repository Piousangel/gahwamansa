// 가화만사성 /join 전용 부모님 화면 3단계 체험 · 배우자·형제 공유 스크립트
// - CSP script-src 'self', 인라인 스크립트·인라인 이벤트 핸들러 0건
// - 외부 네트워크 요청 · 쿠키 · 브라우저 저장소 · DOM HTML 주입 · PII 수집 0건
// - 허용 화이트리스트 UTM 파라미터만 보존하여 /join 공유 링크를 생성한다.
(function initJoinPreviewModule(root) {
  'use strict';

  var ALLOWED_UTM_SOURCES = Object.freeze([
    'naver_cafe',
    'threads',
    'instagram',
    'youtube',
    'tiktok',
    'kakao',
    'x',
    'blog',
    'direct',
    'community',
    'exchange',
    'family',
    'friends',
    'brunch',
    'tistory',
    'band',
    'facebook',
    'reddit',
  ]);

  var ALLOWED_SOURCE_SET = Object.create(null);
  for (var i = 0; i < ALLOWED_UTM_SOURCES.length; i += 1) {
    ALLOWED_SOURCE_SET[ALLOWED_UTM_SOURCES[i]] = true;
  }

  var SOURCE_RE = /^[a-z0-9_]{1,24}$/;
  var SAFE_UTM_VALUE_RE = /^[a-z0-9_-]{1,48}$/;
  var DEFAULT_SHARE_ORIGIN = 'https://gahwamansa.com';
  var DEFAULT_SHARE_PATH = '/join';
  var ALLOWED_SHARE_HOSTS = Object.freeze([
    'gahwamansa.com',
    'www.gahwamansa.com',
    'localhost',
    '127.0.0.1',
  ]);

  var REPLY_OPTIONS = Object.freeze({
    well: Object.freeze({
      label: '잘 지내요 · 고마워요',
      toastTitle: '어머니가 방금 답을 보내셨어요',
      toastBody: '"잘 지내요 · 고마워요" — 오늘 고르신 옛날 사진 답과 함께 통화할 때 자연스럽게 이야기를 꺼낼 수 있어요.',
    }),
    call: Object.freeze({
      label: '오늘 통화할 때 이야기해요',
      toastTitle: '어머니가 방금 답을 보내셨어요',
      toastBody: '"오늘 통화할 때 이야기해요" — 주간 우리 집 앨범 카드로 형제·자매와도 함께 나눌 수 있어요.',
    }),
  });

  var PROMISE_KEYS = Object.freeze(['noAdsPaywall', 'familyVault', 'privacyChoice']);

  var SHARE_TITLE = '가화만사성 부모님 화면 미리 보기';
  var SHARE_TEXT =
    '부모님 폰에 깔아드리기 전에 큰 글씨 화면이랑 광고·결제 유도 없는 약속을 직접 눌러 보고 같이 정하자.';

  function sanitizeUtmSource(raw) {
    if (typeof raw !== 'string') {
      return null;
    }
    var normalized = raw.trim().toLowerCase();
    if (!SOURCE_RE.test(normalized)) {
      return null;
    }
    return ALLOWED_SOURCE_SET[normalized] ? normalized : null;
  }

  function sanitizeUtmValue(raw) {
    if (typeof raw !== 'string') {
      return null;
    }
    var normalized = raw.trim().toLowerCase();
    if (!SAFE_UTM_VALUE_RE.test(normalized)) {
      return null;
    }
    return normalized;
  }

  function extractAllowedUtmParams(searchStr) {
    var out = Object.create(null);
    if (typeof searchStr !== 'string' || !searchStr) {
      return out;
    }
    var params;
    try {
      params = new URLSearchParams(searchStr);
    } catch (_e) {
      return out;
    }

    var safeSource = sanitizeUtmSource(params.get('utm_source'));
    if (safeSource) {
      out.utm_source = safeSource;
    }

    var extraKeys = ['utm_medium', 'utm_campaign', 'utm_content'];
    for (var k = 0; k < extraKeys.length; k += 1) {
      var key = extraKeys[k];
      var safeVal = sanitizeUtmValue(params.get(key));
      if (safeVal) {
        out[key] = safeVal;
      }
    }
    return out;
  }

  function isAllowedShareOrigin(parsed) {
    if (!parsed || typeof parsed.hostname !== 'string') {
      return false;
    }
    var host = parsed.hostname.toLowerCase();
    var allowed = false;
    for (var idx = 0; idx < ALLOWED_SHARE_HOSTS.length; idx += 1) {
      if (ALLOWED_SHARE_HOSTS[idx] === host) {
        allowed = true;
        break;
      }
    }
    if (!allowed) {
      return false;
    }
    if (host === 'localhost' || host === '127.0.0.1') {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    return parsed.protocol === 'https:';
  }

  function buildShareUrl(currentHref) {
    var baseOrigin = DEFAULT_SHARE_ORIGIN;
    var basePath = DEFAULT_SHARE_PATH;
    var searchStr = '';

    if (typeof currentHref === 'string' && currentHref.trim()) {
      try {
        var parsed = new URL(currentHref.trim());
        searchStr = parsed.search || '';
        if (isAllowedShareOrigin(parsed)) {
          baseOrigin = parsed.origin;
          if (parsed.pathname === '/join' || parsed.pathname === '/join/' || parsed.pathname === '/join/index.html') {
            basePath = parsed.pathname;
          } else {
            basePath = DEFAULT_SHARE_PATH;
          }
        }
      } catch (_e) {
        // 비유효 URL은 기본 공개 /join 주소로 안전 대체
      }
    }

    var safeUrl = new URL(baseOrigin + basePath);
    var utmParams = extractAllowedUtmParams(searchStr);
    var keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
    for (var idx = 0; idx < keys.length; idx += 1) {
      var key = keys[idx];
      if (utmParams[key]) {
        safeUrl.searchParams.set(key, utmParams[key]);
      }
    }
    return safeUrl.toString();
  }

  function buildSharePayload(currentHref) {
    var url = buildShareUrl(currentHref);
    return {
      title: SHARE_TITLE,
      text: SHARE_TEXT,
      url: url,
      clipboardText: SHARE_TEXT + '\n' + url,
    };
  }

  function createInitialState() {
    return {
      step: 1,
      courseExpanded: false,
      replyMode: 'v1',
      selectedReply: null,
      toastVisible: false,
      checkedPromises: {
        noAdsPaywall: true,
        familyVault: false,
        privacyChoice: false,
      },
    };
  }

  function cloneState(state) {
    return {
      step: state.step,
      courseExpanded: state.courseExpanded,
      replyMode: state.replyMode,
      selectedReply: state.selectedReply,
      toastVisible: state.toastVisible,
      checkedPromises: {
        noAdsPaywall: Boolean(state.checkedPromises && state.checkedPromises.noAdsPaywall),
        familyVault: Boolean(state.checkedPromises && state.checkedPromises.familyVault),
        privacyChoice: Boolean(state.checkedPromises && state.checkedPromises.privacyChoice),
      },
    };
  }

  function transitionState(prevState, action) {
    var next = cloneState(prevState || createInitialState());
    if (!action || typeof action.type !== 'string') {
      return next;
    }

    if (action.type === 'SELECT_STEP') {
      var targetStep = Number(action.step);
      if (targetStep === 1 || targetStep === 2 || targetStep === 3) {
        next.step = targetStep;
      }
      return next;
    }

    if (action.type === 'TOGGLE_COURSE') {
      next.step = 1;
      next.courseExpanded = !next.courseExpanded;
      return next;
    }

    if (action.type === 'START_REPLY_FROM_LETTER') {
      next.step = 2;
      next.replyMode = 'v1';
      return next;
    }

    if (action.type === 'SET_REPLY_MODE') {
      if (action.mode === 'v1' || action.mode === 'upcoming') {
        next.step = 2;
        next.replyMode = action.mode;
      }
      return next;
    }

    if (action.type === 'CHOOSE_REPLY') {
      if (Object.prototype.hasOwnProperty.call(REPLY_OPTIONS, action.choice)) {
        next.step = 2;
        next.replyMode = 'v1';
        next.selectedReply = action.choice;
        next.toastVisible = true;
      }
      return next;
    }

    if (action.type === 'TOGGLE_PROMISE') {
      if (PROMISE_KEYS.indexOf(action.key) !== -1) {
        next.step = 3;
        next.checkedPromises[action.key] = !next.checkedPromises[action.key];
      }
      return next;
    }

    if (action.type === 'RESET_PREVIEW') {
      return createInitialState();
    }

    return next;
  }

  function countCheckedPromises(state) {
    var count = 0;
    for (var idx = 0; idx < PROMISE_KEYS.length; idx += 1) {
      if (state && state.checkedPromises && state.checkedPromises[PROMISE_KEYS[idx]]) {
        count += 1;
      }
    }
    return count;
  }

  function fallbackCopyWithTextarea(doc, text) {
    if (!doc || !doc.body || typeof doc.createElement !== 'function' || typeof doc.execCommand !== 'function') {
      return false;
    }
    var area = doc.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.setAttribute('aria-hidden', 'true');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    area.style.top = '0';
    area.style.opacity = '0';
    doc.body.appendChild(area);
    var copied = false;
    try {
      area.focus();
      area.select();
      if (typeof area.setSelectionRange === 'function') {
        area.setSelectionRange(0, text.length);
      }
      copied = Boolean(doc.execCommand('copy'));
    } catch (_e) {
      copied = false;
    } finally {
      if (area.parentNode) {
        area.parentNode.removeChild(area);
      }
    }
    return copied;
  }

  function isMobileShareEnvironment(nav, win) {
    if (!nav || typeof nav.share !== 'function') {
      return false;
    }
    if (!win) {
      return true;
    }
    if (nav.userAgentData && nav.userAgentData.mobile === true) {
      return true;
    }
    if (typeof nav.userAgent === 'string' && /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent)) {
      return true;
    }
    if (typeof win.matchMedia === 'function') {
      try {
        return Boolean(win.matchMedia('(pointer: coarse)').matches);
      } catch (_e) {
        return false;
      }
    }
    return false;
  }

  function shareOrCopyFamilyLink(options) {
    var opts = options || {};
    var nav = opts.nav || null;
    var doc = opts.doc || null;
    var win = opts.win || null;
    var payload = buildSharePayload(opts.currentHref || '');

    function tryCopy() {
      if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
        return Promise.resolve()
          .then(function () {
            return nav.clipboard.writeText(payload.clipboardText);
          })
          .then(function () {
            return {
              ok: true,
              cancelled: false,
              method: 'clipboard',
              url: payload.url,
              clipboardText: payload.clipboardText,
              message: '배우자·형제에게 보낼 체험 링크와 안내 문구를 복사했어요. 카톡이나 문자에 붙여 넣어 보세요.',
            };
          })
          .catch(function () {
            var copied = fallbackCopyWithTextarea(doc, payload.clipboardText);
            if (copied) {
              return {
                ok: true,
                cancelled: false,
                method: 'textarea-copy',
                url: payload.url,
                clipboardText: payload.clipboardText,
                message: '배우자·형제에게 보낼 체험 링크와 안내 문구를 복사했어요. 카톡이나 문자에 붙여 넣어 보세요.',
              };
            }
            return {
              ok: false,
              cancelled: false,
              method: 'manual',
              url: payload.url,
              clipboardText: payload.clipboardText,
              message: '아래 주소를 길게 눌러 복사해 가족에게 보내 보세요: ' + payload.url,
            };
          });
      }

      var copiedSync = fallbackCopyWithTextarea(doc, payload.clipboardText);
      if (copiedSync) {
        return Promise.resolve({
          ok: true,
          cancelled: false,
          method: 'textarea-copy',
          url: payload.url,
          clipboardText: payload.clipboardText,
          message: '배우자·형제에게 보낼 체험 링크와 안내 문구를 복사했어요. 카톡이나 문자에 붙여 넣어 보세요.',
        });
      }

      return Promise.resolve({
        ok: false,
        cancelled: false,
        method: 'manual',
        url: payload.url,
        clipboardText: payload.clipboardText,
        message: '아래 주소를 길게 눌러 복사해 가족에게 보내 보세요: ' + payload.url,
      });
    }

    if (isMobileShareEnvironment(nav, win)) {
      return Promise.resolve()
        .then(function () {
          return nav.share({
            title: payload.title,
            text: payload.text,
            url: payload.url,
          });
        })
        .then(function () {
          return {
            ok: true,
            cancelled: false,
            method: 'web-share',
            url: payload.url,
            clipboardText: payload.clipboardText,
            message: '배우자·형제에게 체험 링크를 공유했어요.',
          };
        })
        .catch(function (err) {
          if (err && err.name === 'AbortError') {
            return {
              ok: true,
              cancelled: true,
              method: 'web-share-cancelled',
              url: payload.url,
              clipboardText: payload.clipboardText,
              message: '공유 창을 닫았어요. 필요할 때 언제든 다시 보낼 수 있어요.',
            };
          }
          return tryCopy();
        });
    }

    return tryCopy();
  }

  function initJoinPreview(doc, win) {
    if (!doc || typeof doc.getElementById !== 'function') {
      return null;
    }
    var section = doc.getElementById('parent-demo');
    if (!section) {
      return null;
    }

    var state = createInitialState();
    var stepTabs = section.querySelectorAll('[data-step-tab]');
    var stepPanels = section.querySelectorAll('[data-step-panel]');
    var courseToggleBtn = section.querySelector('[data-action="toggle-course"]');
    var courseBox = doc.getElementById('demo-course-box');
    var startReplyBtn = section.querySelector('[data-action="start-reply"]');
    var stepJumpBtns = section.querySelectorAll('[data-go-step]');
    var modeBtns = section.querySelectorAll('[data-reply-mode]');
    var v1Pane = doc.getElementById('reply-pane-v1');
    var upcomingPane = doc.getElementById('reply-pane-upcoming');
    var replyBtns = section.querySelectorAll('[data-reply-choice]');
    var toastIdle = doc.getElementById('child-toast-idle');
    var toastCard = doc.getElementById('child-toast-card');
    var toastTitle = doc.getElementById('child-toast-title');
    var toastBody = doc.getElementById('child-toast-body');
    var toastNextBtn = doc.getElementById('child-toast-next');
    var promiseBtns = section.querySelectorAll('[data-promise-key]');
    var promiseSummary = doc.getElementById('promise-summary');
    var resetBtn = section.querySelector('[data-action="reset-preview"]');
    var shareBtn = doc.getElementById('share-family-btn');
    var shareStatus = doc.getElementById('share-status');

    function render() {
      for (var t = 0; t < stepTabs.length; t += 1) {
        var tab = stepTabs[t];
        var tabStep = Number(tab.getAttribute('data-step-tab'));
        var isCurrent = tabStep === state.step;
        tab.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
        tab.setAttribute('tabindex', isCurrent ? '0' : '-1');
        tab.classList.toggle('is-active', isCurrent);
      }

      for (var p = 0; p < stepPanels.length; p += 1) {
        var panel = stepPanels[p];
        var panelStep = Number(panel.getAttribute('data-step-panel'));
        panel.hidden = panelStep !== state.step;
      }

      if (courseToggleBtn && courseBox) {
        courseToggleBtn.setAttribute('aria-expanded', state.courseExpanded ? 'true' : 'false');
        courseBox.hidden = !state.courseExpanded;
      }

      for (var m = 0; m < modeBtns.length; m += 1) {
        var modeBtn = modeBtns[m];
        var modeVal = modeBtn.getAttribute('data-reply-mode');
        var modeActive = modeVal === state.replyMode;
        modeBtn.setAttribute('aria-pressed', modeActive ? 'true' : 'false');
        modeBtn.classList.toggle('is-active', modeActive);
      }

      if (v1Pane && upcomingPane) {
        v1Pane.hidden = state.replyMode !== 'v1';
        upcomingPane.hidden = state.replyMode !== 'upcoming';
      }

      for (var r = 0; r < replyBtns.length; r += 1) {
        var replyBtn = replyBtns[r];
        var choice = replyBtn.getAttribute('data-reply-choice');
        var isSelected = state.selectedReply === choice;
        replyBtn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        replyBtn.classList.toggle('is-selected', isSelected);
      }

      if (toastIdle && toastCard && toastTitle && toastBody) {
        if (state.toastVisible && state.selectedReply && REPLY_OPTIONS[state.selectedReply]) {
          var chosen = REPLY_OPTIONS[state.selectedReply];
          toastIdle.hidden = true;
          toastCard.hidden = false;
          toastTitle.textContent = chosen.toastTitle;
          toastBody.textContent = chosen.toastBody;
          if (toastNextBtn) {
            toastNextBtn.hidden = false;
          }
        } else {
          toastIdle.hidden = false;
          toastCard.hidden = true;
          toastTitle.textContent = '';
          toastBody.textContent = '';
          if (toastNextBtn) {
            toastNextBtn.hidden = true;
          }
        }
      }

      for (var c = 0; c < promiseBtns.length; c += 1) {
        var promiseBtn = promiseBtns[c];
        var key = promiseBtn.getAttribute('data-promise-key');
        var checked = Boolean(state.checkedPromises[key]);
        promiseBtn.setAttribute('aria-pressed', checked ? 'true' : 'false');
        promiseBtn.classList.toggle('is-checked', checked);
      }

      if (promiseSummary) {
        var checkedCount = countCheckedPromises(state);
        if (checkedCount === PROMISE_KEYS.length) {
          promiseSummary.textContent =
            '신뢰 약속 3가지를 모두 확인하셨어요. 아래 버튼으로 배우자·형제와 상의하거나 2주 테스트를 바로 신청해 보세요.';
        } else {
          promiseSummary.textContent =
            '신뢰 약속 ' + checkedCount + ' / ' + PROMISE_KEYS.length + ' 확인됨 · 각 항목을 눌러 자세히 확인해 보세요.';
        }
      }
    }

    function dispatch(action) {
      state = transitionState(state, action);
      render();
    }

    function focusTabByStep(stepNumber) {
      for (var idx = 0; idx < stepTabs.length; idx += 1) {
        if (Number(stepTabs[idx].getAttribute('data-step-tab')) === stepNumber) {
          if (typeof stepTabs[idx].focus === 'function') {
            stepTabs[idx].focus();
          }
          break;
        }
      }
    }

    for (var ti = 0; ti < stepTabs.length; ti += 1) {
      (function bindTab(tabEl) {
        tabEl.addEventListener('click', function () {
          dispatch({ type: 'SELECT_STEP', step: Number(tabEl.getAttribute('data-step-tab')) });
        });
        tabEl.addEventListener('keydown', function (ev) {
          var current = Number(tabEl.getAttribute('data-step-tab'));
          var nextStep = null;
          if (ev.key === 'ArrowRight') {
            nextStep = current === 3 ? 1 : current + 1;
          } else if (ev.key === 'ArrowLeft') {
            nextStep = current === 1 ? 3 : current - 1;
          } else if (ev.key === 'Home') {
            nextStep = 1;
          } else if (ev.key === 'End') {
            nextStep = 3;
          }
          if (nextStep !== null) {
            ev.preventDefault();
            dispatch({ type: 'SELECT_STEP', step: nextStep });
            focusTabByStep(nextStep);
          }
        });
      })(stepTabs[ti]);
    }

    if (courseToggleBtn) {
      courseToggleBtn.addEventListener('click', function () {
        dispatch({ type: 'TOGGLE_COURSE' });
      });
    }

    if (startReplyBtn) {
      startReplyBtn.addEventListener('click', function () {
        dispatch({ type: 'START_REPLY_FROM_LETTER' });
      });
    }

    for (var ji = 0; ji < stepJumpBtns.length; ji += 1) {
      (function bindJump(btnEl) {
        btnEl.addEventListener('click', function () {
          dispatch({ type: 'SELECT_STEP', step: Number(btnEl.getAttribute('data-go-step')) });
        });
      })(stepJumpBtns[ji]);
    }

    for (var mi = 0; mi < modeBtns.length; mi += 1) {
      (function bindMode(modeEl) {
        modeEl.addEventListener('click', function () {
          dispatch({ type: 'SET_REPLY_MODE', mode: modeEl.getAttribute('data-reply-mode') });
        });
      })(modeBtns[mi]);
    }

    for (var ri = 0; ri < replyBtns.length; ri += 1) {
      (function bindReply(replyEl) {
        replyEl.addEventListener('click', function () {
          dispatch({ type: 'CHOOSE_REPLY', choice: replyEl.getAttribute('data-reply-choice') });
        });
      })(replyBtns[ri]);
    }

    for (var pi = 0; pi < promiseBtns.length; pi += 1) {
      (function bindPromise(promiseEl) {
        promiseEl.addEventListener('click', function () {
          dispatch({ type: 'TOGGLE_PROMISE', key: promiseEl.getAttribute('data-promise-key') });
        });
      })(promiseBtns[pi]);
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        dispatch({ type: 'RESET_PREVIEW' });
      });
    }

    var shareReqId = 0;
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        shareReqId += 1;
        var reqId = shareReqId;
        var href = win && win.location ? win.location.href : '';
        var nav = win && win.navigator ? win.navigator : null;
        var notifyStaging = function (isSuccess) {
          if (win && win.GahwaJoinStaging && typeof win.GahwaJoinStaging.onShareResult === 'function') {
            win.GahwaJoinStaging.onShareResult(shareStatus, isSuccess);
          }
        };
        shareOrCopyFamilyLink({ nav: nav, doc: doc, win: win, currentHref: href })
          .then(function (result) {
            if (reqId !== shareReqId) {
              return;
            }
            var isSuccess = Boolean(result && result.ok && !result.cancelled);
            if (shareStatus) {
              shareStatus.textContent = result.message;
              if (typeof shareStatus.setAttribute === 'function') {
                shareStatus.setAttribute(
                  'data-share-outcome',
                  isSuccess ? 'success' : result && result.cancelled ? 'cancelled' : 'manual',
                );
              }
            }
            notifyStaging(isSuccess);
          })
          .catch(function () {
            if (reqId !== shareReqId) {
              return;
            }
            if (shareStatus) {
              shareStatus.textContent =
                '아래 주소를 길게 눌러 복사해 가족에게 보내 보세요: ' + buildShareUrl(href);
              if (typeof shareStatus.setAttribute === 'function') {
                shareStatus.setAttribute('data-share-outcome', 'manual');
              }
            }
            notifyStaging(false);
          });
      });
    }

    render();
    return {
      getState: function () {
        return cloneState(state);
      },
      dispatch: dispatch,
    };
  }

  var api = {
    ALLOWED_UTM_SOURCES: ALLOWED_UTM_SOURCES,
    REPLY_OPTIONS: REPLY_OPTIONS,
    PROMISE_KEYS: PROMISE_KEYS,
    SHARE_TITLE: SHARE_TITLE,
    SHARE_TEXT: SHARE_TEXT,
    sanitizeUtmSource: sanitizeUtmSource,
    sanitizeUtmValue: sanitizeUtmValue,
    extractAllowedUtmParams: extractAllowedUtmParams,
    buildShareUrl: buildShareUrl,
    buildSharePayload: buildSharePayload,
    createInitialState: createInitialState,
    transitionState: transitionState,
    countCheckedPromises: countCheckedPromises,
    isMobileShareEnvironment: isMobileShareEnvironment,
    shareOrCopyFamilyLink: shareOrCopyFamilyLink,
    initJoinPreview: initJoinPreview,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else if (root && root.document) {
    var start = function () {
      initJoinPreview(root.document, root);
    };
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
      start();
    }
  }
})(typeof window !== 'undefined' ? window : null);
