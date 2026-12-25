import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const utm = require(path.join(THIS_DIR, 'recruit-utm.js'));

const GOOGLE_FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSetCkSafzgp_HtjF06vMqw8mZCB59b3EVWRg_ra4R6qnKVLJQ/viewform';

test('허용 화이트리스트 utm_source만 통과하고 대소문자·공백을 안전 정규화한다', () => {
  assert.equal(utm.sanitizeUtmSource('naver_cafe'), 'naver_cafe');
  assert.equal(utm.sanitizeUtmSource('  Threads  '), 'threads');
  assert.equal(utm.sanitizeUtmSource('KAKAO'), 'kakao');
  assert.equal(utm.sanitizeUtmSource('x'), 'x');
  assert.equal(utm.readUtmSource('?utm_source=instagram&foo=bar'), 'instagram');
});

test('미허용 채널·XSS·경로 조작·프로토콜 주입 utm_source는 전면 차단한다', () => {
  const badValues = [
    '',
    'unknown_source',
    '<script>alert(1)</script>',
    'naver_cafe&evil=1',
    'javascript:alert(1)',
    '../etc/passwd',
    'a'.repeat(40),
    'kakao" onclick="alert(1)',
    null,
    undefined,
  ];
  for (const bad of badValues) {
    assert.equal(utm.sanitizeUtmSource(bad), null, `차단 실패: ${String(bad)}`);
  }
});

test('Google Form URL에 화이트리스트 utm_source를 안전 부착한다(기본 utm_source 및 data-utm-entry 지원)', () => {
  const withUtm = utm.applyUtmToFormUrl(GOOGLE_FORM, 'naver_cafe');
  assert.equal(withUtm, `${GOOGLE_FORM}?utm_source=naver_cafe`);

  const withEntry = utm.applyUtmToFormUrl(GOOGLE_FORM, 'threads', 'entry.123456789');
  const parsed = new URL(withEntry);
  assert.equal(parsed.origin, 'https://docs.google.com');
  assert.equal(parsed.searchParams.get('usp'), 'pp_url');
  assert.equal(parsed.searchParams.get('entry.123456789'), 'threads');
});

test('플레이스홀더·비-HTTPS·일반 외부 링크(data-utm-entry 없음)·잘못된 entryKey는 무해하게 원문 유지한다', () => {
  assert.equal(utm.applyUtmToFormUrl('{신청서 링크}', 'naver_cafe'), '{신청서 링크}');
  assert.equal(utm.applyUtmToFormUrl('javascript:alert(1)', 'naver_cafe'), 'javascript:alert(1)');
  assert.equal(utm.applyUtmToFormUrl('http://docs.google.com/forms/d/e/x/viewform', 'naver_cafe'), 'http://docs.google.com/forms/d/e/x/viewform');
  assert.equal(utm.applyUtmToFormUrl('https://example.com/page', 'naver_cafe'), 'https://example.com/page');
  // 잘못된 data-utm-entry 키 주입은 무시
  assert.equal(utm.applyUtmToFormUrl('https://example.com/page', 'naver_cafe', 'bad-key!'), 'https://example.com/page');
  // 올바른 data-utm-entry 가 있는 HTTPS 폼은 원본 호스트·경로를 유지한 채 파라미터만 추가
  assert.equal(
    utm.applyUtmToFormUrl('https://forms.example.com/apply', 'kakao', 'ref_source'),
    'https://forms.example.com/apply?ref_source=kakao',
  );
});

test('applyToDocument는 a.btn[href] 링크만 갱신하고 플레이스홀더 링크는 건드리지 않는다', () => {
  const attrs = [
    { href: GOOGLE_FORM, 'data-utm-entry': null },
    { href: '{신청서 링크}', 'data-utm-entry': null },
  ];
  const mockLinks = attrs.map((a) => ({
    getAttribute: (k) => a[k] ?? null,
    setAttribute: (k, v) => {
      a[k] = v;
    },
  }));
  const mockDoc = {
    querySelectorAll: (sel) => {
      assert.equal(sel, 'a.btn[href]');
      return mockLinks;
    },
  };
  const updated = utm.applyToDocument(mockDoc, '?utm_source=youtube');
  assert.equal(updated, 1);
  assert.equal(attrs[0].href, `${GOOGLE_FORM}?utm_source=youtube`);
  assert.equal(attrs[1].href, '{신청서 링크}');
});

test('recruit-utm.js 소스에 쿠키·외부 네트워크·스토리지·innerHTML 호출이 0건이다', () => {
  const src = fs.readFileSync(path.join(THIS_DIR, 'recruit-utm.js'), 'utf8');
  const forbidden = /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage)\b|new\s+Image\b|document\.cookie|innerHTML|outerHTML|eval\(|new\s+Function/gi;
  assert.deepEqual(src.match(forbidden) || [], []);
});
