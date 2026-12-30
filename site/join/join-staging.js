// 가화만사성 /join 가족 초대 랜딩 한지 봉투 열림·탭 전환 이징·매화 낙관 여운 컨트롤러
// - 엄격 CSP script-src 'self', 무쿠키·무네트워크·무스토리지·무DOM주입
// - GPU 합성 속성(transform/opacity)만 애니메이션하여 레이아웃 이동 0을 유지하고,
//   prefers-reduced-motion: reduce 시 정적 즉시 전환으로 폴백한다.
(function initJoinStagingModule(root) {
  'use strict';

  function initJoinStaging(doc, win) {
    if (!doc || !win || typeof doc.getElementById !== 'function') {
      return null;
    }

    function prefersReducedMotion() {
      try {
        return Boolean(
          win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches,
        );
      } catch (_e) {
        return true;
      }
    }

    function replayMotionClass(el, className) {
      if (!el || !el.classList) {
        return;
      }
      el.classList.remove(className);
      if (prefersReducedMotion()) {
        return;
      }
      void el.offsetWidth;
      el.classList.add(className);
    }

    function scheduleNextFrame(fn) {
      if (typeof win.requestAnimationFrame === 'function') {
        win.requestAnimationFrame(fn);
      } else {
        fn();
      }
    }

    // 1) 한지 초대장 봉투 열림 이징 (No-JS 기본 완전 표시, JS + 일반 모션일 때만 부드럽게 펼침)
    var heroStage = doc.getElementById('join-hero-stage') || doc.querySelector('.hero-stage');
    if (heroStage) {
      if (prefersReducedMotion()) {
        heroStage.classList.remove('hanji-envelope-enter');
        heroStage.setAttribute('data-envelope-state', 'reduced');
      } else {
        heroStage.classList.add('hanji-envelope-enter');
        heroStage.setAttribute('data-envelope-state', 'unfolded');
      }
    }

    // 2) 3단계 체험 패널 전환 시 부드러운 한지 펼침 이징 (클릭 · 키보드 · reset-preview 전 경로 지원)
    var stepPanels = doc.querySelectorAll('[data-step-panel]');
    function revealVisibleStepPanel() {
      for (var i = 0; i < stepPanels.length; i += 1) {
        var panel = stepPanels[i];
        if (!panel.hidden) {
          replayMotionClass(panel, 'panel-hanji-reveal');
        } else {
          panel.classList.remove('panel-hanji-reveal');
        }
      }
    }

    var stepTriggers = doc.querySelectorAll('[data-step-tab]');
    for (var st = 0; st < stepTriggers.length; st += 1) {
      stepTriggers[st].addEventListener('click', function () {
        scheduleNextFrame(revealVisibleStepPanel);
      });
      stepTriggers[st].addEventListener('keydown', function (ev) {
        if (
          ev &&
          (ev.key === 'ArrowRight' ||
            ev.key === 'ArrowLeft' ||
            ev.key === 'Home' ||
            ev.key === 'End')
        ) {
          scheduleNextFrame(revealVisibleStepPanel);
        }
      });
    }

    var stepJumpTriggers = doc.querySelectorAll(
      '[data-go-step], [data-action="start-reply"], [data-action="reset-preview"]',
    );
    for (var jt = 0; jt < stepJumpTriggers.length; jt += 1) {
      stepJumpTriggers[jt].addEventListener('click', function () {
        scheduleNextFrame(revealVisibleStepPanel);
      });
    }

    // 2-b) 2단계 내부 reply-mode 전환 시 상단 정적 야간 시계는 고정하고 활성 .reply-pane 서브패널만 이징
    var replyPanes = doc.querySelectorAll('.reply-pane');
    function revealVisibleReplyPane() {
      for (var rp = 0; rp < replyPanes.length; rp += 1) {
        var pane = replyPanes[rp];
        if (!pane.hidden) {
          replayMotionClass(pane, 'panel-hanji-reveal');
        } else {
          pane.classList.remove('panel-hanji-reveal');
        }
      }
    }

    var replyModeTriggers = doc.querySelectorAll('[data-reply-mode]');
    for (var rm = 0; rm < replyModeTriggers.length; rm += 1) {
      replyModeTriggers[rm].addEventListener('click', function () {
        scheduleNextFrame(revealVisibleReplyPane);
      });
    }

    // 3) 30~50대 자녀 / 부모님 초대 안내 탭 전환 (No-JS에서는 두 카드 모두 노출, JS 활성 시 점진적 탭화)
    var roleTabs = doc.querySelectorAll('[data-role-guide-tab]');
    var rolePanels = doc.querySelectorAll('[data-role-guide-panel]');
    var activeRole = 'child';

    function renderRoleTabs(shouldAnimate) {
      for (var t = 0; t < roleTabs.length; t += 1) {
        var tab = roleTabs[t];
        var roleKey = tab.getAttribute('data-role-guide-tab');
        var isActive = roleKey === activeRole;
        tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
        tab.setAttribute('tabindex', isActive ? '0' : '-1');
        tab.classList.toggle('is-active', isActive);
      }

      for (var p = 0; p < rolePanels.length; p += 1) {
        var panel = rolePanels[p];
        var panelKey = panel.getAttribute('data-role-guide-panel');
        var isShown = panelKey === activeRole;
        panel.hidden = !isShown;
        if (isShown && shouldAnimate) {
          replayMotionClass(panel, 'panel-hanji-reveal');
        } else if (!isShown) {
          panel.classList.remove('panel-hanji-reveal');
        }
      }
    }

    function selectRoleTab(nextRole, focusSelected) {
      if (nextRole !== 'child' && nextRole !== 'parent') {
        return;
      }
      activeRole = nextRole;
      renderRoleTabs(true);
      if (focusSelected) {
        for (var idx = 0; idx < roleTabs.length; idx += 1) {
          if (roleTabs[idx].getAttribute('data-role-guide-tab') === nextRole) {
            if (typeof roleTabs[idx].focus === 'function') {
              roleTabs[idx].focus();
            }
            break;
          }
        }
      }
    }

    if (roleTabs.length > 0 && rolePanels.length > 0) {
      renderRoleTabs(false);
      for (var rt = 0; rt < roleTabs.length; rt += 1) {
        (function bindRoleTab(tabEl) {
          tabEl.addEventListener('click', function () {
            selectRoleTab(tabEl.getAttribute('data-role-guide-tab'), false);
          });
          tabEl.addEventListener('keydown', function (ev) {
            var current = tabEl.getAttribute('data-role-guide-tab');
            var next = null;
            if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
              next = current === 'child' ? 'parent' : 'child';
            } else if (ev.key === 'Home') {
              next = 'child';
            } else if (ev.key === 'End') {
              next = 'parent';
            }
            if (next !== null) {
              ev.preventDefault();
              selectRoleTab(next, true);
            }
          });
        })(roleTabs[rt]);
      }
    }

    // 4) 실제 공유/복사 성공 시에만 단일 #share-status 에 매화 낙관 피드백 + 스프링 여운 적용 (M-02)
    var toastTimer = null;

    function onShareResult(statusEl, isSuccess) {
      var target = statusEl || doc.getElementById('share-status');
      if (!target || !target.classList) {
        return;
      }
      if (toastTimer !== null) {
        win.clearTimeout(toastTimer);
        toastTimer = null;
      }
      target.classList.remove('is-seal-toast');
      target.classList.remove('is-seal-spring');

      if (!isSuccess) {
        if (typeof target.setAttribute === 'function') {
          target.setAttribute('data-seal-feedback', 'neutral');
        }
        return;
      }

      if (!prefersReducedMotion()) {
        void target.offsetWidth;
        target.classList.add('is-seal-spring');
      }
      target.classList.add('is-seal-toast');
      if (typeof target.setAttribute === 'function') {
        target.setAttribute(
          'data-seal-feedback',
          prefersReducedMotion() ? 'active-reduced' : 'active',
        );
      }

      toastTimer = win.setTimeout(function () {
        toastTimer = null;
        target.classList.remove('is-seal-spring');
        if (typeof target.setAttribute === 'function') {
          target.setAttribute('data-seal-feedback', 'settled');
        }
      }, 3600);
    }

    var promiseItems = doc.querySelectorAll('[data-promise-key]');
    for (var pi = 0; pi < promiseItems.length; pi += 1) {
      (function bindPromiseItem(itemEl) {
        itemEl.addEventListener('click', function () {
          replayMotionClass(itemEl, 'seal-check-pop');
        });
      })(promiseItems[pi]);
    }

    var api = {
      selectRoleTab: selectRoleTab,
      onShareResult: onShareResult,
    };
    win.GahwaJoinStaging = api;
    return api;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { initJoinStaging: initJoinStaging };
  } else if (root && root.document) {
    var start = function () {
      initJoinStaging(root.document, root);
    };
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
      start();
    }
  }
})(typeof window !== 'undefined' ? window : null);
