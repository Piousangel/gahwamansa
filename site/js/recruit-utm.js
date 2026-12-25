// 가화만사성 /join 전용 무쿠키 출처 귀속 스크립트 (CSP script-src 'self', 외부 요청·쿠키·저장소·DOM HTML 주입 0건).
// - /c#... 초대 페이지에는 절대 로드하지 않는다.
// - 허용 화이트리스트 utm_source 만 읽어, 신청서 버튼이 유효한 HTTPS Google Form 또는 data-utm-entry 대상일 때만 안전하게 전달한다.
// - 플레이스홀더({신청서 링크})나 비-HTTPS URL 은 절대 변경하지 않고 무해 종료한다.
(function initRecruitUtm(root) {
  'use strict';

  var ALLOWED_SOURCES = Object.freeze([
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
  var ALLOWED_SET = Object.create(null);
  for (var i = 0; i < ALLOWED_SOURCES.length; i += 1) {
    ALLOWED_SET[ALLOWED_SOURCES[i]] = true;
  }

  var SOURCE_RE = /^[a-z0-9_]{1,24}$/;
  var ENTRY_RE = /^(?:entry\.\d{1,15}|[a-z][a-z0-9_]{1,31})$/;

  function sanitizeUtmSource(raw) {
    if (typeof raw !== 'string') {
      return null;
    }
    var normalized = raw.trim().toLowerCase();
    if (!SOURCE_RE.test(normalized)) {
      return null;
    }
    return ALLOWED_SET[normalized] ? normalized : null;
  }

  function readUtmSource(searchStr) {
    if (typeof searchStr !== 'string' || !searchStr) {
      return null;
    }
    try {
      var params = new URLSearchParams(searchStr);
      return sanitizeUtmSource(params.get('utm_source'));
    } catch (_e) {
      return null;
    }
  }

  function isGoogleFormsUrl(url) {
    return url.protocol === 'https:' && url.hostname === 'docs.google.com' && url.pathname.indexOf('/forms/') === 0;
  }

  function applyUtmToFormUrl(rawHref, utmSource, entryKey) {
    if (typeof rawHref !== 'string') {
      return rawHref;
    }
    var trimmed = rawHref.trim();
    if (!trimmed || trimmed.indexOf('{') !== -1 || trimmed.indexOf('}') !== -1) {
      return rawHref;
    }
    var safeSource = sanitizeUtmSource(utmSource);
    if (!safeSource) {
      return rawHref;
    }
    var parsed;
    try {
      parsed = new URL(trimmed);
    } catch (_e) {
      return rawHref;
    }
    if (parsed.protocol !== 'https:') {
      return rawHref;
    }
    var originalOrigin = parsed.origin;
    var originalPath = parsed.pathname;
    var validEntry = typeof entryKey === 'string' && ENTRY_RE.test(entryKey.trim()) ? entryKey.trim() : null;
    var googleForm = isGoogleFormsUrl(parsed);
    if (!googleForm && !validEntry) {
      return rawHref;
    }

    if (googleForm && validEntry && validEntry.indexOf('entry.') === 0) {
      parsed.searchParams.set('usp', 'pp_url');
      parsed.searchParams.set(validEntry, safeSource);
    } else if (validEntry) {
      parsed.searchParams.set(validEntry, safeSource);
    } else {
      parsed.searchParams.set('utm_source', safeSource);
    }

    if (parsed.protocol !== 'https:' || parsed.origin !== originalOrigin || parsed.pathname !== originalPath) {
      return rawHref;
    }
    return parsed.toString();
  }

  function applyToDocument(doc, searchStr) {
    if (!doc || typeof doc.querySelectorAll !== 'function') {
      return 0;
    }
    var safeSource = readUtmSource(searchStr);
    if (!safeSource) {
      return 0;
    }
    var links = doc.querySelectorAll('a.btn[href]');
    var updated = 0;
    for (var j = 0; j < links.length; j += 1) {
      var link = links[j];
      var currentHref = link.getAttribute('href');
      var entryKey = link.getAttribute('data-utm-entry');
      var nextHref = applyUtmToFormUrl(currentHref, safeSource, entryKey);
      if (nextHref && nextHref !== currentHref) {
        link.setAttribute('href', nextHref);
        updated += 1;
      }
    }
    return updated;
  }

  var api = {
    ALLOWED_SOURCES: ALLOWED_SOURCES,
    sanitizeUtmSource: sanitizeUtmSource,
    readUtmSource: readUtmSource,
    applyUtmToFormUrl: applyUtmToFormUrl,
    applyToDocument: applyToDocument,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else if (root && root.document && root.location) {
    var run = function () {
      applyToDocument(root.document, root.location.search || '');
    };
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
      run();
    }
  }
})(typeof window !== 'undefined' ? window : null);
