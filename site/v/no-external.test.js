const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const HTML = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const CORE_JS = fs.readFileSync(path.join(__dirname, 'voice-card-core.js'), 'utf8');
const UI_JS = fs.readFileSync(path.join(__dirname, 'voice-card-ui.js'), 'utf8');

test('0초 카톡 웹 엽서(site/v/): 외부 스크립트·폰트·트래커 0건', () => {
  for (const src of [HTML, CORE_JS, UI_JS]) {
    assert.doesNotMatch(src, /<(?:script|link|img)[^>]+https?:\/\//i);
    assert.doesNotMatch(src, /fonts\.googleapis\.com|gtag|analytics|pixel/i);
  }
});

test('0초 카톡 웹 엽서: 실제 <audio> 재생기, 0.85x 배속, /c# 초대 링크, 시니어 생활 한국어', () => {
  assert.match(HTML, /<audio\s+id="voice-audio"/);
  assert.match(UI_JS, /playbackRate\s*=\s*slowMode\s*\?\s*0\.85\s*:\s*1\.0/);
  assert.match(HTML, /href="\/c#"/);
  assert.match(HTML, /우리 집 액자 열기/);
  assert.match(HTML, /큰글씨 자막과 함께 듣기/);
  assert.match(HTML, /남긴 목소리는 우리 가족만 오래 보관해요/);
  assert.doesNotMatch(HTML, /preventDefault\(/);
  assert.doesNotMatch(UI_JS, /preventDefault\(/);
});

test('0초 카톡 웹 엽서: 금지어·IT 외래어·마케팅 배지 0건', () => {
  for (const src of [HTML, CORE_JS, UI_JS]) {
    assert.doesNotMatch(src, /치매|감시|효도|테스트|수고했어요|응원해요/);
    assert.doesNotMatch(src, /스피커폰|1탭으로|평생\s*무료|목소리\s*QR|AI\s*학습/);
    assert.doesNotMatch(src, /[가-힣][^'"`\n<>]*!/);
  }
});
