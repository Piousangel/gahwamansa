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

    // 2) 3단계 체험 패널 전환 시 부드러운 한지 펼침 이징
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
        if (typeof win.requestAnimationFrame === 'function') {
          win.requestAnimationFrame(revealVisibleStepPanel);
        } else {
          revealVisibleStepPanel();
        }
      });
    }

    var extraTriggers = doc.querySelectorAll('[data-go-step], [data-action="start-reply"], [data-reply-mode]');
    for (var et = 0; et < extraTriggers.length; et += 1) {
      extraTriggers[et].addEventListener('click', function () {
        if (typeof win.requestAnimationFrame === 'function') {
          win.requestAnimationFrame(revealVisibleStepPanel);
        } else {
          revealVisibleStepPanel();
        }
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

    // 4) 초대 링크 복사 및 약속 확인 시 따뜻한 매화 낙관 인장 체크 + 스프링 토스트 여운
    var sealToast = doc.getElementById('join-seal-toast');
    var sealToastText = doc.getElementById('join-seal-toast-text');
    var toastTimer = null;

    function showSealToast(message) {
      if (!sealToast || !sealToastText) {
        return;
      }
      if (toastTimer !== null) {
        win.clearTimeout(toastTimer);
        toastTimer = null;
      }
      sealToastText.textContent = message;
      sealToast.classList.remove('is-visible');
      sealToast.setAttribute(
        'data-seal-feedback',
        prefersReducedMotion() ? 'active-reduced' : 'active',
      );
      if (!prefersReducedMotion()) {
        void sealToast.offsetWidth;
      }
      sealToast.classList.add('is-visible');
      toastTimer = win.setTimeout(function () {
        toastTimer = null;
        sealToast.setAttribute('data-seal-feedback', 'settled');
      }, 3600);
    }

    var shareBtn = doc.getElementById('share-family-btn');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        showSealToast('가족에게 보낼 초대 인장을 정갈하게 준비했어요.');
      });
    }

    var promiseItems = doc.querySelectorAll('[data-promise-key]');
    for (var pi = 0; pi < promiseItems.length; pi += 1) {
      (function bindPromiseItem(itemEl) {
        itemEl.addEventListener('click', function () {
          replayMotionClass(itemEl, 'seal-check-pop');
        });
      })(promiseItems[pi]);
    }

    return {
      selectRoleTab: selectRoleTab,
      showSealToast: showSealToast,
    };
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
