const {
  detectPlatform: d,
  parseInviteHash,
  formatInviteGreeting,
  INVITE_GREETINGS,
  INVITE_TITLES,
} = require('./platform.js');
const a = require('assert');
const fs = require('fs');
const path = require('path');

a.equal(d('Mozilla/5.0 (Linux; Android 14; SM-S911N)', 5), 'android');
a.equal(d('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5), 'ios');
a.equal(d('Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)', 5), 'ios');
a.equal(d('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', 5), 'ios');
a.equal(d('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', 0), 'desktop');
a.equal(d('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0), 'desktop');
a.equal(d('Mozilla/5.0 (Linux; Android 13; SM-G991N) Chrome/120 Mobile KAKAOTALK 10.0', 5), 'android');
a.equal(d('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit KAKAOTALK 10.0'), 'ios');
a.equal(d('Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36', 5), 'desktop');
a.equal(d('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), 'desktop');
a.equal(d(undefined), 'desktop');

// Phase B2: 닫힌 6종 프리셋 및 해시 파싱(기존 #123456 100% 하위 호환 + 알 수 없는 키/XSS 방어)
a.equal(Object.keys(INVITE_GREETINGS).length, 6);
a.equal(Object.keys(INVITE_TITLES).length, 7);

a.deepStrictEqual(parseInviteHash('#123456'), { code: '123456', titleKey: null, greetingKey: null });
a.deepStrictEqual(parseInviteHash('#123%20456'), { code: '123456', titleKey: null, greetingKey: null });
a.deepStrictEqual(parseInviteHash('#c=123456&t=mom&g=morning'), {
  code: '123456',
  titleKey: 'mom',
  greetingKey: 'morning',
});
a.deepStrictEqual(parseInviteHash('#c=654-321&g=love_you'), {
  code: '654321',
  titleKey: null,
  greetingKey: 'love_you',
});
// [H-1] 메신저·웹뷰가 퍼센트 인코딩된 해시를 넘기는 경우도 1회 안전 디코드해 파싱한다
a.deepStrictEqual(parseInviteHash('#c%3D123456%26t%3Dmom%26g%3Dmorning'), {
  code: '123456',
  titleKey: 'mom',
  greetingKey: 'morning',
});
// 알 수 없는 키·프로토타입 키·XSS 페이로드는 안전 무시
a.deepStrictEqual(parseInviteHash('#c=123456&t=__proto__&g=<script>alert(1)</script>&x=evil'), {
  code: '123456',
  titleKey: null,
  greetingKey: null,
});
a.deepStrictEqual(parseInviteHash('#c=123456&t=constructor&g=toString'), {
  code: '123456',
  titleKey: null,
  greetingKey: null,
});
a.equal(parseInviteHash('#c=12345&g=morning'), null);
a.equal(parseInviteHash('#<img src=x onerror=alert(1)>'), null);
a.equal(parseInviteHash('#%E0%A4%A'), null);
a.equal(parseInviteHash('#' + '1'.repeat(300)), null);

a.equal(formatInviteGreeting('morning', 'mom'), '엄마, 매일 아침 인사 나눌게요');
a.equal(formatInviteGreeting('miss_you', null), '보고 싶어서 만들었어요');
a.equal(formatInviteGreeting('__proto__', 'mom'), null);
a.equal(formatInviteGreeting('constructor', 'mom'), null);
a.equal(formatInviteGreeting('morning', 'constructor'), '매일 아침 인사 나눌게요');

// index.html 인라인 스크립트 가짜 DOM 통합 검증(#c=123456&t=mom&g=morning 및 XSS 방어)
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const script = (/<script>([\s\S]*?)<\/script>/.exec(html) || [])[1];
a.ok(script, '인라인 스크립트 존재');
const GahwaPlatform = require('./platform.js');

function runPage(hash, ua, withPlatform = true) {
  const els = {};
  const get = (id) => els[id] || (els[id] = { hidden: true, href: '', textContent: '', addEventListener: () => {} });
  const doc = { getElementById: get, querySelectorAll: () => [], visibilityState: 'visible' };
  const win = withPlatform ? { GahwaPlatform } : {};
  new Function('document', 'location', 'navigator', 'window', script)(doc, { hash }, { userAgent: ua }, win);
  return els;
}

const elsNew = runPage('#c=123456&t=mom&g=morning', 'Mozilla/5.0 (Linux; Android 14) KAKAOTALK');
a.equal(elsNew.code.textContent, '123 456');
a.equal(elsNew['greeting-card'].hidden, false);
a.equal(elsNew['greeting-text'].textContent, '“엄마, 매일 아침 인사 나눌게요”');
a.ok(elsNew['open-app'].href.includes(';S.code=123456;S.t=mom;S.g=morning;'));
a.ok(elsNew.install.href.includes('referrer=' + encodeURIComponent('code=123456&t=mom&g=morning')));

const elsLegacy = runPage('#123456', 'Mozilla/5.0 (Linux; Android 14)');
a.equal(elsLegacy.code.textContent, '123 456');
a.equal(elsLegacy['greeting-card'], undefined);
a.ok(elsLegacy.install.href.endsWith('&referrer=code%3D123456'));

const elsXss = runPage('#c=123456&t=<svg/onload=1>&g=<img src=x>', 'Mozilla/5.0 (Linux; Android 14)');
a.equal(elsXss.code.textContent, '123 456');
a.equal(elsXss['greeting-card'], undefined);
a.ok(elsXss.install.href.endsWith('&referrer=code%3D123456'));

const elsFallback = runPage('#c=123456&t=dad&g=thanks', 'Mozilla/5.0 (Linux; Android 14)', false);
a.equal(elsFallback['greeting-card'].hidden, false);
a.equal(elsFallback['greeting-text'].textContent, '“아빠, 늘 고마워요, 자주 소식 전할게요”');

// [H-1] 퍼센트 인코딩된 해시도 platform.js 유무와 무관하게 편지 카드·인텐트·referrer 를 정상 생성한다
for (const withPlatform of [true, false]) {
  const elsEnc = runPage('#c%3D123456%26t%3Dmom%26g%3Dmorning', 'Mozilla/5.0 (Linux; Android 14)', withPlatform);
  a.equal(elsEnc.code.textContent, '123 456');
  a.equal(elsEnc['greeting-card'].hidden, false);
  a.equal(elsEnc['greeting-text'].textContent, '“엄마, 매일 아침 인사 나눌게요”');
  a.ok(elsEnc['open-app'].href.includes(';S.code=123456;S.t=mom;S.g=morning;'));
}

console.log('unit ok');
