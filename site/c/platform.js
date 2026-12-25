// 초대 페이지 기기 판별 · 해시 프래그먼트 파싱 · 닫힌 6종 인사말 프리셋.
// 브라우저(window.GahwaPlatform)와 node 단위 테스트(module.exports) 겸용. 외부 요청·자유 텍스트·HTML 삽입 없음.
(function (root) {
  var MAX_HASH_LEN = 256;
  var INVITE_GREETINGS = Object.freeze({
    morning: '매일 아침 인사 나눌게요',
    together: '사진 보며 옛날 얘기 들려주세요',
    miss_you: '보고 싶어서 만들었어요',
    healthy: '오늘도 편안한 하루 보내세요',
    thanks: '늘 고마워요, 자주 소식 전할게요',
    love_you: '사랑해요, 함께 이야기 나눠요',
  });
  var INVITE_TITLES = Object.freeze({
    mom: '엄마',
    dad: '아빠',
    mother: '어머니',
    father: '아버지',
    grandma: '할머니',
    grandpa: '할아버지',
    parents: '부모님',
  });

  function own(obj, key) {
    return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function safeDecode(s) {
    try {
      return decodeURIComponent(String(s).replace(/\+/g, ' '));
    } catch (e) {
      return null;
    }
  }

  function normalizeCode(raw) {
    if (typeof raw !== 'string') return null;
    var s = raw.replace(/[\s-]/g, '');
    return /^\d{6}$/.test(s) ? s : null;
  }

  // 'android' | 'ios' | 'desktop'. iPadOS 13+ 는 UA 가 Macintosh 라 터치 점 수로 가른다.
  function detectPlatform(ua, maxTouchPoints) {
    ua = String(ua || '');
    if (/Android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
    if (/Macintosh/i.test(ua) && Number(maxTouchPoints) > 1) return 'ios';
    return 'desktop';
  }

  // 기존 #123456 및 신규 #c=123456&t=mom&g=morning 파싱(알 수 없는 키·잘못된 값은 안전 무시)
  function parseInviteHash(rawHash) {
    if (typeof rawHash !== 'string') return null;
    var stripped = rawHash.charAt(0) === '#' ? rawHash.slice(1) : rawHash;
    if (!stripped || stripped.length > MAX_HASH_LEN) return null;
    var decoded = safeDecode(stripped);
    if (decoded === null) return null;
    var legacy = normalizeCode(decoded);
    if (legacy) {
      return { code: legacy, titleKey: null, greetingKey: null };
    }
    var query = stripped.indexOf('=') >= 0 ? stripped : decoded;
    if (query.indexOf('=') < 0) return null;
    var parts = query.split('&');
    var code = null;
    var titleKey = null;
    var greetingKey = null;
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf('=');
      if (eq <= 0) continue;
      var k = safeDecode(parts[i].slice(0, eq));
      var v = safeDecode(parts[i].slice(eq + 1));
      if (k === null || v === null) continue;
      if (k === 'c') {
        code = normalizeCode(v);
      } else if (k === 't' && own(INVITE_TITLES, v)) {
        titleKey = v;
      } else if (k === 'g' && own(INVITE_GREETINGS, v)) {
        greetingKey = v;
      }
    }
    if (!code) return null;
    return { code: code, titleKey: titleKey, greetingKey: greetingKey };
  }

  function formatInviteGreeting(greetingKey, titleKey) {
    if (!own(INVITE_GREETINGS, greetingKey)) return null;
    var text = INVITE_GREETINGS[greetingKey];
    var title = own(INVITE_TITLES, titleKey) ? INVITE_TITLES[titleKey] : null;
    return title ? title + ', ' + text : text;
  }

  var api = {
    detectPlatform: detectPlatform,
    parseInviteHash: parseInviteHash,
    formatInviteGreeting: formatInviteGreeting,
    INVITE_GREETINGS: INVITE_GREETINGS,
    INVITE_TITLES: INVITE_TITLES,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GahwaPlatform = api;
})(typeof window !== 'undefined' ? window : this);
