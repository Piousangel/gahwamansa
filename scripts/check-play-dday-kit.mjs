#!/usr/bin/env node
// 가화만사성 D-Day 10분 비공개 테스트 턴키 키트 · RC APK 가이드 · 스토어 그래픽 7종 자동 검증 CLI.
// 순수 Node 표준 모듈만 사용(외부 의존성·네트워크·운영 DB 무접촉).
//
// 사용:
//   node scripts/check-play-dday-kit.mjs
//   node scripts/check-play-dday-kit.mjs --json

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANNED_WORDS as PREFLIGHT_BANNED_WORDS } from './day0-play-preflight.mjs';

const THIS_FILE = fs.realpathSync(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(path.dirname(THIS_FILE), '..');

export const PLAY_LIMITS = {
  title: { marker: 'play:title', label: 'Play 앱 이름', max: 30 },
  shortDesc: { marker: 'play:short-desc', label: 'Play 간단한 설명', max: 80 },
  fullDesc: { marker: 'play:full-desc', label: 'Play 자세한 설명', max: 4000 },
  releaseNotes: { marker: 'play:release-notes', label: 'Play 출시 노트', max: 500 },
};

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// day0-play-preflight.mjs의 guardrails 금지어 목록을 단일 원천으로 통합 + 압박어·미검증 시간 약속·앱 금지어 통합
export const CORE_BANNED_PATTERNS = [
  { label: '금지어(치매)', re: /치매/ },
  { label: '금지어(예방)', re: /예방/ },
  { label: '금지어(치료)', re: /치료/ },
  { label: '금지어(진단)', re: /진단/ },
  { label: '금지어(호전)', re: /호전/ },
  { label: '금지어(감시)', re: /감시/ },
  { label: '금지어(이상 감지)', re: /이상 ?감지/ },
  { label: '금지어(자동 결제)', re: /자동 ?결제/ },
  { label: '금지어(무료 체험)', re: /무료 ?체험/ },
  { label: '금지어(아직)', re: /아직/ },
  { label: '금지어(못했)', re: /못 ?했/ },
  { label: '금지어(미완료)', re: /미완료/ },
  { label: '금지어(일째)', re: /일째/ },
  { label: '금지어(틀렸)', re: /틀렸/ },
  { label: '판단어(취향·좋아하시·알아서·마음 가는)', re: /취향|좋아하시|알아서|마음 ?가는/ },
  { label: '압박어(매일)', re: /매일/ },
  { label: '미검증 시간 약속(하루 N)', re: /하루\s*\d/ },
  { label: '미검증 시간 약속(N초)', re: /\d+\s*초/ },
];

export const PREFLIGHT_BANNED_PATTERNS = PREFLIGHT_BANNED_WORDS.map((word) => ({
  label: `가드레일 금지어(${word})`,
  re: new RegExp(escapeRegExp(word)),
}));

export const BANNED_PATTERNS = [...CORE_BANNED_PATTERNS, ...PREFLIGHT_BANNED_PATTERNS];

export const GRAPHICS_EXTRA_BANNED_PATTERNS = [
  { label: '개발 스펙 용어(7:1·고대비)', re: /7\s*:\s*1|고대비|WCAG/i },
  { label: '특정 기념일 날짜(12월 25일)', re: /12월\s*25일/ },
  { label: 'v1 미출시 기능(목소리 답장)', re: /목소리\s*답장|눌러서\s*말하기/ },
  { label: '실제 앱 미존재 발신자 표기(보낸 이)', re: /보낸\s*이/ },
  { label: '스토어·자녀 화면 금지어(어르신)', re: /어르신/ },
];

export const EXPECTED_GRAPHICS = [
  { file: 'feature-graphic-1024x500.png', width: 1024, height: 500 },
  { file: 'phone-01-family-letter-home.png', width: 1080, height: 1920 },
  { file: 'phone-02-big-photo-read.png', width: 1080, height: 1920 },
  { file: 'phone-03-easy-choice.png', width: 1080, height: 1920 },
  { file: 'phone-04-child-album-home.png', width: 1080, height: 1920 },
  { file: 'phone-05-weekly-album-share.png', width: 1080, height: 1920 },
  { file: 'phone-06-easy-connect-privacy.png', width: 1080, height: 1920 },
];

export const EXPECTED_JOIN_IMAGES = [
  { rel: 'site/img/og-join.png', width: 1200, height: 630 },
  { rel: 'site/img/parent-preview.png', width: 600, height: 1066 },
];

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const EMOJI_RE = /\p{Extended_Pictographic}/u;

export function extractMarkedBlock(markdown, marker) {
  const startTag = `<!-- ${marker}:start -->`;
  const endTag = `<!-- ${marker}:end -->`;
  const startIdx = markdown.indexOf(startTag);
  const endIdx = markdown.indexOf(endTag);
  if (startIdx < 0 || endIdx < 0 || endIdx <= startIdx) {
    return null;
  }
  const inner = markdown.slice(startIdx + startTag.length, endIdx).trim();
  const fenceMatch = inner.match(/^```[^\n]*\n([\s\S]*?)\n```$/);
  return fenceMatch ? fenceMatch[1].trim() : inner;
}

export function charLen(str) {
  return [...str].length;
}

export function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('유효한 PNG 시그니처가 아닙니다');
  }
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') {
    throw new Error('PNG IHDR 청크가 첫 청크에 없습니다');
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, bytes: buf.length };
}

