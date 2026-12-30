// 가화만사성 음성 엽서 웹플레이어 UI 컨트롤러 (엄격 CSP script-src 'self', 무쿠키·무네트워크·무DOM주입)
// - H-01: 신뢰된 카탈로그 card.audio만 허용 (쿼리 ?audio= 덮어쓰기 전면 차단)
// - H-02: 단조 증가 playSessionId + AbortError 조기 반환 + 선행 리소스 정리(이중 재생·누수 0건)
// - M-02: 쿼리 ?sender=/?role= 스푸핑 차단 및 ?code= 16자 상한 초대 코드 분리
// - M-05: 모바일 Web Share 실패 시 Clipboard API → textarea → 수동 URL 3단 폴백 + shareReqId 경합 방어
// - L-03: loadedmetadata/playing 배속 재적용, error 이벤트 폴백, 실제 샘플 길이 정합, '듣기 멈추기' 라벨 정합
(function initVoiceCardUiModule(root) {
  'use strict';

  function initVoiceCardUi(doc, win) {
    if (!doc || !win || typeof doc.getElementById !== 'function') {
      return null;
    }

    var core = win.GahwaVoiceCard;
    var listenBtn = doc.getElementById('listen-btn');
    var listenLabel = doc.getElementById('listen-label');
    var slowBtn = doc.getElementById('slow-btn');
    var slowLabel = doc.getElementById('slow-label');
    var transcriptBtn = doc.getElementById('transcript-btn');
    var transcriptBtnLabel = doc.getElementById('transcript-btn-label');
    var transcriptPanel = doc.getElementById('voice-subtitle-panel');
    var statusEl = doc.getElementById('audio-status');
    var timeReadoutEl = doc.getElementById('time-readout');
    var progressEl = doc.getElementById('audio-progress');
    var progressFillEl = doc.getElementById('progress-fill');
    var waveEl = doc.getElementById('wave-bars');
    var connectBtn = doc.getElementById('connect-btn');
    var shareBtn = doc.getElementById('share-postcard-btn');
    var shareStatusEl = doc.getElementById('share-status');
    var voiceAudio = doc.getElementById('voice-audio');
    var senderTag = doc.getElementById('sender-tag');
    var issueFolioEl = doc.getElementById('issue-folio');
    var headingEl = doc.getElementById('postcard-heading');
    var dateEl = doc.getElementById('postcard-date');
    var photoEl = doc.getElementById('postcard-photo');
    var captionEl = doc.getElementById('postcard-caption');
    var subtitleEl = doc.getElementById('voice-subtitle');
    var fallbackNoticeEl = doc.getElementById('fallback-notice');
    var envelopeEl = doc.getElementById('envelope-sheet');
    var breathWrapEl = doc.getElementById('listen-breath-wrap');

    if (!listenBtn || !voiceAudio) {
      return null;
    }

    function isReducedMotionPreferred() {
      try {
        return Boolean(
          win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches,
        );
      } catch (_e) {
        return true;
      }
    }

    if (envelopeEl) {
      if (isReducedMotionPreferred()) {
        envelopeEl.classList.remove('envelope-unfold');
        envelopeEl.setAttribute('data-envelope-state', 'reduced');
      } else {
        envelopeEl.classList.add('envelope-unfold');
        envelopeEl.setAttribute('data-envelope-state', 'unfolded');
      }
    }

    function setBreathRingState(isPlayingNow) {
      if (!breathWrapEl) {
        return;
      }
      if (isPlayingNow) {
        breathWrapEl.classList.add('is-playing');
        breathWrapEl.setAttribute(
          'data-breath-state',
          isReducedMotionPreferred() ? 'static-active' : 'breathing',
        );
      } else {
        breathWrapEl.classList.remove('is-playing');
        breathWrapEl.setAttribute('data-breath-state', 'idle');
      }
    }
    setBreathRingState(false);

    var params = new win.URLSearchParams((win.location && win.location.search) || '');
    var resolved = core
      ? core.resolvePostcard(win.location)
      : {
          token: 'ginkgo2612a',
          isFallback: false,
          fallbackNotice: '',
          card: {
            token: 'ginkgo2612a',
            issueLabel: '2026년 12월호 · 3쪽',
            senderRole: '막내',
            senderName: '지은',
            dateLabel: '12월 2일 수요일',
            heading: '지은이가 서촌 사진과 목소리를 보냈어요',
            caption: '서촌 돌담길, 어머니와 나란히 걸은 오후',
            transcript: subtitleEl ? subtitleEl.textContent.trim() : '',
            durationSec: 18,
            photo: 'img/photo-seochon-film.jpg',
            photoAlt: photoEl ? photoEl.alt : '',
            audio: 'audio/demo-voice-greeting.m4a',
          },
        };

    var card = resolved.card;
    var totalDurationSec = card.durationSec || 18;
    var loadedDurationSec = 0;

    var formatTime = core
      ? core.formatTime
      : function (s) {
          var n = Math.max(0, Math.floor(s || 0));
          var m = Math.floor(n / 60);
          var r = n % 60;
          return m + ':' + (r < 10 ? '0' + r : String(r));
        };

    // M-02: 발신자·제목은 신뢰된 카탈로그 값만 사용 (?sender=/?role= 쿼리 스푸핑 차단)
    var displaySender = card.senderRole ? card.senderRole + ' ' + card.senderName : card.senderName;
    if (senderTag) senderTag.textContent = displaySender;
    if (issueFolioEl) issueFolioEl.textContent = card.issueLabel;
    if (headingEl) headingEl.textContent = card.heading;
    if (dateEl) dateEl.textContent = card.dateLabel;
    if (photoEl) {
      photoEl.setAttribute('src', card.photo);
      photoEl.setAttribute('alt', card.photoAlt);
    }
    if (captionEl) captionEl.textContent = card.caption;
    if (subtitleEl) subtitleEl.textContent = card.transcript;
    doc.title = '가화만사성 · ' + displaySender + '의 가족 엽서';

    if (fallbackNoticeEl) {
      if (resolved.isFallback && resolved.fallbackNotice) {
        fallbackNoticeEl.textContent = resolved.fallbackNotice;
        fallbackNoticeEl.hidden = false;
      } else {
        fallbackNoticeEl.hidden = true;
      }
    }

    // M-02: 초대 코드는 /c# 전용으로 16자 상한 정규화
    var rawCode = core
      ? core.sanitizeInviteCode(params.get('code') || '')
      : String(params.get('code') || '').replace(/[^0-9A-Za-z_-]/g, '').slice(0, 16);
    if (connectBtn) {
      connectBtn.setAttribute('href', rawCode ? '/c#' + encodeURIComponent(rawCode) : '/c#');
    }

    // H-01: 신뢰되지 않은 ?audio= 쿼리 덮어쓰기 전면 차단, 카탈로그 audio만 화이트리스트 검증 후 설정
    var safeAudioSrc = core
      ? core.resolveSafeAudioSrc(card.audio, core.DEMO_AUDIO)
      : 'audio/demo-voice-greeting.m4a';
    voiceAudio.setAttribute('src', safeAudioSrc);

    var slowMode = true;
    var playing = false;
    var playSessionId = 0;
    var audioCtx = null;
    var stopTimer = null;
    var progressTimer = null;
    var fallbackStartedAt = 0;
    var fallbackTotalMs = 3400;

    function getDisplayDuration() {
      return loadedDurationSec > 0 ? loadedDurationSec : totalDurationSec;
    }

    function getIdleStatusText() {
      return slowMode ? '큰글씨 자막과 함께 듣기 · 0.85x' : '큰글씨 자막과 함께 듣기';
    }

    function getPlayingStatusText() {
      var base = slowMode ? '0.85x 또렷 듣기 재생 중' : '보통 속도로 재생 중';
      if (loadedDurationSec > 0 && Math.abs(loadedDurationSec - totalDurationSec) >= 3) {
        return base + ' (샘플 ' + formatTime(loadedDurationSec) + ')';
      }
      return base;
    }

    function updateProgress(elapsedSec, durationSec) {
      var dur = durationSec > 0 ? durationSec : getDisplayDuration();
      var clamped = Math.max(0, Math.min(dur, elapsedSec));
      var pct = dur > 0 ? Math.round((clamped / dur) * 100) : 0;
      if (progressFillEl) progressFillEl.style.width = pct + '%';
      if (progressEl) progressEl.setAttribute('aria-valuenow', String(pct));
      if (timeReadoutEl) timeReadoutEl.textContent = formatTime(clamped) + ' / ' + formatTime(dur);
    }

    function applyPlaybackSpeed() {
      try {
        voiceAudio.preservesPitch = true;
        voiceAudio.mozPreservesPitch = true;
        voiceAudio.webkitPreservesPitch = true;
      } catch (_e) {}
      voiceAudio.playbackRate = slowMode ? 0.85 : 1.0;
    }

    // H-02: 폴백 AudioContext 및 타이머 누수 원천 차단
    function clearFallbackResources() {
      if (stopTimer !== null) {
        win.clearTimeout(stopTimer);
        stopTimer = null;
      }
      if (progressTimer !== null) {
        win.clearInterval(progressTimer);
        progressTimer = null;
      }
      if (audioCtx) {
        if (audioCtx.state !== 'closed') {
          try {
            audioCtx.close();
          } catch (_e) {}
        }
        audioCtx = null;
      }
    }

    updateProgress(0, getDisplayDuration());
    if (listenLabel) {
      listenLabel.textContent = '목소리 듣기 (' + formatTime(getDisplayDuration()) + ')';
    }

    function stopAudio() {
      playSessionId += 1;
      playing = false;
      clearFallbackResources();
      try {
        voiceAudio.pause();
        voiceAudio.currentTime = 0;
      } catch (_e) {}
      listenBtn.setAttribute('aria-pressed', 'false');
      if (listenLabel) {
        listenLabel.textContent = '목소리 듣기 (' + formatTime(getDisplayDuration()) + ')';
      }
      if (statusEl) statusEl.textContent = getIdleStatusText();
      if (waveEl) waveEl.classList.remove('playing');
      setBreathRingState(false);
      updateProgress(0, getDisplayDuration());
    }

    function playWarmFallbackTone(sessionId) {
      if (sessionId !== playSessionId || !playing) {
        return;
      }
      clearFallbackResources();

      var displayDur = getDisplayDuration();
      fallbackTotalMs = slowMode ? 3400 : 2600;
      fallbackStartedAt = win.Date.now();
      progressTimer = win.setInterval(function () {
        if (sessionId !== playSessionId || !playing) {
          clearFallbackResources();
          return;
        }
        var elapsedMs = win.Date.now() - fallbackStartedAt;
        var ratio = Math.min(1, elapsedMs / fallbackTotalMs);
        updateProgress(ratio * displayDur, displayDur);
      }, 120);

      var AudioCtor = win.AudioContext || win.webkitAudioContext;
      if (AudioCtor) {
        try {
          audioCtx = new AudioCtor();
          var clarityFilter = audioCtx.createBiquadFilter();
          clarityFilter.type = 'peaking';
          clarityFilter.frequency.value = 3000;
          clarityFilter.Q.value = 1.1;
          clarityFilter.gain.value = slowMode ? 4 : 0;
          clarityFilter.connect(audioCtx.destination);
          var notes = [293.66, 329.63, 392.0, 329.63, 293.66];
          var step = slowMode ? 0.56 : 0.44;
          var now = audioCtx.currentTime;
          for (var i = 0; i < notes.length; i += 1) {
            var osc = audioCtx.createOscillator();
            var gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(notes[i], now + i * step);
            gain.gain.setValueAtTime(0.001, now + i * step);
            gain.gain.exponentialRampToValueAtTime(0.07, now + i * step + 0.08);
            gain.gain.exponentialRampToValueAtTime(0.001, now + (i + 1) * step - 0.04);
            osc.connect(gain);
            gain.connect(clarityFilter);
            osc.start(now + i * step);
            osc.stop(now + (i + 1) * step);
          }
        } catch (_e) {}
      }

      stopTimer = win.setTimeout(function () {
        if (sessionId === playSessionId) {
          stopAudio();
        }
      }, fallbackTotalMs);
    }

    // L-03: loadedmetadata / playing 배속 재적용 및 실제 오디오 길이 정합
    voiceAudio.addEventListener('loadedmetadata', function () {
      applyPlaybackSpeed();
      if (win.Number.isFinite(voiceAudio.duration) && voiceAudio.duration > 0) {
        loadedDurationSec = Math.max(1, Math.round(voiceAudio.duration));
        updateProgress(playing ? voiceAudio.currentTime || 0 : 0, loadedDurationSec);
        if (!playing && listenLabel) {
          listenLabel.textContent = '목소리 듣기 (' + formatTime(loadedDurationSec) + ')';
        } else if (playing && statusEl) {
          statusEl.textContent = getPlayingStatusText();
        }
      }
    });

    voiceAudio.addEventListener('playing', function () {
      applyPlaybackSpeed();
    });

    voiceAudio.addEventListener('timeupdate', function () {
      if (!playing) {
        return;
      }
      var dur =
        win.Number.isFinite(voiceAudio.duration) && voiceAudio.duration > 0
          ? Math.max(1, Math.round(voiceAudio.duration))
          : getDisplayDuration();
      updateProgress(voiceAudio.currentTime || 0, dur);
    });

    voiceAudio.addEventListener('error', function () {
      if (playing) {
        playWarmFallbackTone(playSessionId);
      }
    });

    voiceAudio.addEventListener('ended', stopAudio);

    listenBtn.addEventListener('click', function () {
      if (playing) {
        stopAudio();
        return;
      }
      playSessionId += 1;
      var sid = playSessionId;
      clearFallbackResources();
      playing = true;
      listenBtn.setAttribute('aria-pressed', 'true');
      if (listenLabel) listenLabel.textContent = '듣기 멈추기';
      if (statusEl) statusEl.textContent = getPlayingStatusText();
      if (waveEl) waveEl.classList.add('playing');
      setBreathRingState(true);

      if (voiceAudio.getAttribute('src')) {
        try {
          applyPlaybackSpeed();
          var playPromise = voiceAudio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(function (err) {
              if ((err && err.name === 'AbortError') || sid !== playSessionId || !playing) {
                return;
              }
              playWarmFallbackTone(sid);
            });
          }
          return;
        } catch (_e) {}
      }
      playWarmFallbackTone(sid);
    });

    if (slowBtn) {
      slowBtn.addEventListener('click', function () {
        slowMode = !slowMode;
        applyPlaybackSpeed();
        slowBtn.setAttribute('aria-pressed', slowMode ? 'true' : 'false');
        if (slowLabel) {
          slowLabel.textContent = slowMode ? '0.85x 또렷 듣기 켜짐' : '1.0x 보통 속도로 듣기';
        }
        if (statusEl) {
          statusEl.textContent = playing ? getPlayingStatusText() : getIdleStatusText();
        }
      });
    }

    if (transcriptBtn && transcriptPanel) {
      transcriptBtn.addEventListener('click', function () {
        var isExpanded = transcriptBtn.getAttribute('aria-expanded') === 'true';
        var next = !isExpanded;
        transcriptBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
        transcriptPanel.hidden = !next;
        if (transcriptBtnLabel) {
          transcriptBtnLabel.textContent = next ? '큰글씨 자막 접기' : '큰글씨 자막 펼치기';
        }
      });
    }

    function copyWithTextarea(text) {
      try {
        var ta = doc.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.setAttribute('aria-hidden', 'true');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        doc.body.appendChild(ta);
        var ok = false;
        try {
          ta.focus();
          ta.select();
          ok = Boolean(doc.execCommand && doc.execCommand('copy'));
        } finally {
          if (ta.parentNode) {
            ta.parentNode.removeChild(ta);
          }
        }
        return ok;
      } catch (_e) {
        return false;
      }
    }

    // M-05: Clipboard API → textarea → 수동 URL 3단 폴백 + shareReqId 경합 방어 + 성공/중립 분리(M-03)
    function tryCopyPayload(payload) {
      var nav = win.navigator || {};
      if (nav.clipboard && typeof nav.clipboard.writeText === 'function') {
        return win.Promise.resolve()
          .then(function () {
            return nav.clipboard.writeText(payload.clipboardText);
          })
          .then(function () {
            return {
              message: '엽서 주소를 복사했어요. 가족 대화방에 붙여 넣어 보세요.',
              isSuccess: true,
            };
          })
          .catch(function () {
            return copyWithTextarea(payload.clipboardText)
              ? {
                  message: '엽서 주소를 복사했어요. 가족 대화방에 붙여 넣어 보세요.',
                  isSuccess: true,
                }
              : {
                  message: '주소: ' + payload.url,
                  isSuccess: false,
                };
          });
      }
      return win.Promise.resolve(
        copyWithTextarea(payload.clipboardText)
          ? {
              message: '엽서 주소를 복사했어요. 가족 대화방에 붙여 넣어 보세요.',
              isSuccess: true,
            }
          : {
              message: '주소: ' + payload.url,
              isSuccess: false,
            },
      );
    }

    var shareReqId = 0;
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        shareReqId += 1;
        var reqId = shareReqId;
        var payload = core
          ? core.buildSharePayload((win.location && win.location.href) || '', card)
          : {
              title: doc.title,
              text: displaySender + '의 가족 엽서를 함께 들어 보세요.',
              url: 'https://gahwamansa.com/v/?id=' + encodeURIComponent(card.token),
              clipboardText:
                displaySender +
                '의 가족 엽서를 함께 들어 보세요.\nhttps://gahwamansa.com/v/?id=' +
                encodeURIComponent(card.token),
            };

        var nav = win.navigator || {};
        var isTouchMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '');
        var resultPromise;

        if (isTouchMobile && typeof nav.share === 'function') {
          resultPromise = win.Promise.resolve()
            .then(function () {
              return nav.share({ title: payload.title, text: payload.text, url: payload.url });
            })
            .then(function () {
              return {
                message: '가족에게 엽서 주소를 나누었어요.',
                isSuccess: true,
              };
            })
            .catch(function (err) {
              if (err && err.name === 'AbortError') {
                return {
                  message: '공유 창을 닫았어요. 필요할 때 다시 나눌 수 있어요.',
                  isSuccess: false,
                };
              }
              return tryCopyPayload(payload);
            });
        } else {
          resultPromise = tryCopyPayload(payload);
        }

        resultPromise.then(function (outcome) {
          if (reqId !== shareReqId) {
            return;
          }
          if (shareStatusEl) {
            var msg = outcome && outcome.message ? outcome.message : '';
            var isSuccess = Boolean(outcome && outcome.isSuccess);
            shareStatusEl.textContent = msg;
            shareStatusEl.classList.remove('is-seal-toast');
            if (isSuccess && msg) {
              if (!isReducedMotionPreferred()) {
                void shareStatusEl.offsetWidth;
              }
              shareStatusEl.classList.add('is-seal-toast');
              shareStatusEl.setAttribute(
                'data-seal-toast',
                isReducedMotionPreferred() ? 'visible-reduced' : 'visible',
              );
            } else {
              shareStatusEl.setAttribute('data-seal-toast', msg ? 'neutral' : 'idle');
            }
          }
        });
      });
    }

    return {
      stopAudio: stopAudio,
    };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { initVoiceCardUi: initVoiceCardUi };
  } else if (root && root.document) {
    var start = function () {
      initVoiceCardUi(root.document, root);
    };
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
      start();
    }
  }
})(typeof window !== 'undefined' ? window : null);
