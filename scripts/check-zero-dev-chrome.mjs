#!/usr/bin/env node
// Zero-Developer-Chrome CI/QA 자동 스캐너 (12-27 스프린트 강화 Gate C 9종 금지 규칙).
// 사용법: node scripts/check-zero-dev-chrome.mjs [검사할_경로...]
// 인자 생략 시 app/src 및 docs/team/copy.ko.json 을 전수 검사한다.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ZERO_DEV_CHROME_RULES = [
  {id: 'DEV_WAVE', re: /\b(?:Wave\s*[0-9]+|Phase\s*B[0-9]+|RC[0-9]+|v3-slice)\b/i, msg: '내부 스프린트·릴리즈 코드명 노출 금지'},
  {id: 'DEV_AAA', re: /\b(?:AAA(?:\s*[0-9.]+:1)?|WCAG|fontScale)\b/, msg: '접근성 등급(AAA/WCAG/fontScale) 사용자 화면 노출 금지'},
  {id: 'DEV_SDK', re: /SDK\s*0줄/i, msg: '기술 구현 스펙(SDK 0줄) 노출 금지'},
  {id: 'DEV_STORE', re: /\b(?:supporterStore|voicePhotoLetters|conceptV3)\b/, msg: '내부 스토어·기능 플래그 식별자 노출 금지'},
  {id: 'DEV_STACK', re: /\b(?:ParentStack|ChildStack|DevMenuHost)\b/, msg: '내부 네비게이션 스택명 노출 금지'},
  {id: 'ELDER_NO_PAY', re: /광고[·・,\s]*결제창\s*0%/, msg: '어르신 홈 광고·결제창 문구 노출 금지'},
  {id: 'DEV_BADGE', re: /(?:^|[\s>"'`\[({])DEV(?:[\s<"'`\])}:]|$)/, msg: 'DEV 플로팅 배지 노출 금지'},
  {id: 'ENV_MISSING', re: /\[설정\s*필요\]/, msg: '미설정 환경 경고 배지([설정 필요]) 직접 노출 금지'},
  {id: 'STAGE_A_SPEC_COPY', re: /파일럿|프리뷰|무신호\s*예시|단일\s*통합\s*액자|댓글\s*갈등/, msg: '내부 기획·파일럿·예시 토글 문구 사용자 화면 노출 금지'},
];

const DEV_ONLY_FILE_RE = /\.test\.|\.spec\.|Dev(?:Bar|Menu|Panel)|StrokeDev/i;

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function extractUserFacingSegments(file, rawSrc) {
  const segs = [];
  if (file.endsWith('.json')) {
    rawSrc.split('\n').forEach((line, idx) => {
      if (/^\s*"_/.test(line)) {
        return; // _meta, _src, _status 개발 메모 키 제외
      }
      for (const m of line.matchAll(/:\s*"([^"]+)"/g)) {
        segs.push({line: idx + 1, text: m[1]});
      }
    });
    return segs;
  }

  const lines = stripComments(rawSrc).split('\n');
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (/^(?:import|export\s+(?:type|interface)|type\s+|interface\s+|declare\s+)/.test(trimmed)) {
      return;
    }
    if (/^\s*(?:testID|name|initialRouteName|screenOptions)\s*=/.test(trimmed)) {
      return;
    }

    // 1) 미인용 JSX 텍스트 (>DEV<, >Wave 5< 등)
    for (const m of line.matchAll(/>([^<>{}]+)</g)) {
      const txt = m[1].trim();
      if (txt) {
        segs.push({line: idx + 1, text: txt});
      }
    }
    // 2) 사용자 노출 문자열 프로퍼티
    for (const m of line.matchAll(
      /\b(?:label|title|text|subtitle|badge|message|accessibilityLabel|accessibilityHint|body|headerTitle)\s*[:=]\s*(?:["'`]([^"'`]+)["'`]|\{\s*["'`]([^"'`]+)["'`]\s*\})/g,
    )) {
      const txt = (m[1] || m[2] || '').trim();
      if (txt) {
        segs.push({line: idx + 1, text: txt});
      }
    }
  });
  return segs;
}

function walk(targetPath, files = []) {
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    files.push(targetPath);
    return files;
  }
  for (const entry of fs.readdirSync(targetPath, {withFileTypes: true})) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '__tests__' || entry.name === 'dev') {
      continue;
    }
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else if (/\.(tsx|ts|json|html|svg)$/.test(entry.name) && !DEV_ONLY_FILE_RE.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const rawArgs = process.argv.slice(2);
const targets =
  rawArgs.length > 0
    ? rawArgs.map(a => path.resolve(process.cwd(), a))
    : [path.join(ROOT, 'app/src'), path.join(ROOT, 'docs/team/copy.ko.json')];

const hits = [];
let scanned = 0;
for (const target of targets) {
  if (!fs.existsSync(target)) {
    console.error(`[GATE-C ERROR] 경로가 없습니다: ${target}`);
    process.exit(1);
  }
  for (const file of walk(target)) {
    scanned += 1;
    const raw = fs.readFileSync(file, 'utf8');
    for (const seg of extractUserFacingSegments(file, raw)) {
      for (const rule of ZERO_DEV_CHROME_RULES) {
        if (rule.re.test(seg.text)) {
          hits.push({
            file: path.relative(ROOT, file),
            line: seg.line,
            id: rule.id,
            msg: rule.msg,
            sample: seg.text.slice(0, 80),
          });
        }
      }
    }
  }
}

if (hits.length > 0) {
  console.error(`[GATE-C FAIL] Zero-Developer-Chrome 위반 ${hits.length}건 발견:`);
  for (const h of hits) {
    console.error(`  - ${h.file}:${h.line} [${h.id}] ${h.msg} | ${h.sample}`);
  }
  process.exit(1);
}
console.log(`[GATE-C PASS] Zero-Developer-Chrome 0건 확인 (${scanned} files scanned)`);