export function scanBanned(content, relPath, extraPatterns = []) {
  const hits = [];
  const patterns = [...BANNED_PATTERNS, ...extraPatterns];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const { label, re } of patterns) {
      if (re.test(line)) {
        hits.push(`${relPath}:${i + 1} ${label}: ${line.trim().slice(0, 80)}`);
      }
    }
  }
  return hits;
}

export function runChecks(root = DEFAULT_ROOT) {
  const errors = [];
  const summary = {
    playLengths: {},
    bannedHits: 0,
    graphics: [],
  };

  const apkGuideRel = 'docs/release/FAMILY-TODAY-APK-GUIDE.md';
  const playKitRel = 'docs/release/PLAY-DDAY-10MIN-CLOSED-TEST-KIT.md';
  const renderScriptRel = 'scripts/render-play-store-graphics.py';
  const joinHtmlRel = 'site/join/index.html';
  const recruitUtmRel = 'site/js/recruit-utm.js';
  const joinPreviewRel = 'site/js/join-preview.js';

  const requiredFiles = [
    apkGuideRel,
    playKitRel,
    renderScriptRel,
    joinHtmlRel,
    recruitUtmRel,
    joinPreviewRel,
    'scripts/build-staging.sh',
    'app/env/staging.env',
  ];

  for (const rel of requiredFiles) {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) {
      errors.push(`필수 파일 누락: ${rel}`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors, summary };
  }

  const apkGuide = fs.readFileSync(path.join(root, apkGuideRel), 'utf8');
  const playKit = fs.readFileSync(path.join(root, playKitRel), 'utf8');
  const renderScript = fs.readFileSync(path.join(root, renderScriptRel), 'utf8');
  const joinHtml = fs.readFileSync(path.join(root, joinHtmlRel), 'utf8');
  const recruitUtm = fs.readFileSync(path.join(root, recruitUtmRel), 'utf8');
  const joinPreview = fs.readFileSync(path.join(root, joinPreviewRel), 'utf8');
  const stagingEnv = fs.readFileSync(path.join(root, 'app/env/staging.env'), 'utf8');

  // 1. Play Store 글자 수 상한 검증
  const playBlocks = {};
  for (const [key, cfg] of Object.entries(PLAY_LIMITS)) {
    const block = extractMarkedBlock(playKit, cfg.marker);
    if (!block) {
      errors.push(`${playKitRel}: 마커 블록 누락 (${cfg.marker})`);
      continue;
    }
    const len = charLen(block);
    summary.playLengths[key] = { chars: len, max: cfg.max };
    playBlocks[key] = block;
    if (len === 0) {
      errors.push(`${cfg.label} 블록이 비어 있습니다`);
    } else if (len > cfg.max) {
      errors.push(`${cfg.label} 글자 수 초과: ${len}자 (상한 ${cfg.max}자)`);
    }
    if (/어르신/.test(block)) {
      errors.push(`${cfg.label} 스토어 문구에 '어르신' 단어가 포함되어 있습니다`);
    }
  }

  // 2. 핵심 문서·스크립트·/join 보이는 문구 및 OG 메타 전수 통합 금지어 0건 검증
  const joinVisibleAndMeta = [
    joinHtml
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<style[\s\S]*?<\/style>/g, '')
      .replace(/<script[\s\S]*?<\/script>/g, '')
      .replace(/<[^>]+>/g, '\n'),
    ...[...joinHtml.matchAll(/<meta\b[^>]*\bcontent="([^"]*)"/gi)].map((m) => m[1]),
  ].join('\n');

  for (const [rel, text, extra] of [
    [apkGuideRel, apkGuide, []],
    [playKitRel, playKit, []],
    [renderScriptRel, renderScript, GRAPHICS_EXTRA_BANNED_PATTERNS],
    [joinHtmlRel, joinVisibleAndMeta, []],
    [joinPreviewRel, joinPreview, []],
  ]) {
    const hits = scanBanned(text, rel, extra);
    summary.bannedHits += hits.length;
    errors.push(...hits);
  }

  // 2-1. /join OG 메타·실앱 미리보기·CSP script-src 'self'·자체 무쿠키 UTM 스크립트 검증
  const joinRequiredSnippets = [
    'script-src \'self\'',
    'property="og:type" content="website"',
    'property="og:title"',
    'property="og:description"',
    'property="og:image" content="https://gahwamansa.com/img/og-join.png"',
    'property="og:image:width" content="1200"',
    'property="og:image:height" content="630"',
    'name="twitter:card" content="summary_large_image"',
    'src="../img/parent-preview.png"',
    '<script src="../js/recruit-utm.js" defer></script>',
    '<script src="../js/join-preview.js" defer></script>',
  ];
  for (const snippet of joinRequiredSnippets) {
    if (!joinHtml.includes(snippet)) {
      errors.push(`${joinHtmlRel}: 필수 항목 누락 -> ${snippet}`);
    }
  }
  for (const [relJs, srcJs] of [
    [recruitUtmRel, recruitUtm],
    [joinPreviewRel, joinPreview],
  ]) {
    const jsForbidden = srcJs.match(/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage)\b|new\s+Image\b|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new\s+Function/gi) || [];
    if (jsForbidden.length > 0) {
      errors.push(`${relJs}: 금지 API 검출 -> ${jsForbidden.join(', ')}`);
    }
  }

  // 3. 스토어 그래픽 스크립트 추가 안전 검증 (이모지 0건, AI 고지 포함)
  if (EMOJI_RE.test(renderScript)) {
    errors.push(`${renderScriptRel}: 두부 방지를 위해 이모지 문자를 사용할 수 없습니다`);
  }
  if (!renderScript.includes('AI가 만든 그림·실제 장소가 아니에요')) {
    errors.push(`${renderScriptRel}: 필수 AI 그림 고지 문구가 누락되었습니다`);
  }

  // 4. 필수 섹션·안전 경계·마이그레이션 최신화 포함 여부 확인
  const playKitRequiredSnippets = [
    '건강 기능 없음',
    'RECORD_AUDIO',
    'Android System Photo Picker',
    'READ_MEDIA_IMAGES',
    'delete_my_account',
    '31일',
    'scripts/build-production.sh',
    '0072',
    '0073',
    '0074',
  ];
  for (const snippet of playKitRequiredSnippets) {
    if (!playKit.includes(snippet)) {
      errors.push(`${playKitRel}: 필수 항목 누락 -> ${snippet}`);
    }
  }

  const apkGuideRequiredSnippets = [
    'API_MODE=fake',
    'eigocuecmaapxnmhttwj',
    'voicePhotoLetters',
    'scripts/build-staging.sh',
    'ParentSettings.tsx',
    'ChildAppInfo.tsx',
    'Q1',
    'Q10',
  ];
  for (const snippet of apkGuideRequiredSnippets) {
    if (!apkGuide.includes(snippet)) {
      errors.push(`${apkGuideRel}: 필수 항목 누락 -> ${snippet}`);
    }
  }

  // 5. staging.env 원복 상태(API_MODE=real) 확인
  if (!/^API_MODE=real$/m.test(stagingEnv)) {
    errors.push('app/env/staging.env: API_MODE=real 상태여야 합니다(오프라인 데모 빌드 후 원복 누락 주의)');
  }
  if (!/^SUPABASE_PROJECT_REF=eigocuecmaapxnmhttwj$/m.test(stagingEnv)) {
    errors.push('app/env/staging.env: SUPABASE_PROJECT_REF=eigocuecmaapxnmhttwj 확인 실패');
  }

  // 6. 스토어 그래픽 7장 존재 및 정확 치수 검증 (+ 구버전 미사용 파일 잔존 차단)
  const graphicsDir = path.join(root, 'docs/release/store-graphics');
  const expectedNames = new Set(EXPECTED_GRAPHICS.map((g) => g.file));
  if (fs.existsSync(graphicsDir)) {
    for (const entry of fs.readdirSync(graphicsDir)) {
      if (entry.endsWith('.png') && !expectedNames.has(entry)) {
        errors.push(`미사용 구버전 PNG 잔존: docs/release/store-graphics/${entry}`);
      }
    }
  }
  for (const spec of EXPECTED_GRAPHICS) {
    const filePath = path.join(graphicsDir, spec.file);
    if (!fs.existsSync(filePath)) {
      errors.push(`스토어 그래픽 누락: docs/release/store-graphics/${spec.file}`);
      continue;
    }
    try {
      const dims = readPngDimensions(filePath);
      summary.graphics.push({
        file: spec.file,
        width: dims.width,
        height: dims.height,
        bytes: dims.bytes,
      });
      if (dims.width !== spec.width || dims.height !== spec.height) {
        errors.push(
          `스토어 그래픽 치수 불일치: ${spec.file} (${dims.width}x${dims.height}, 기대 ${spec.width}x${spec.height})`,
        );
      }
      if (dims.bytes < 10_000) {
        errors.push(`스토어 그래픽 파일 크기가 비정상적으로 작습니다: ${spec.file} (${dims.bytes} bytes)`);
      }
    } catch (err) {
      errors.push(`스토어 그래픽 손상(${spec.file}): ${err.message}`);
    }
  }

  // 7. /join OG 이미지(1200x630) 및 첫 화면 미리보기(600x1066) 치수 검증
  summary.joinImages = [];
  for (const spec of EXPECTED_JOIN_IMAGES) {
    const filePath = path.join(root, spec.rel);
    if (!fs.existsSync(filePath)) {
      errors.push(`/join 이미지 누락: ${spec.rel}`);
      continue;
    }
    try {
      const dims = readPngDimensions(filePath);
      summary.joinImages.push({ file: spec.rel, width: dims.width, height: dims.height, bytes: dims.bytes });
      if (dims.width !== spec.width || dims.height !== spec.height) {
        errors.push(`/join 이미지 치수 불일치: ${spec.rel} (${dims.width}x${dims.height}, 기대 ${spec.width}x${spec.height})`);
      }
      if (dims.bytes < 10_000) {
        errors.push(`/join 이미지 파일 크기가 비정상적으로 작습니다: ${spec.rel} (${dims.bytes} bytes)`);
      }
    } catch (err) {
      errors.push(`/join 이미지 손상(${spec.rel}): ${err.message}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    summary,
  };
}

function main() {
  const asJson = process.argv.includes('--json');
  const result = runChecks(DEFAULT_ROOT);
  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const { playLengths, bannedHits, graphics, joinImages = [] } = result.summary;
    console.log('=== 가화만사성 Play D-Day 10분 턴키 키트 검증 ===');
    for (const [k, cfg] of Object.entries(PLAY_LIMITS)) {
      const info = playLengths[k];
      if (info) {
        console.log(`- ${cfg.label}: ${info.chars} / ${info.max}자`);
      }
    }
    console.log(`- 통합 금지어 검출: ${bannedHits}건`);
    console.log(`- 스토어 그래픽 검증: ${graphics.length} / ${EXPECTED_GRAPHICS.length}장`);
    for (const g of graphics) {
      console.log(`  · ${g.file}: ${g.width}x${g.height} (${g.bytes} bytes)`);
    }
    console.log(`- /join 이미지 검증: ${joinImages.length} / ${EXPECTED_JOIN_IMAGES.length}장`);
    for (const j of joinImages) {
      console.log(`  · ${j.file}: ${j.width}x${j.height} (${j.bytes} bytes)`);
    }
    if (result.ok) {
      console.log('PASS: 모든 글자 수 상한 · 통합 금지어 0건 · 7장 치수 검증 통과');
    } else {
      console.error('FAIL:');
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
    }
  }
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === THIS_FILE) {
  main();
}
