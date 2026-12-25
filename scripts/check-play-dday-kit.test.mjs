import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_ROOT,
  EXPECTED_GRAPHICS,
  EXPECTED_JOIN_IMAGES,
  GRAPHICS_EXTRA_BANNED_PATTERNS,
  charLen,
  extractMarkedBlock,
  readPngDimensions,
  runChecks,
  scanBanned,
} from './check-play-dday-kit.mjs';

function makeMinimalPng(width, height) {
  const buf = Buffer.alloc(12_000, 0);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

test('현재 저장소 D-Day 10분 턴키 키트 전수 검증 PASS', () => {
  const res = runChecks(DEFAULT_ROOT);
  assert.equal(res.ok, true, `실패 항목:\n${res.errors.join('\n')}`);
  assert.equal(res.summary.bannedHits, 0);
  assert.equal(res.summary.graphics.length, EXPECTED_GRAPHICS.length);
  assert.equal(res.summary.joinImages.length, EXPECTED_JOIN_IMAGES.length);
  assert.ok(res.summary.playLengths.title.chars <= 30);
  assert.ok(res.summary.playLengths.shortDesc.chars <= 80);
  assert.ok(res.summary.playLengths.fullDesc.chars <= 4000);
  assert.ok(res.summary.playLengths.releaseNotes.chars <= 500);
});

test('extractMarkedBlock 및 charLen 정확 동작', () => {
  const md = '<!-- play:title:start -->\n```\n가화만사성 - 부모님과 옛날 사진 이야기\n```\n<!-- play:title:end -->';
  const val = extractMarkedBlock(md, 'play:title');
  assert.equal(val, '가화만사성 - 부모님과 옛날 사진 이야기');
  assert.equal(charLen(val), 22);
});

test('scanBanned는 의료 단정어·죄책감·스트릭·압박어(매일)·시간 약속(하루 N·N초)·가드레일 금지어를 정확히 차단한다', () => {
  const cases = [
    ['치매 예방에 좋습니다.', '금지어(치매)'],
    ['아직 안 하셨나요? 3일째입니다.', '금지어(아직)'],
    ['틀렸어요. 미완료 상태입니다.', '금지어(틀렸)'],
    ['매일 아침 보내세요.', '압박어(매일)'],
    ['하루 3분만 써 보세요.', '미검증 시간 약속(하루 N)'],
    ['카톡 3초 만에 연결됩니다.', '미검증 시간 약속(N초)'],
    ['효도 앱으로 부모님 안부와 안심을 챙겨요.', '가드레일 금지어(효도)'],
    ['실버 케어와 두뇌 기억력 훈련을 돕습니다.', '가드레일 금지어(실버)'],
  ];
  for (const [sample, expectedTag] of cases) {
    const hits = scanBanned(sample, 'sample.md');
    assert.ok(
      hits.some((h) => h.includes(expectedTag)),
      `누락된 차단(${expectedTag}) -> ${hits.join('; ')}`,
    );
  }
});

test('그래픽 전용 추가 가드레일은 개발 스펙 용어·특정 날짜·미출시 기능·발신자 표기를 차단한다', () => {
  const sample = [
    '7:1+ 고대비 한지 화면',
    '오늘 · 12월 25일',
    '엄마의 목소리 답장',
    '보낸 이 · 큰딸',
  ].join('\n');
  const hits = scanBanned(sample, 'render.py', GRAPHICS_EXTRA_BANNED_PATTERNS);
  assert.equal(hits.length, 4, `기대 4건, 실제 ${hits.length}: ${hits.join('; ')}`);
});

test('글자 수 초과·치수 불일치·금지어 주입·미사용 PNG 잔존 시 runChecks 실패 반환', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-dday-kit-test-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'docs/release/store-graphics'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'app/env'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'site/join'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'site/img'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'site/js'), { recursive: true });

    fs.writeFileSync(
      path.join(tmpDir, 'site/join/index.html'),
      [
        `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self';">`,
        '<meta property="og:type" content="website">',
        '<meta property="og:title" content="테스트">',
        '<meta property="og:description" content="설명">',
        '<meta property="og:image" content="https://gahwamansa.com/img/og-join.png">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<img src="../img/parent-preview.png" alt="미리보기">',
        '<script src="../js/recruit-utm.js" defer></script>',
        '<script src="../js/join-preview.js" defer></script>',
      ].join('\n'),
    );
    fs.writeFileSync(path.join(tmpDir, 'site/js/recruit-utm.js'), '/* safe */\n');
    fs.writeFileSync(path.join(tmpDir, 'site/js/join-preview.js'), '/* safe */\n');
    for (const spec of EXPECTED_JOIN_IMAGES) {
      fs.writeFileSync(path.join(tmpDir, spec.rel), makeMinimalPng(spec.width, spec.height));
    }

    fs.writeFileSync(
      path.join(tmpDir, 'docs/release/FAMILY-TODAY-APK-GUIDE.md'),
      'API_MODE=fake eigocuecmaapxnmhttwj voicePhotoLetters scripts/build-staging.sh ParentSettings.tsx ChildAppInfo.tsx Q1 Q10\n',
    );
    fs.writeFileSync(
      path.join(tmpDir, 'docs/release/PLAY-DDAY-10MIN-CLOSED-TEST-KIT.md'),
      [
        '<!-- play:title:start -->',
        '```',
        '가'.repeat(35),
        '```',
        '<!-- play:title:end -->',
        '<!-- play:short-desc:start -->',
        '```',
        '매일 하루 3분 카톡 3초 연결 효도 앱',
        '```',
        '<!-- play:short-desc:end -->',
        '<!-- play:full-desc:start -->',
        '```',
        '치매 예방 설명',
        '```',
        '<!-- play:full-desc:end -->',
        '<!-- play:release-notes:start -->',
        '```',
        '출시 노트',
        '```',
        '<!-- play:release-notes:end -->',
        '건강 기능 없음 RECORD_AUDIO Android System Photo Picker READ_MEDIA_IMAGES delete_my_account 31일 scripts/build-production.sh 0072 0073 0074',
      ].join('\n'),
    );
    fs.writeFileSync(
      path.join(tmpDir, 'scripts/render-play-store-graphics.py'),
      'AI가 만든 그림·실제 장소가 아니에요\n',
    );
    fs.writeFileSync(path.join(tmpDir, 'scripts/build-staging.sh'), '#!/usr/bin/env bash\n');
    fs.writeFileSync(
      path.join(tmpDir, 'app/env/staging.env'),
      'APP_ENV=staging\nAPI_MODE=real\nSUPABASE_PROJECT_REF=eigocuecmaapxnmhttwj\n',
    );

    for (const spec of EXPECTED_GRAPHICS) {
      const w = spec.file === 'feature-graphic-1024x500.png' ? 800 : spec.width;
      const h = spec.file === 'feature-graphic-1024x500.png' ? 600 : spec.height;
      fs.writeFileSync(path.join(tmpDir, 'docs/release/store-graphics', spec.file), makeMinimalPng(w, h));
    }
    fs.writeFileSync(
      path.join(tmpDir, 'docs/release/store-graphics/phone-03-voice-reply-15s.png'),
      makeMinimalPng(1080, 1920),
    );

    const bad = runChecks(tmpDir);
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.some((e) => e.includes('글자 수 초과')));
    assert.ok(bad.errors.some((e) => e.includes('압박어(매일)')));
    assert.ok(bad.errors.some((e) => e.includes('미검증 시간 약속(하루 N)')));
    assert.ok(bad.errors.some((e) => e.includes('미검증 시간 약속(N초)')));
    assert.ok(bad.errors.some((e) => e.includes('가드레일 금지어(효도)')));
    assert.ok(bad.errors.some((e) => e.includes('금지어(치매)')));
    assert.ok(bad.errors.some((e) => e.includes('치수 불일치')));
    assert.ok(bad.errors.some((e) => e.includes('미사용 구버전 PNG 잔존')));

    const dims = readPngDimensions(path.join(tmpDir, 'docs/release/store-graphics/feature-graphic-1024x500.png'));
    assert.equal(dims.width, 800);
    assert.equal(dims.height, 600);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
