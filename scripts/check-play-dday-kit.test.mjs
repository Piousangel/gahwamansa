import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_ROOT,
  EXPECTED_GRAPHICS,
  charLen,
  extractMarkedBlock,
  readPngDimensions,
  runChecks,
  scanBanned,
} from './check-play-dday-kit.mjs';

function makeMinimalPng(width, height) {
  // 최소 유효 PNG 헤더 + 10KB 이상 패딩으로 치수 검사 테스트 픽스처 생성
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
  assert.ok(res.summary.playLengths.title.chars <= 30);
  assert.ok(res.summary.playLengths.shortDesc.chars <= 80);
  assert.ok(res.summary.playLengths.fullDesc.chars <= 4000);
  assert.ok(res.summary.playLengths.releaseNotes.chars <= 500);
});

test('extractMarkedBlock 및 charLen 정확 동작', () => {
  const md = '<!-- play:title:start -->\n```\n가화만사성\n```\n<!-- play:title:end -->';
  const val = extractMarkedBlock(md, 'play:title');
  assert.equal(val, '가화만사성');
  assert.equal(charLen(val), 5);
});

test('scanBanned는 의료 단정어·죄책감·스트릭 금지어를 정확히 검출한다', () => {
  const sample = [
    '안전한 문장입니다.',
    '치매 예방에 좋습니다.',
    '아직 안 하셨나요? 3일째입니다.',
    '틀렸어요. 미완료 상태입니다.',
  ].join('\n');
  const hits = scanBanned(sample, 'sample.md');
  assert.ok(hits.length >= 6, `검출 개수 부족: ${hits.length}`);
});

test('글자 수 초과·치수 불일치·금지어 주입 시 runChecks 실패 반환', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-dday-kit-test-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'docs/release/store-graphics'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'app/env'), { recursive: true });

    fs.writeFileSync(
      path.join(tmpDir, 'docs/release/FAMILY-TODAY-APK-GUIDE.md'),
      'API_MODE=fake eigocuecmaapxnmhttwj voicePhotoLetters scripts/build-staging.sh Q1 Q10\n',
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
        '짧은 설명',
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
        '건강 기능 없음 RECORD_AUDIO Android System Photo Picker READ_MEDIA_IMAGES delete_my_account 31일 scripts/build-production.sh',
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

    // 의도적으로 잘못된 치수(800x600) 생성
    for (const spec of EXPECTED_GRAPHICS) {
      const w = spec.file === 'feature-graphic-1024x500.png' ? 800 : spec.width;
      const h = spec.file === 'feature-graphic-1024x500.png' ? 600 : spec.height;
      fs.writeFileSync(path.join(tmpDir, 'docs/release/store-graphics', spec.file), makeMinimalPng(w, h));
    }

    const bad = runChecks(tmpDir);
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.some((e) => e.includes('글자 수 초과')));
    assert.ok(bad.errors.some((e) => e.includes('금지어(치매)')));
    assert.ok(bad.errors.some((e) => e.includes('치수 불일치')));

    const dims = readPngDimensions(path.join(tmpDir, 'docs/release/store-graphics/feature-graphic-1024x500.png'));
    assert.equal(dims.width, 800);
    assert.equal(dims.height, 600);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
