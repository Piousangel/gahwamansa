// 가화만사성 음성 엽서 웹플레이어 순수 로직 (무의존 · 무쿠키 · 무네트워크 · 무스토리지 · 무DOM주입)
// 2026년 12월호 16쪽 한지 사진책 시드 13개 토큰 라우팅 및 안전 폴백.
(function initVoiceCardCore(root) {
  'use strict';

  var DEFAULT_TOKEN = 'ginkgo2612a';
  var DEFAULT_ORIGIN = 'https://gahwamansa.com';
  var ALLOWED_HOSTS = Object.freeze([
    'gahwamansa.com',
    'www.gahwamansa.com',
    'localhost',
    '127.0.0.1',
  ]);
  var DEMO_AUDIO = 'audio/demo-voice-greeting.m4a';
  var SAFE_AUDIO_RE = /^audio\/[A-Za-z0-9_-]+\.m4a$/;

  var VOICE_POSTCARDS = Object.freeze({
    ginkgo2612a: Object.freeze({
      token: 'ginkgo2612a',
      issueLabel: '2026년 12월호 · 3쪽',
      senderRole: '막내',
      senderName: '지은',
      dateLabel: '12월 2일 수요일',
      heading: '지은이가 서촌 사진과 목소리를 보냈어요',
      caption: '서촌 돌담길, 어머니와 나란히 걸은 오후',
      transcript: '엄마, 서촌 돌담길 걸으며 찍은 사진이에요. 그날 햇살이 참 포근해서 오래 기억에 남아요.',
      durationSec: 18,
      photo: 'img/photo-seochon-film.jpg',
      photoAlt: '서촌 한옥 돌담길을 어머니와 딸이 팔짱을 끼고 나란히 걷는 가족 사진',
      audio: DEMO_AUDIO,
    }),
    lunch2612b: Object.freeze({
      token: 'lunch2612b',
      issueLabel: '2026년 12월호 · 4쪽',
      senderRole: '큰딸',
      senderName: '수진',
      dateLabel: '12월 5일 토요일',
      heading: '수진이가 거실 귤 사진과 목소리를 보냈어요',
      caption: '겨울 귤 까먹으며 할머니와 웃던 오후',
      transcript: '엄마, 민준이랑 겨울 귤 까먹던 오후가 참 따뜻했어요. 이번 주말에도 따뜻한 차 마시며 천천히 이야기 나눠요.',
      durationSec: 16,
      photo: 'img/mother-daughter-tangerines.jpg',
      photoAlt: '겨울 햇살 아래 가족이 귤을 까며 웃는 사진',
      audio: DEMO_AUDIO,
    }),
    tangerine12c: Object.freeze({
      token: 'tangerine12c',
      issueLabel: '2026년 12월호 · 5쪽',
      senderRole: '사위',
      senderName: '현우',
      dateLabel: '12월 8일 화요일',
      heading: '현우가 집밥 식탁과 목소리를 보냈어요',
      caption: '어머니께서 담아 주신 김치로 된장찌개 끓여 점심 먹었습니다',
      transcript: '어머니, 보내 주신 배추김치가 딱 알맞게 익어서 오늘 점심에 맛있게 먹었습니다. 환절기 감기 조심하세요.',
      durationSec: 12,
      photo: 'img/homemade-lunch.jpg',
      photoAlt: '된장찌개와 반찬이 정갈하게 차려진 집밥 점심 식탁 사진',
      audio: DEMO_AUDIO,
    }),
    teacup2612d: Object.freeze({
      token: 'teacup2612d',
      issueLabel: '2026년 12월호 · 6쪽',
      senderRole: '아들',
      senderName: '민수',
      dateLabel: '12월 10일 목요일',
      heading: '민수가 아침 찻잔 사진과 목소리를 보냈어요',
      caption: '아침 찻잔 옆에 햇살이 곱게 내려앉아 어머니 생각이 났습니다',
      transcript: '어머니, 아침 찻잔 옆에 햇살이 곱게 내려앉아 어머니 생각이 났습니다. 오늘도 따뜻하고 편안한 하루 보내세요.',
      durationSec: 21,
      photo: 'img/sunday-morning-teacup.jpg',
      photoAlt: '따뜻한 아침 찻잔이 놓인 식탁 사진',
      audio: DEMO_AUDIO,
    }),
    dinner2612e: Object.freeze({
      token: 'dinner2612e',
      issueLabel: '2026년 12월호 · 7쪽',
      senderRole: '며느리',
      senderName: '지은',
      dateLabel: '12월 13일 일요일',
      heading: '지은이가 저녁 밥상과 목소리를 보냈어요',
      caption: '어머니께서 알려 주신 대로 배추국을 끓여 저녁 밥상을 차렸어요',
      transcript: '어머니께서 알려 주신 대로 배추국을 끓여 저녁 밥상을 차렸어요. 구수한 냄새가 집 안 가득 퍼졌습니다.',
      durationSec: 15,
      photo: 'img/homemade-lunch.jpg',
      photoAlt: '따뜻한 집밥 식탁 사진',
      audio: DEMO_AUDIO,
    }),
    winter2612f: Object.freeze({
      token: 'winter2612f',
      issueLabel: '2026년 12월호 · 8쪽',
      senderRole: '큰딸',
      senderName: '수진',
      dateLabel: '12월 15일 화요일',
      heading: '수진이가 겨울 귤 상자와 목소리를 보냈어요',
      caption: '서준이가 할머니 드릴 겨울 귤을 손수 골라 상자에 담았어요',
      transcript: '엄마, 서준이가 할머니 드릴 겨울 귤을 손수 골라 상자에 담았어요. 달콤한 걸로만 골랐다고 한참 자랑하네요.',
      durationSec: 19,
      photo: 'img/mother-daughter-tangerines.jpg',
      photoAlt: '가족이 겨울 귤을 나누며 미소 짓는 사진',
      audio: DEMO_AUDIO,
    }),
    walk2612g: Object.freeze({
      token: 'walk2612g',
      issueLabel: '2026년 12월호 · 9쪽',
      senderRole: '사위',
      senderName: '현우',
      dateLabel: '12월 18일 금요일',
      heading: '현우가 산책길 풍경과 목소리를 보냈어요',
      caption: '주말 산책길에 늦가을 햇살이 남아 있어 사진으로 남겼습니다',
      transcript: '어머니, 주말 산책길에 늦가을 햇살이 남아 있어 사진으로 남겼습니다. 날이 조금 풀리면 함께 천천히 걸어요.',
      durationSec: 14,
      photo: 'img/ginkgo-park.jpg',
      photoAlt: '산책길 은행나무 공원 사진',
      audio: DEMO_AUDIO,
    }),
    book2612h: Object.freeze({
      token: 'book2612h',
      issueLabel: '2026년 12월호 · 10쪽',
      senderRole: '아들',
      senderName: '민수',
      dateLabel: '12월 20일 일요일',
      heading: '민수가 가족 연감 소식과 목소리를 보냈어요',
      caption: '어머니 구술 원고를 읽으며 온 식구가 한참 옛날이야기를 나눴어요',
      transcript: '어머니 구술 원고를 읽으며 온 식구가 한참 옛날이야기를 나눴어요. 올겨울 한지 사진책으로 정갈하게 엮어 보내 드릴게요.',
      durationSec: 24,
      photo: 'img/oatmeal-linen-autobiography.jpg',
      photoAlt: '오트밀 린넨 가족 연감 사진',
      audio: DEMO_AUDIO,
    }),
    seojun2612i: Object.freeze({
      token: 'seojun2612i',
      issueLabel: '2026년 12월호 · 11쪽',
      senderRole: '손자',
      senderName: '서준',
      dateLabel: '12월 22일 화요일',
      heading: '서준이가 할머니께 목소리를 보냈어요',
      caption: '할머니, 추운 날 감기 조심하시고 설날에 꼭 또 만나요',
      transcript: '할머니, 저 서준이에요. 추운 날 감기 조심하시고 설날에 꼭 또 만나서 같이 귤 까먹어요.',
      durationSec: 11,
      photo: 'img/mother-daughter-tangerines.jpg',
      photoAlt: '따뜻한 실내에서 웃는 가족 사진',
      audio: DEMO_AUDIO,
    }),
    morning2612j: Object.freeze({
      token: 'morning2612j',
      issueLabel: '2026년 12월호 · 12쪽',
      senderRole: '며느리',
      senderName: '지은',
      dateLabel: '12월 24일 목요일',
      heading: '지은이가 겨울 아침 인사와 목소리를 보냈어요',
      caption: '겨울 아침 따뜻한 보리차 한 잔 마시며 인사 전합니다',
      transcript: '어머니, 겨울 아침 따뜻한 보리차 한 잔 마시며 인사 전합니다. 외출하실 때 목도리 꼭 챙겨 두르세요.',
      durationSec: 17,
      photo: 'img/sunday-morning-teacup.jpg',
      photoAlt: '겨울 아침 찻잔 사진',
      audio: DEMO_AUDIO,
    }),
    meal2612k: Object.freeze({
      token: 'meal2612k',
      issueLabel: '2026년 12월호 · 13쪽',
      senderRole: '큰딸',
      senderName: '수진',
      dateLabel: '12월 26일 토요일',
      heading: '수진이가 겨울 반찬 소식과 목소리를 보냈어요',
      caption: '겨울 반찬 챙겨 보내 드렸어요. 저녁에 따뜻하게 데워 드세요',
      transcript: '엄마, 겨울 반찬 몇 가지 챙겨 보내 드렸어요. 저녁에 따뜻하게 데워 천천히 맛있게 드세요.',
      durationSec: 20,
      photo: 'img/homemade-lunch.jpg',
      photoAlt: '정갈한 집밥 반찬 사진',
      audio: DEMO_AUDIO,
    }),
    yearend2612l: Object.freeze({
      token: 'yearend2612l',
      issueLabel: '2026년 12월호 · 14쪽',
      senderRole: '사위',
      senderName: '현우',
      dateLabel: '12월 28일 월요일',
      heading: '현우가 한 해 감사 인사와 목소리를 보냈어요',
      caption: '한 해 동안 건강히 지내 주셔서 감사합니다. 새해 복 많이 받으세요',
      transcript: '어머니, 한 해 동안 건강히 지내 주셔서 감사합니다. 새해에도 온 가족이 함께 웃는 날이 많았으면 좋겠습니다.',
      durationSec: 22,
      photo: 'img/ginkgo-park.jpg',
      photoAlt: '공원 산책 가족 사진',
      audio: DEMO_AUDIO,
    }),
    'sunday-w01-2612': Object.freeze({
      token: 'sunday-w01-2612',
      issueLabel: '2026년 12월호 · 15쪽 · 일요일 인생 이야기',
      senderRole: '어머니',
      senderName: '박영자',
      dateLabel: '12월 22일 일요일 · 1주차',
      heading: '1부 · 유년과 고향의 냄새',
      caption: '어릴 적 뛰놀던 골목은 어떤 모습이었나요?',
      transcript: '우리 어릴 적엔 흙길 골목 끝 구멍가게 앞에 해 질 녘까지 모여서 고무줄을 했지. 영천 장날이면 어머니가 사 오신 엿을 나눠 먹던 기억이 지금도 선명하단다.',
      durationSec: 84,
      photo: 'img/oatmeal-linen-autobiography.jpg',
      photoAlt: '오트밀 린넨 양장 가족 사진책 정물 사진',
      audio: DEMO_AUDIO,
    }),
  });

  function own(obj, key) {
    return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function sanitizeToken(raw) {
    if (typeof raw !== 'string') {
      return '';
    }
    return raw.trim().replace(/[^0-9A-Za-z_-]/g, '').slice(0, 40);
  }

  function sanitizeInviteCode(raw) {
    if (typeof raw !== 'string') {
      return '';
    }
    return raw.trim().replace(/[^0-9A-Za-z_-]/g, '').slice(0, 16);
  }

  function resolveSafeAudioSrc(candidate, fallback) {
    var safeFallback =
      typeof fallback === 'string' && SAFE_AUDIO_RE.test(fallback) ? fallback : DEMO_AUDIO;
    if (typeof candidate !== 'string') {
      return safeFallback;
    }
    var trimmed = candidate.trim();
    if (!trimmed || trimmed.indexOf('..') !== -1 || trimmed.indexOf('//') !== -1 || trimmed.indexOf('\\') !== -1) {
      return safeFallback;
    }
    return SAFE_AUDIO_RE.test(trimmed) ? trimmed : safeFallback;
  }

  function hasKoreanBatchim(text) {
    if (typeof text !== 'string') {
      return false;
    }
    var trimmed = text.trim();
    if (!trimmed) {
      return false;
    }
    var code = trimmed.charCodeAt(trimmed.length - 1);
    if (code >= 0xac00 && code <= 0xd7a3) {
      return (code - 0xac00) % 28 !== 0;
    }
    return false;
  }

  function withSubjectParticle(name) {
    var trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed) {
      return '';
    }
    return trimmed + (hasKoreanBatchim(trimmed) ? '이' : '가');
  }

  function extractTokenFromLocation(loc) {
    var source = loc || {};
    var search = typeof source.search === 'string' ? source.search : '';
    var hash = typeof source.hash === 'string' ? source.hash : '';
    var pathname = typeof source.pathname === 'string' ? source.pathname : '';

    if (search) {
      try {
        var params = new URLSearchParams(search);
        // 초대 코드(?code=)는 /c# 전용으로 분리하고 엽서 토큰에서는 읽지 않는다
        var fromQuery = params.get('id') || params.get('token') || params.get('v') || '';
        var cleanQuery = sanitizeToken(fromQuery);
        if (cleanQuery) {
          return cleanQuery;
        }
      } catch (_e) {}
    }

    if (hash) {
      var rawHash = hash.replace(/^#/, '').trim();
      if (rawHash.indexOf('=') >= 0) {
        try {
          var hashParams = new URLSearchParams(rawHash);
          var fromHashKey = hashParams.get('id') || hashParams.get('token') || hashParams.get('v') || '';
          var cleanHashKey = sanitizeToken(fromHashKey);
          if (cleanHashKey) {
            return cleanHashKey;
          }
        } catch (_e) {}
      }
      var cleanHash = sanitizeToken(rawHash);
      if (cleanHash) {
        return cleanHash;
      }
    }

    if (pathname) {
      var parts = pathname.split('/').filter(Boolean);
      var vIdx = parts.indexOf('v');
      if (vIdx >= 0 && parts.length > vIdx + 1) {
        var seg = parts[vIdx + 1];
        if (seg && seg !== 'index.html') {
          var cleanPath = sanitizeToken(seg);
          if (cleanPath) {
            return cleanPath;
          }
        }
      }
    }

    return '';
  }

  function resolvePostcard(loc) {
    var requestedToken = extractTokenFromLocation(loc);
    if (requestedToken && own(VOICE_POSTCARDS, requestedToken)) {
      return {
        token: requestedToken,
        requestedToken: requestedToken,
        isFallback: false,
        fallbackNotice: '',
        card: VOICE_POSTCARDS[requestedToken],
      };
    }

    var fallbackCard = VOICE_POSTCARDS[DEFAULT_TOKEN];
    if (requestedToken) {
      return {
        token: DEFAULT_TOKEN,
        requestedToken: requestedToken,
        isFallback: true,
        fallbackNotice: '요청하신 엽서를 찾을 수 없어 12월호 대표 가족 엽서를 열어 드렸어요.',
        card: fallbackCard,
      };
    }

    return {
      token: DEFAULT_TOKEN,
      requestedToken: '',
      isFallback: false,
      fallbackNotice: '',
      card: fallbackCard,
    };
  }

  function formatTime(totalSec) {
    var safe = Number.isFinite(totalSec) && totalSec > 0 ? Math.floor(totalSec) : 0;
    var mins = Math.floor(safe / 60);
    var secs = safe % 60;
    return mins + ':' + (secs < 10 ? '0' + secs : String(secs));
  }

  function isAllowedHost(parsed) {
    if (!parsed || typeof parsed.hostname !== 'string') {
      return false;
    }
    var host = parsed.hostname.toLowerCase();
    var ok = false;
    for (var i = 0; i < ALLOWED_HOSTS.length; i += 1) {
      if (ALLOWED_HOSTS[i] === host) {
        ok = true;
        break;
      }
    }
    if (!ok) {
      return false;
    }
    if (host === 'localhost' || host === '127.0.0.1') {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    return parsed.protocol === 'https:';
  }

  function buildCleanShareUrl(currentHref, token) {
    var safeToken = sanitizeToken(token) || DEFAULT_TOKEN;
    var origin = DEFAULT_ORIGIN;
    if (typeof currentHref === 'string' && currentHref.trim()) {
      try {
        var parsed = new URL(currentHref.trim());
        if (isAllowedHost(parsed)) {
          origin = parsed.origin;
        }
      } catch (_e) {}
    }
    return origin + '/v/?id=' + encodeURIComponent(safeToken);
  }

  function buildSharePayload(currentHref, card) {
    var target = card || VOICE_POSTCARDS[DEFAULT_TOKEN];
    var url = buildCleanShareUrl(currentHref, target.token);
    var sender = target.senderRole ? target.senderRole + ' ' + target.senderName : target.senderName;
    var title = '가화만사성 · ' + sender + '의 가족 엽서';
    var text = withSubjectParticle(sender) + ' 남긴 사진과 목소리 엽서를 함께 들어 보세요.';
    return {
      title: title,
      text: text,
      url: url,
      clipboardText: text + '\n' + url,
    };
  }

  var api = {
    DEFAULT_TOKEN: DEFAULT_TOKEN,
    DEMO_AUDIO: DEMO_AUDIO,
    VOICE_POSTCARDS: VOICE_POSTCARDS,
    sanitizeToken: sanitizeToken,
    sanitizeInviteCode: sanitizeInviteCode,
    resolveSafeAudioSrc: resolveSafeAudioSrc,
    hasKoreanBatchim: hasKoreanBatchim,
    withSubjectParticle: withSubjectParticle,
    extractTokenFromLocation: extractTokenFromLocation,
    resolvePostcard: resolvePostcard,
    formatTime: formatTime,
    buildCleanShareUrl: buildCleanShareUrl,
    buildSharePayload: buildSharePayload,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else if (root) {
    root.GahwaVoiceCard = api;
  }
})(typeof window !== 'undefined' ? window : null);
