#!/usr/bin/env node
// Play 승인 당일 Day-0 발사 프리플라이트 검증 CLI (순수 Node, 외부 의존성·네트워크·운영 DB 무접촉).
//
// 사용:
//   node scripts/day0-play-preflight.mjs                              # 기본 점검 모드(check): 저장소 불변식 검증 + 미입력 실값 목록 보고(불변식 통과 시 exit 0)
//   node scripts/day0-play-preflight.mjs --target launch \
//     --values-file /path/values.json \
//     --play-testing-url https://play.google.com/apps/testing/com.bumojasik.app
//   node scripts/day0-play-preflight.mjs --json                       # JSON 리포트 출력
//
// 검증 범위:
//   1) copy_sync: docs/team/copy.ko.json === app/src/copy/copy.ko.json (유효 JSON·바이트 일치)
//   2) remote_checks_sync: supabase/ops/remote-checks.sql 마이그레이션 하한 === supabase/migrations 최신 번호 + 핵심 보안 불변식
//   3) external_tester_kit: 2026-12-21-external-tester-kit.md 9개 ext:* 블록 존재·금지어·치매 단정·유료 대행 차단·필수 법적 고지·자리표시 검증
//   4) join_source_guardrails: site/join/index.html 외부 자원/스크립트 차단·금지어·법적 고지·시니어 200%/WCAG AAA/랜드마크 정적 불변식
//   5) public_web_pages_guardrails: 전체 공개 웹(privacy/terms/delete-account/c/join/style.css) 외부 자원·CSP·금지어(치매 단정 0)·WCAG AAA·200% rem·48px 터치·랜드마크·상호 링크 정적 검증
//   6) values_validation: 값 파일 형식(render-site.mjs 규칙)·이메일·Play 비공개 테스트 링크·설문 링크·금지어/치매/유료대행 주입 차단
//   7) site_render_simulation: 임시 /tmp 폴더에 사이트 렌더 시뮬레이션 후 즉시 삭제, 미치환 {...}·렌더 후 금지어·고지·/c HOST 치환·상호 링크 유지 검증
//   8) day0_launch_readiness: Day-0 필수 실값 충족 여부 + external-tester-kit 치환 시뮬레이션(잔존 자리표시·금지어·PII 차단)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyInviteConfig, fillPlaceholders, render, validateValues, PLACEHOLDER_KEYS } from './render-site.mjs';

const THIS_FILE = fs.realpathSync(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(path.dirname(THIS_FILE), '..');

// guardrails.md §1 (site/join/page.test.js · app/__tests__/externalTesterKit.test.ts 와 동일 기준)
export const BANNED_WORDS = [
  '효도', '불효', '후회하기 전에', '안부', '안심', '실시간', '지켜', '했는지 확인', '소식 없음', '연속',
  '치매', '두뇌', '뇌 건강', '인지 기능', '기억력', '노인', '깜빡', '잘하셨어요', '숙제', '귀여워',
  '무조건', '평생', '1위', '효과 보장', '돌봄', '실버', '케어',
];

export const MEDICAL_AND_FORBIDDEN_CHANNEL_PATTERNS = [
  { label: '치매·치료·예방 단정 표현', re: /치매|치료|예방/ },
  { label: '금지 채널·유료 테스터 대행', re: /클리앙|유료\s*대행|크몽/ },
];

export const KIT_EXTRA_BANNED_PATTERNS = [
  { label: '앱 공통 금지어(아직)', re: /아직/ },
  { label: '앱 공통 금지어(못했)', re: /못 ?했/ },
  { label: '앱 공통 금지어(미완료)', re: /미완료/ },
  { label: '앱 공통 금지어(N일째)', re: /\d+일째/ },
  { label: '앱 공통 금지어(틀렸)', re: /틀렸/ },
  { label: '판단어', re: /취향|좋아하시|알아서|마음 ?가는/ },
  { label: '미검증 시간 약속(하루 N)', re: /하루\s*\d/ },
  { label: '미검증 시간 약속(하루 몇 분)', re: /하루\s*몇\s*분/ },
];

export const KIT_BLOCK_NAMES = [
  'ext:cafe-dm',
  'ext:community-post',
  'ext:exchange-post',
  'ext:exchange-reply',
  'ext:cross-team-optin',
  'ext:solo-mail',
  'ext:checkin-d3',
  'ext:survey-d7',
  'ext:survey-d14',
];

const KIT_REQUIRED_PLACEHOLDERS = {
  'ext:cafe-dm': ['{카페 이름}', '{모집 페이지 링크}', '{문의 메일}'],
  'ext:community-post': ['{모집 페이지 링크}', '{문의 메일}'],
  'ext:exchange-post': ['{모집 페이지 링크}', '{문의 메일}'],
  'ext:exchange-reply': ['{상대 앱 이름}', '{테스트 참여 링크}'],
  'ext:cross-team-optin': ['{모집 페이지 링크}', '{문의 메일}'],
  'ext:solo-mail': ['{테스트 참여 링크}', '{문의 메일}'],
  'ext:checkin-d3': ['{테스트 참여 링크}', '{문의 메일}'],
  'ext:survey-d7': ['{수정 요약}', '{중간 설문 링크}', '{문의 메일}'],
  'ext:survey-d14': ['{종료 설문 링크}', '{문의 메일}'],
};

const LEGAL_PAGES = [
  ['privacy.html', 'index.html'],
  ['terms.html', 'terms.html'],
  ['delete-account.html', 'delete-account.html'],
];

const SKIP_HTML_RE = /<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g;
const PLACEHOLDER_RE = /\{[^{}]*\}/g;
const PLACEHOLDER_TEST_RE = /\{[^{}]*\}/;
const HTTPS_URL_RE = /^https:\/\/[^\s"'<>{}]+$/;
const EMAIL_RE = /^[^\s@<>"{}]+@[^\s@<>"{}]+\.[^\s@<>"{}]+$/;
const PLAY_TESTING_URL_RE = /^https:\/\/play\.google\.com\/apps\/testing\/([A-Za-z0-9._-]+)(?:[/?#][^\s"'<>{}]*)?$/;
const PHONE_PII_RE = /010[-\s]?\d{3,4}[-\s]?\d{4}/;
const KIT_ALLOWED_URL_RE = /(?:https?:\/\/)?support\.google\.com\/policies\/troubleshooter\/2990837/gi;
const KIT_RAW_FORBIDDEN_PATTERNS = [
  { label: '개인 휴대전화 번호 패턴(010-...)', re: PHONE_PII_RE },
  { label: '하드코딩 이메일 주소({문의 메일} 사용 필요)', re: /[\w.+-]+@[\w-]+\.[\w.-]+/ },
  { label: '하드코딩 URL(https?:// — 자리표시 사용 필요)', re: /https?:\/\//i },
  { label: '스킴 없는 하드코딩 도메인/단축 URL', re: /\b(?:[a-z0-9-]+\.)+(?:com|kr|net|org|gle|ly|me|io|app|co|gg)\b/i },
  { label: '하드코딩 Google 설문 URL', re: /docs\.google\.com\/forms/i },
];

const JOIN_EXTERNAL_TAG_RE = /<(?!a[\s>])[a-z][^>]*?\b(?:src|srcset|href|action|poster|data|formaction)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]*/gi;
const JOIN_EXTERNAL_CSS_RE = /@import|url\(\s*["']?\s*(?:https?:)?\/\//gi;
const JOIN_SCRIPT_RE = /<script\b|http-equiv\s*=\s*["']?\s*refresh|\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b|new\s+Image\b/gi;
const INVITE_NETWORK_RE = /http-equiv\s*=\s*["']?\s*refresh|\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b|new\s+Image\b/gi;
const META_CSP_FORBIDDEN_DIRECTIVE_RE = /\b(frame-ancestors|report-uri|sandbox)\b/i;

// 법률 문서(방침·약관)에서 법적 고지·면책을 위해 허용된 정확한 부정 문장(긍정 효능·감시 표현 및 '치매' 언급은 전면 금지)
const LEGAL_ALLOWED_DISCLAIMER_CLAUSES = [
  '이 앱은 의료기기가 아니며 질병을 진단하거나 치료하지 않습니다.',
  '서비스는 의료기기가 아니며, 질병을 예방, 진단, 치료하거나 인지 기능을 검사·개선한다고 약속하지 않습니다.',
  '서비스는 부모님의 안부나 안전을 확인하는 서비스가 아닙니다.',
  '요청을 제대로 처리했는지 확인하고',
];

const LEGAL_REQUIRED_LINKS = {
  'index.html': ['terms.html', 'delete-account.html'],
  'terms.html': ['index.html', 'delete-account.html'],
  'delete-account.html': ['index.html', 'terms.html'],
};

const PUBLISHED_STATIC_FILES = new Set([
  'index.html',
  'privacy.html',
  'privacy/index.html',
  'terms.html',
  'terms/index.html',
  'refund.html',
  'refund/index.html',
  'shipping.html',
  'shipping/index.html',
  'business.html',
  'business/index.html',
  'delete-account.html',
  '404.html',
  'style.css',
  'c/index.html',
  'c/platform.js',
  'join/index.html',
  'join/join-staging.js',
  'v/index.html',
  'v/voice-card-core.js',
  'v/voice-card-ui.js',
  'img/og-join.png',
  'img/parent-preview.png',
  'img/step1-nostalgia-day01.jpg',
  'js/recruit-utm.js',
  'js/join-preview.js',
]);

function stripAllowedLegalDisclaimers(text) {
  let out = text;
  for (const clause of LEGAL_ALLOWED_DISCLAIMER_CLAUSES) {
    out = out.split(clause).join(' ');
  }
  return out;
}

function extractCssTokens(block) {
  return Object.fromEntries(
    [...block.matchAll(/--([a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]),
  );
}

function checkRelativeLinks(pagePath, html, knownFiles) {
  const errors = [];
  const dir = path.posix.dirname(pagePath);
  for (const m of html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)) {
    const rawHref = m[1].trim();
    if (
      !rawHref ||
      rawHref.startsWith('#') ||
      rawHref.startsWith('mailto:') ||
      rawHref.startsWith('https://') ||
      rawHref.startsWith('http://') ||
      rawHref.startsWith('intent:') ||
      PLACEHOLDER_TEST_RE.test(rawHref)
    ) {
      continue;
    }
    const cleanHref = rawHref.split('#')[0].split('?')[0];
    if (!cleanHref) continue;
    let resolved = path.posix.normalize(path.posix.join(dir === '.' ? '' : dir, cleanHref));
    if (resolved.endsWith('/') || resolved === '' || resolved === '.') {
      resolved = path.posix.join(resolved === '.' ? '' : resolved, 'index.html');
    }
    if (resolved.startsWith('../')) {
      errors.push(`${pagePath}: 루트 밖 상대 링크 '${rawHref}'`);
      continue;
    }
    if (!knownFiles.has(resolved)) {
      errors.push(`${pagePath}: 깨진 상대 링크 '${rawHref}' -> '${resolved}'`);
    }
  }
  return errors;
}

function extractMetaDescriptions(html) {
  const out = [];
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\bname\s*=\s*(?:"description"|'description'|description(?=\s|>))/i.test(tag)) continue;
    const cm = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (cm) out.push(cm[1] ?? cm[2] ?? '');
  }
  return out;
}

function checkMetaCsp(html, label) {
  const errors = [];
  const stripped = html.replace(SKIP_HTML_RE, '');
  const policies = [];
  for (const m of stripped.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\bhttp-equiv\s*=\s*(?:"Content-Security-Policy"|'Content-Security-Policy'|Content-Security-Policy(?=\s|>))/i.test(tag)) {
      continue;
    }
    const cm = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (cm) policies.push(cm[1] ?? cm[2] ?? '');
  }
  if (policies.length === 0) {
    errors.push(`${label}: Content-Security-Policy 메타 태그 누락`);
    return errors;
  }
  for (const policy of policies) {
    if (!/(?:^|;)\s*default-src\s+'none'\s*(?:;|$)/.test(policy)) {
      errors.push(`${label}: Content-Security-Policy에 default-src 'none' 누락`);
    }
    const forbidden = policy.match(META_CSP_FORBIDDEN_DIRECTIVE_RE);
    if (forbidden) {
      errors.push(`${label}: <meta> CSP에서 지원되지 않는 금지 지시어(${forbidden[1]}) 포함`);
    }
  }
  return errors;
}

function visibleHtmlText(html) {
  const stripped = html.replace(SKIP_HTML_RE, '');
  const metaDescs = extractMetaDescriptions(stripped).join(' ');
  const bodyText = stripped.replace(/<[^>]+>/g, ' ');
  return `${metaDescs} ${bodyText}`;
}

function scanBanned(text, { includeKitExtra = false } = {}) {
  const hits = [];
  for (const w of BANNED_WORDS) {
    if (text.includes(w)) hits.push(`금지어 '${w}'`);
  }
  for (const { label, re } of MEDICAL_AND_FORBIDDEN_CHANNEL_PATTERNS) {
    if (re.test(text)) hits.push(label);
  }
  if (includeKitExtra) {
    for (const { label, re } of KIT_EXTRA_BANNED_PATTERNS) {
      if (re.test(text)) hits.push(label);
    }
  }
  return hits;
}

export function contrastRatio(hexA, hexB) {
  const toLum = (hex) => {
    const clean = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => {
      const s = parseInt(clean.slice(i, i + 2), 16) / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = toLum(hexA);
  const l2 = toLum(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function stripSqlComments(sql) {
  return sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractKitBlocks(md) {
  const blocks = {};
  const errors = [];
  for (const name of KIT_BLOCK_NAMES) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<!-- ${escaped}:start -->\\s*\`\`\`\\n([\\s\\S]*?)\\n\`\`\`\\s*<!-- ${escaped}:end -->`, 'g');
    const matches = [...md.matchAll(re)];
    if (matches.length !== 1) {
      errors.push(`블록 '${name}' 개수가 1이 아님(${matches.length}건)`);
      continue;
    }
    const body = matches[0][1].trim();
    if (body.length <= 80) {
      errors.push(`블록 '${name}' 본문이 너무 짧음(${body.length}자)`);
    }
    blocks[name] = body;
  }
  return { blocks, errors };
}

function placeholderToKey(placeholder) {
  const inner = placeholder.slice(1, -1).trim();
  const hit = PLACEHOLDER_KEYS.find(([prefix]) => inner.startsWith(prefix));
  return hit ? hit[1] : null;
}

function checkCopySync(rootDir) {
  const srcPath = path.join(rootDir, 'docs/team/copy.ko.json');
  const dstPath = path.join(rootDir, 'app/src/copy/copy.ko.json');
  const errors = [];
  if (!fs.existsSync(srcPath)) errors.push('원본 없음: docs/team/copy.ko.json');
  if (!fs.existsSync(dstPath)) errors.push('사본 없음: app/src/copy/copy.ko.json');
  if (errors.length === 0) {
    const srcBuf = fs.readFileSync(srcPath);
    const dstBuf = fs.readFileSync(dstPath);
    try {
      JSON.parse(srcBuf.toString('utf8'));
    } catch (e) {
      errors.push(`원본 JSON 파싱 오류: ${e.message}`);
    }
    try {
      JSON.parse(dstBuf.toString('utf8'));
    } catch (e) {
      errors.push(`사본 JSON 파싱 오류: ${e.message}`);
    }
    if (Buffer.compare(srcBuf, dstBuf) !== 0) {
      errors.push('docs/team/copy.ko.json 과 app/src/copy/copy.ko.json 이 다름 (bash scripts/sync-copy.sh 실행 필요)');
    }
  }
  return {
    id: 'copy_sync',
    title: '문구 원본↔앱 사본 동기화(sync-copy)',
    status: errors.length === 0 ? 'pass' : 'fail',
    summary: errors.length === 0 ? 'docs/team/copy.ko.json === app/src/copy/copy.ko.json 일치' : errors[0],
    details: { errors },
  };
}

function checkRemoteChecksSync(rootDir) {
  const migrationsDir = path.join(rootDir, 'supabase/migrations');
  const remoteChecksPath = path.join(rootDir, 'supabase/ops/remote-checks.sql');
  const errors = [];
  let latestMigration = null;
  let remoteChecksVersion = null;

  if (!fs.existsSync(migrationsDir)) {
    errors.push('supabase/migrations 폴더 없음');
  } else {
    const files = fs.readdirSync(migrationsDir).filter((n) => /^\d+_.*\.sql$/.test(n)).sort();
    if (files.length === 0) {
      errors.push('supabase/migrations 에 마이그레이션 SQL 없음');
    } else {
      latestMigration = files[files.length - 1].match(/^(\d+)_/)[1];
    }
  }

  if (!fs.existsSync(remoteChecksPath)) {
    errors.push('supabase/ops/remote-checks.sql 없음');
  } else {
    const sql = stripSqlComments(fs.readFileSync(remoteChecksPath, 'utf8'));
    const m = sql.match(/max\(version\)\s*>=\s*'(\d+)'/);
    if (!m) {
      errors.push('remote-checks.sql 에서 max(version) >= 하한을 찾지 못함');
    } else {
      remoteChecksVersion = m[1];
      if (latestMigration && remoteChecksVersion !== latestMigration) {
        errors.push(`remote-checks.sql 마이그레이션 하한(${remoteChecksVersion}) != 최신 마이그레이션(${latestMigration})`);
      }
    }
    if (!/has_column_privilege\(r\.role,\s*'public\.content_questions',\s*col\.name,\s*'select'\)/.test(sql)) {
      errors.push('remote-checks.sql 에 0065 care 열 직접 읽기 차단 점검 누락');
    }
    if (!/has_table_privilege\(r\.role,\s*'public\.answers',\s*pr\.priv\)/.test(sql)) {
      errors.push('remote-checks.sql 에 0072 answers 직접 쓰기 차단 점검 누락');
    }
    const withoutStrings = sql.replace(/'(?:''|[^'])*'/g, "''");
    if (/\bvault\.decrypted_secrets\b/i.test(withoutStrings)) {
      errors.push('remote-checks.sql 에 읽기 전용 불가 vault.decrypted_secrets 직접 참조가 포함됨');
    }
  }

  return {
    id: 'remote_checks_sync',
    title: 'remote-checks.sql 최신 마이그레이션·보안 불변식 동기화',
    status: errors.length === 0 ? 'pass' : 'fail',
    summary: errors.length === 0
      ? `최신 마이그레이션 ${latestMigration} 일치 + 0065/0072 보안 점검 유지`
      : errors[0],
    details: { latestMigration, remoteChecksVersion, errors },
  };
}

function checkExternalTesterKit(rootDir) {
  const kitPath = path.join(rootDir, 'docs/team/marketing/2026-12-21-external-tester-kit.md');
  const errors = [];
  let blocks = {};
  if (!fs.existsSync(kitPath)) {
    errors.push('docs/team/marketing/2026-12-21-external-tester-kit.md 없음');
  } else {
    const md = fs.readFileSync(kitPath, 'utf8');
    const extracted = extractKitBlocks(md);
    blocks = extracted.blocks;
    errors.push(...extracted.errors);

    for (const [name, text] of Object.entries(blocks)) {
      const hits = scanBanned(text, { includeKitExtra: true });
      for (const h of hits) errors.push(`${name}: ${h}`);
      if (/AI/.test(text.split('AI가 만든 그림').join(''))) {
        errors.push(`${name}: 'AI가 만든 그림' 외 AI 표기 사용`);
      }
      for (const ph of KIT_REQUIRED_PLACEHOLDERS[name] || []) {
        if (!text.includes(ph)) errors.push(`${name}: 필수 자리표시 누락 ${ph}`);
      }
      const cleanedUrls = text.replace(KIT_ALLOWED_URL_RE, '');
      for (const { label, re } of KIT_RAW_FORBIDDEN_PATTERNS) {
        if (re.test(cleanedUrls)) errors.push(`${name}: ${label}`);
      }
    }

    for (const name of ['ext:community-post', 'ext:exchange-post', 'ext:cross-team-optin']) {
      const t = blocks[name];
      if (!t) continue;
      const requiredNotices = [
        [/만 19세 이상/, '만 19세 이상'],
        [/30일 안에 지워요/, '30일 파기'],
        [/광고나 홍보에 쓰지 않아요/, '목적 외 미사용'],
        [/돈이나 선물은 따로 드리지 않아요/, '무보상 고지'],
        [/리뷰나 별점은 부탁드리지 않아요/, '리뷰·별점 요청 금지'],
        [/Google 설문지/, '국외 이전 수탁사(Google 설문지)'],
        [/미국 등 Google 데이터센터가 있는 나라/, '국외 이전 국가'],
        [/초대해 드릴 수 없어요/, '거부권 및 불이익 안내'],
      ];
      for (const [re, label] of requiredNotices) {
        if (!re.test(t)) errors.push(`${name}: 필수 고지 누락(${label})`);
      }
    }

    if (blocks['ext:cafe-dm']) {
      const dm = blocks['ext:cafe-dm'];
      for (const [re, label] of [
        [/만 19세 이상/, '만 19세 이상'],
        [/30일 안에 지워요/, '30일 파기'],
        [/돈이나 선물은 따로 드리지 않아요/, '무보상 고지'],
        [/리뷰나 별점은 부탁드리지 않아요/, '리뷰·별점 요청 금지'],
        [/미국 등 Google 서버 보관/, '국외 보관'],
        [/미동의 시 미신청 가능/, '거부권'],
      ]) {
        if (!re.test(dm)) errors.push(`ext:cafe-dm: 필수 고지 누락(${label})`);
      }
    }

    if (blocks['ext:cross-team-optin']) {
      const cross = blocks['ext:cross-team-optin'];
      if (!/명단을 옮겨 쓰는 것은 아니며/.test(cross) || !/직접 동의/.test(cross)) {
        errors.push('ext:cross-team-optin: 타팀 명단 무단 이관 금지·직접 동의 고지 누락');
      }
    }

    if (blocks['ext:solo-mail']) {
      const solo = blocks['ext:solo-mail'];
      if (!/리뷰나 별점은 부탁드리지 않아요/.test(solo)) {
        errors.push('ext:solo-mail: 필수 고지 누락(리뷰·별점 요청 금지)');
      }
      if (!/30일 안에 지워요/.test(solo)) {
        errors.push('ext:solo-mail: 필수 고지 누락(30일 파기)');
      }
    }
    if (blocks['ext:survey-d7']) {
      if (!/리뷰나 별점은 부탁드리지 않아요/.test(blocks['ext:survey-d7'])) {
        errors.push('ext:survey-d7: 필수 고지 누락(리뷰·별점 요청 금지)');
      }
    }
    if (blocks['ext:survey-d14']) {
      const d14 = blocks['ext:survey-d14'];
      if (!/리뷰나 별점은 부탁드리지 않아요/.test(d14)) {
        errors.push('ext:survey-d14: 필수 고지 누락(리뷰·별점 요청 금지)');
      }
      if (!/30일 안에/.test(d14)) {
        errors.push('ext:survey-d14: 필수 고지 누락(30일 파기)');
      }
    }
  }

  return {
    id: 'external_tester_kit',
    title: '외부 테스터 키트 9개 블록·금지어·법적 고지 점검',
    status: errors.length === 0 ? 'pass' : 'fail',
    summary: errors.length === 0
      ? `9개 ext:* 블록 검증 완료(금지어·치매 단정·유료 대행 0건, 필수 고지 충족)`
      : `${errors.length}건 오류 — ${errors[0]}`,
    details: { blockCount: Object.keys(blocks).length, expectedCount: KIT_BLOCK_NAMES.length, errors },
    _blocks: blocks,
  };
}

function checkJoinAllowedScripts(html) {
  const errors = [];
  const networkFound = html.match(INVITE_NETWORK_RE) || [];
  if (networkFound.length > 0) {
    errors.push(`외부 자원·네트워크 호출 검출: ${networkFound.join(' | ')}`);
  }
  const inlineHandlers = html.match(/\son[a-z]+\s*=/gi) || [];
  if (inlineHandlers.length > 0) {
    errors.push(`인라인 이벤트 핸들러 검출: ${inlineHandlers.join(' | ')}`);
  }
  const allowedSrcs = new Set(['../js/recruit-utm.js', '../js/join-preview.js', 'join-staging.js']);
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const m of scripts) {
    const attrs = m[1] || '';
    const body = (m[2] || '').trim();
    const srcMatch = attrs.match(/\bsrc="([^"]+)"/);
    const isAllowedSelfScript =
      Boolean(srcMatch && allowedSrcs.has(srcMatch[1])) &&
      /\bdefer\b/.test(attrs) &&
      body === '';
    if (!isAllowedSelfScript) {
      errors.push(`허용되지 않은 스크립트 검출: ${m[0].slice(0, 80)}`);
    }
  }
  return errors;
}

function checkJoinHtmlInvariants(html, { isRendered = false } = {}) {
  const errors = [];
  const externalFound = [
    ...(html.match(JOIN_EXTERNAL_TAG_RE) || []),
    ...(html.match(JOIN_EXTERNAL_CSS_RE) || []),
  ];
  if (externalFound.length > 0) {
    errors.push(`외부 자원·스크립트 검출: ${externalFound.join(' | ')}`);
  }
  errors.push(...checkJoinAllowedScripts(html));

  const visible = visibleHtmlText(html);
  const bannedHits = scanBanned(visible);
  for (const h of bannedHits) errors.push(`본문 ${h}`);

  if (/<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html)) errors.push('검색 허용 대상(/join)에 noindex 메타 태그가 남아 있음');
  if (!/<meta name="referrer" content="no-referrer">/.test(html)) errors.push('no-referrer 메타 태그 누락');
  errors.push(...checkMetaCsp(html, isRendered ? '렌더 후 /join' : 'site/join/index.html'));
  if (!/<link rel="icon" href="data:,">/.test(html)) errors.push('data:, favicon 링크 누락');
  if (!/만 19세 이상/.test(visible)) errors.push('만 19세 이상 고지 누락');
  if (!/30일 안에 지워요/.test(visible)) errors.push('30일 안에 지워요 파기 고지 누락');
  if (!/테스트에 초대해 드릴 수 없어요/.test(visible)) errors.push('거부권·초대 불가 안내 누락');
  if (!/광고나 홍보에 쓰지 않아요/.test(visible)) errors.push('목적 외 미사용 고지 누락');
  if (!/리뷰나 별점은 부탁드리지 않아요/.test(visible)) errors.push('리뷰·별점 금지 고지 누락');

  const buttons = [...html.matchAll(/<a class="btn" href="([^"]*)"/g)].map((m) => m[1]);
  if (buttons.length < 1) {
    errors.push('신청 CTA 버튼(<a class="btn" href="...">) 누락');
  } else if (!isRendered) {
    if (!buttons.every((h) => h === '{신청서 링크}' || HTTPS_URL_RE.test(h.replace(/&amp;/g, '&')))) {
      errors.push(`원본 /join 신청 버튼 href는 {신청서 링크} 또는 유효한 https 주소여야 함: ${buttons.join(', ')}`);
    }
    const hasTransferPlaceholder = html.includes('{신청서 서비스 이름}') && html.includes('{신청서 보관 나라}');
    const hasTransferConfirmed = html.includes('Google 설문지') && html.includes('미국 등 Google 데이터센터가 있는 나라');
    if (!hasTransferPlaceholder && !hasTransferConfirmed) {
      errors.push('원본 /join 국외 이전 고지({신청서 서비스 이름}/{신청서 보관 나라} 또는 확정 문구) 누락');
    }
  } else {
    if (!buttons.every((h) => HTTPS_URL_RE.test(h.replace(/&amp;/g, '&')))) {
      errors.push(`렌더된 /join 신청 버튼 href가 유효한 https 주소가 아님: ${buttons.join(', ')}`);
    }
  }

  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  if (!styleMatch) {
    errors.push('내부 style 블록 누락');
  } else {
    const css = styleMatch[1];
    if (!/word-break\s*:\s*keep-all/.test(css)) errors.push('word-break: keep-all 누락');
    if (!/overflow-wrap\s*:\s*anywhere/.test(css)) errors.push('overflow-wrap: anywhere 누락');
    if (!/:focus-visible/.test(css)) errors.push(':focus-visible 접근성 스타일 누락');
    if (!/<a class="skip" href="#main-content">/.test(html) || !/<main id="main-content"/.test(html)) {
      errors.push('본문 바로가기 스킵 링크 또는 main#main-content 누락');
    }
    if (!/<header class="brand">/.test(html) || !/<\/main>\s*<footer>/.test(html)) {
      errors.push('최상위 header/main/footer 랜드마크 분리 누락');
    }
    const linkTags = [...html.matchAll(/<a\s+([^>]+)>/g)].map((m) => m[1]);
    if (linkTags.length < 4 || !linkTags.every((attrs) => /\bclass="(?:btn|skip|touch-link)"/.test(attrs))) {
      errors.push('모든 링크에 48px 이상 터치 영역 클래스(btn/skip/touch-link)가 지정되어야 함');
    }
    const rootLight = css.match(/:root\{([^}]+)\}/);
    const rootDark = css.match(/@media\s*\(prefers-color-scheme:dark\)\{:root\{([^}]+)\}\}/);
    if (!rootLight || !rootDark) {
      errors.push('라이트/다크 색상 토큰 블록 누락');
    } else {
      for (const [mode, raw] of [['light', rootLight[1]], ['dark', rootDark[1]]]) {
        const t = Object.fromEntries([...raw.matchAll(/--([a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
        for (const [fgKey, bgKey] of [['ink', 'bg'], ['sub', 'bg'], ['sub', 'card'], ['on-btn', 'btn']]) {
          if (!t[fgKey] || !t[bgKey]) {
            errors.push(`${mode} 색상 토큰 누락: --${fgKey} 또는 --${bgKey}`);
          } else {
            const ratio = contrastRatio(t[fgKey], t[bgKey]);
            if (ratio < 7.0) {
              errors.push(`${mode} --${fgKey}/--${bgKey} 대비 ${ratio.toFixed(2)}:1 < WCAG AAA 7.0:1`);
            }
          }
        }
      }
    }
  }
  return errors;
}

function checkJoinSource(rootDir) {
  const joinPath = path.join(rootDir, 'site/join/index.html');
  const errors = [];
  if (!fs.existsSync(joinPath)) {
    errors.push('site/join/index.html 없음');
  } else {
    const html = fs.readFileSync(joinPath, 'utf8');
    errors.push(...checkJoinHtmlInvariants(html, { isRendered: false }));
  }
  for (const relJs of ['site/js/recruit-utm.js', 'site/js/join-preview.js', 'site/join/join-staging.js']) {
    const jsPath = path.join(rootDir, relJs);
    if (fs.existsSync(jsPath)) {
      const jsSrc = fs.readFileSync(jsPath, 'utf8');
      const bad = jsSrc.match(/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage)\b|new\s+Image\b|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new\s+Function/gi) || [];
      if (bad.length > 0) {
        errors.push(`${relJs} 금지 API 검출: ${bad.join(', ')}`);
      }
      if (relJs.endsWith('join-preview.js') || relJs.endsWith('join-staging.js')) {
        const jsBanned = scanBanned(jsSrc);
        for (const h of jsBanned) errors.push(`${relJs} ${h}`);
      }
    }
  }
  return {
    id: 'join_source_guardrails',
    title: 'site/join 원본 가드레일·법적 고지·시니어 200% 접근성 점검',
    status: errors.length === 0 ? 'pass' : 'fail',
    summary: errors.length === 0
      ? '외부 자원 0건 · 금지어 0건 · 법적 고지·WCAG AAA·랜드마크·48px 터치 규칙 충족'
      : `${errors.length}건 오류 — ${errors[0]}`,
    details: { errors },
  };
}

function checkStyleCssInvariants(css) {
  const errors = [];
  const ext = css.match(JOIN_EXTERNAL_CSS_RE) || [];
  if (ext.length > 0) errors.push(`site/style.css: 외부 CSS 자원 검출: ${ext.join(' | ')}`);
  if (!/body\{[^}]*font\s*:\s*[^;]*rem/.test(css)) {
    errors.push('site/style.css: body 글자 크기가 rem 단위가 아님(시니어 200% 확대 미대응)');
  }
  if (/body\{[^}]*font\s*:\s*\d+px/.test(css)) {
    errors.push('site/style.css: body에 고정 px 글자 크기가 남아 있음');
  }
  if (!/word-break\s*:\s*keep-all/.test(css)) errors.push('site/style.css: word-break: keep-all 누락');
  if (!/overflow-wrap\s*:\s*anywhere/.test(css)) errors.push('site/style.css: overflow-wrap: anywhere 누락');
  if (!/:focus-visible/.test(css)) errors.push('site/style.css: :focus-visible 스타일 누락');
  if (!/\.skip:focus,\.skip:focus-visible\{[^}]*min-height\s*:\s*48px/.test(css)) {
    errors.push('site/style.css: .skip 포커스 48px 터치 높이 누락');
  }
  if (!/\.skip:focus,\.skip:focus-visible\{[^}]*max-width\s*:\s*calc\(100vw\s*-\s*24px\)/.test(css)) {
    errors.push('site/style.css: .skip 포커스 폭 제한(calc(100vw - 24px)) 누락');
  }
  if (!/nav a\{[^}]*min-height\s*:\s*48px/.test(css)) errors.push('site/style.css: nav a 48px 터치 높이 누락');
  if (!/main a,footer a\{[^}]*min-height\s*:\s*48px/.test(css)) errors.push('site/style.css: main/footer 링크 48px 터치 높이 누락');
  if (!/table\{[^}]*max-width\s*:\s*100%/.test(css) || !/table\{[^}]*overflow-x\s*:\s*auto/.test(css)) {
    errors.push('site/style.css: table 가로 넘침 방지(max-width:100%; overflow-x:auto) 누락');
  }

  const rootLight = css.match(/:root\{([^}]+)\}/);
  const rootDark = css.match(/@media\s*\(prefers-color-scheme:dark\)\{:root\{([^}]+)\}\}/);
  if (!rootLight || !rootDark) {
    errors.push('site/style.css: 라이트/다크 색상 토큰 블록 누락');
  } else {
    for (const [mode, raw] of [['light', rootLight[1]], ['dark', rootDark[1]]]) {
      const t = extractCssTokens(raw);
      for (const [fgKey, bgKey] of [
        ['fg', 'bg'],
        ['fg', 'card'],
        ['muted', 'bg'],
        ['muted', 'card'],
        ['accent', 'bg'],
        ['accent', 'card'],
        ['warn-fg', 'warn-bg'],
        ['on-accent', 'accent'],
      ]) {
        if (!t[fgKey] || !t[bgKey]) {
          errors.push(`site/style.css (${mode}): 색상 토큰 누락 --${fgKey} 또는 --${bgKey}`);
        } else {
          const ratio = contrastRatio(t[fgKey], t[bgKey]);
          if (ratio < 7.0) {
            errors.push(`site/style.css (${mode}): --${fgKey}/--${bgKey} 대비 ${ratio.toFixed(2)}:1 < WCAG AAA 7.0:1`);
          }
        }
      }
    }
  }
  return errors;
}

function checkLegalHtmlInvariants(html, dest, { isRendered = false } = {}) {
  const errors = [];
  const label = isRendered ? `렌더 후 ${dest}` : dest;
  const externalFound = [
    ...(html.match(JOIN_EXTERNAL_TAG_RE) || []),
    ...(html.match(JOIN_EXTERNAL_CSS_RE) || []),
    ...(html.match(JOIN_SCRIPT_RE) || []),
  ];
  if (externalFound.length > 0) {
    errors.push(`${label}: 외부 자원·스크립트 검출: ${externalFound.join(' | ')}`);
  }

  if (!/<meta name="referrer" content="no-referrer">/.test(html)) {
    errors.push(`${label}: no-referrer 메타 태그 누락`);
  }
  errors.push(...checkMetaCsp(html, label));
  if (!/<link rel="icon" href="data:,">/.test(html)) {
    errors.push(`${label}: data:, favicon 링크 누락`);
  }
  if (!/<link rel="stylesheet" href="style\.css">/.test(html)) {
    errors.push(`${label}: style.css 연결 누락`);
  }
  if (!/<a class="skip" href="#main-content">/.test(html) || !/<main id="main-content"/.test(html)) {
    errors.push(`${label}: 본문 바로가기 스킵 링크 또는 main#main-content 누락`);
  }
  if (!/<header>[\s\S]*?<nav\b/.test(html)) {
    errors.push(`${label}: 최상위 header/nav 랜드마크 누락`);
  }
  if (!/<\/main>\s*<footer>/.test(html)) {
    errors.push(`${label}: footer가 main 바깥 최상위 랜드마크로 분리되어야 함`);
  }

  const visible = visibleHtmlText(html);
  if (/\[운영자 입력 필요|이 문서는 초안입니다/.test(visible) || /class="check"/.test(html)) {
    errors.push(`${label}: 게시본에 구 v1 초안 표식([운영자 입력 필요]/class="check") 잔존`);
  }
  if (visible.includes('치매')) {
    errors.push(`${label}: 금지어 '치매' 포함`);
  }
  const normalizedVisible = stripAllowedLegalDisclaimers(visible);
  for (const h of scanBanned(normalizedVisible)) {
    errors.push(`${label}: 본문 ${h}`);
  }

  for (const reqHref of LEGAL_REQUIRED_LINKS[dest] || []) {
    if (!html.includes(`href="${reqHref}"`)) {
      errors.push(`${label}: 필수 상호 링크 누락(${reqHref})`);
    }
  }

  if (isRendered) {
    const left = html.replace(SKIP_HTML_RE, '').match(PLACEHOLDER_RE) || [];
    if (left.length > 0) {
      errors.push(`${label}: 미치환 자리표시 ${left.length}건 잔존`);
    }
  }
  return errors;
}

function checkInviteHtmlInvariants(html, { isRendered = false, expectedHost = '', expectedPackage = 'com.bumojasik.app' } = {}) {
  const errors = [];
  const label = isRendered ? '렌더 후 c/index.html' : 'site/c/index.html';
  const externalFound = [
    ...(html.match(JOIN_EXTERNAL_TAG_RE) || []),
    ...(html.match(JOIN_EXTERNAL_CSS_RE) || []),
    ...(html.match(INVITE_NETWORK_RE) || []),
  ];
  if (externalFound.length > 0) {
    errors.push(`${label}: 외부 자원·네트워크 호출 검출: ${externalFound.join(' | ')}`);
  }

  if (!/<meta name="robots" content="noindex, nofollow">/.test(html)) {
    errors.push(`${label}: noindex, nofollow 메타 태그 누락`);
  }
  if (!/<meta name="referrer" content="no-referrer">/.test(html)) {
    errors.push(`${label}: no-referrer 메타 태그 누락`);
  }
  errors.push(...checkMetaCsp(html, label));
  if (!/<link rel="icon" href="data:,">/.test(html)) {
    errors.push(`${label}: data:, favicon 링크 누락`);
  }
  if (!/<a class="skip" href="#main-content">/.test(html) || !/<main id="main-content"/.test(html)) {
    errors.push(`${label}: 본문 바로가기 스킵 링크 또는 main#main-content 누락`);
  }
  if (!/<header class="brand">/.test(html) || !/<\/main>\s*<footer class="foot">/.test(html)) {
    errors.push(`${label}: 최상위 header/main/footer 랜드마크 분리 누락`);
  }
  if (!html.includes('href="../index.html"')) {
    errors.push(`${label}: 개인정보처리방침 상호 링크(../index.html) 누락`);
  }
  if (/\?code=/.test(html)) errors.push(`${label}: 금지된 쿼리 파라미터(?code=) 포함`);
  if (/innerHTML/.test(html)) errors.push(`${label}: 금지된 innerHTML 사용`);
  if (!/S\.code=/.test(html) || !/textContent/.test(html)) {
    errors.push(`${label}: intent S.code 또는 textContent 보안 규칙 누락`);
  }

  const visible = visibleHtmlText(html);
  for (const h of scanBanned(visible)) {
    errors.push(`${label}: 본문 ${h}`);
  }
  if (/7일/.test(visible)) {
    errors.push(`${label}: 만료 기간 단정 문구(7일) 금지`);
  }

  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  if (!styleMatch) {
    errors.push(`${label}: 내부 style 블록 누락`);
  } else {
    const css = styleMatch[1];
    if (!/word-break\s*:\s*keep-all/.test(css)) errors.push(`${label}: word-break: keep-all 누락`);
    if (!/overflow-wrap\s*:\s*anywhere/.test(css)) errors.push(`${label}: overflow-wrap: anywhere 누락`);
    if (!/:focus-visible/.test(css)) errors.push(`${label}: :focus-visible 스타일 누락`);
    if (!/\.skip:focus,\.skip:focus-visible\{[^}]*min-height\s*:\s*48px/.test(css)) {
      errors.push(`${label}: .skip 포커스 48px 터치 높이 누락`);
    }
    if (!/\.note a\{[^}]*min-height\s*:\s*48px/.test(css) || !/\.foot a\{[^}]*min-height\s*:\s*48px/.test(css)) {
      errors.push(`${label}: .note/.foot 링크 48px 터치 높이 누락`);
    }
    if (!/\.note\{[^}]*font-size\s*:\s*[^;]*rem/.test(css) || !/\.foot\{[^}]*font-size\s*:\s*[^;]*rem/.test(css)) {
      errors.push(`${label}: 시니어 200% 확대 대응 rem 글자 크기 누락`);
    }
    const rootLight = css.match(/:root\{([^}]+)\}/);
    const rootDark = css.match(/@media\s*\(prefers-color-scheme:dark\)\{:root\{([^}]+)\}\}/);
    if (!rootLight || !rootDark) {
      errors.push(`${label}: 라이트/다크 색상 토큰 블록 누락`);
    } else {
      for (const [mode, raw] of [['light', rootLight[1]], ['dark', rootDark[1]]]) {
        const t = extractCssTokens(raw);
        for (const [fgKey, bgKey] of [['ink', 'bg'], ['sub', 'bg'], ['on-btn', 'btn']]) {
          if (!t[fgKey] || !t[bgKey]) {
            errors.push(`${label} (${mode}): 색상 토큰 누락 --${fgKey} 또는 --${bgKey}`);
          } else {
            const ratio = contrastRatio(t[fgKey], t[bgKey]);
            if (ratio < 7.0) {
              errors.push(`${label} (${mode}): --${fgKey}/--${bgKey} 대비 ${ratio.toFixed(2)}:1 < WCAG AAA 7.0:1`);
            }
          }
        }
      }
    }
  }

  if (isRendered) {
    if (!expectedHost) {
      errors.push(`${label}: domain(호스트) 값이 비어 있어 배포 불가`);
    }
    if (html.includes("'example.test'")) {
      errors.push(`${label}: 렌더 결과에 example.test 임시 호스트가 남아 있음`);
    }
    if (expectedHost && !html.includes(`var HOST = '${expectedHost}';`)) {
      errors.push(`${label}: 렌더 결과 HOST가 도메인(${expectedHost})과 일치하지 않음`);
    }
    const pkg = expectedPackage || 'com.bumojasik.app';
    if (!html.includes(`var PACKAGE = '${pkg}';`)) {
      errors.push(`${label}: 렌더 결과 PACKAGE가 패키지명(${pkg})과 일치하지 않음`);
    }
  }
  return errors;
}

function checkPublicWebPages(rootDir) {
  const errors = [];
  const checkedPages = [];

  const stylePath = path.join(rootDir, 'site/style.css');
  if (!fs.existsSync(stylePath)) {
    errors.push('site/style.css 없음');
  } else {
    checkedPages.push('style.css');
    errors.push(...checkStyleCssInvariants(fs.readFileSync(stylePath, 'utf8')));
  }

  const draftsDir = path.join(rootDir, 'docs/team/legal/publish-drafts');
  for (const [src, dest] of LEGAL_PAGES) {
    const p = path.join(draftsDir, src);
    if (!fs.existsSync(p)) {
      errors.push(`법률 게시본 원본 없음: docs/team/legal/publish-drafts/${src}`);
      continue;
    }
    checkedPages.push(dest);
    const html = fs.readFileSync(p, 'utf8');
    errors.push(...checkLegalHtmlInvariants(html, dest, { isRendered: false }));
    errors.push(...checkRelativeLinks(dest, html, PUBLISHED_STATIC_FILES));
  }

  const invitePath = path.join(rootDir, 'site/c/index.html');
  if (!fs.existsSync(invitePath)) {
    errors.push('site/c/index.html 없음');
  } else {
    checkedPages.push('c/index.html');
    const html = fs.readFileSync(invitePath, 'utf8');
    errors.push(...checkInviteHtmlInvariants(html, { isRendered: false }));
    errors.push(...checkRelativeLinks('c/index.html', html, PUBLISHED_STATIC_FILES));
  }

  const joinPath = path.join(rootDir, 'site/join/index.html');
  if (fs.existsSync(joinPath)) {
    checkedPages.push('join/index.html');
    const html = fs.readFileSync(joinPath, 'utf8');
    errors.push(...checkRelativeLinks('join/index.html', html, PUBLISHED_STATIC_FILES));
    for (const reqHref of ['../', '../terms.html', '../delete-account.html']) {
      if (!html.includes(`href="${reqHref}"`)) {
        errors.push(`join/index.html: 필수 상호 링크 누락(${reqHref})`);
      }
    }
  }

  return {
    id: 'public_web_pages_guardrails',
    title: '전체 공개 웹(/·/terms·/delete-account·/c·/join·style.css) 심사·접근성·상호 링크 점검',
    status: errors.length === 0 ? 'pass' : 'fail',
    summary: errors.length === 0
      ? `공개 웹 ${checkedPages.length}종 검증 완료(외부 자원·치매 단정·깨진 링크 0건, WCAG AAA·200% rem·48px·랜드마크·CSP 충족)`
      : `${errors.length}건 오류 — ${errors[0]}`,
    details: { checkedPages, errors },
  };
}

function loadAndValidateValues(rootDir, { valuesFile, playTestingUrl, joinPageUrl, d7SurveyUrl, d14SurveyUrl }) {
  const resolvedValuesPath = valuesFile !== undefined
    ? path.resolve(valuesFile)
    : path.join(rootDir, 'docs/team/legal/publish-drafts/values.example.json');

  const errors = [];
  let values = {};
  if (!fs.existsSync(resolvedValuesPath)) {
    errors.push(`값 파일을 찾지 못함: ${resolvedValuesPath}`);
  } else {
    try {
      const parsed = JSON.parse(fs.readFileSync(resolvedValuesPath, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        errors.push('값 파일 최상위 구조가 JSON 객체가 아님');
      } else {
        values = { ...parsed };
      }
    } catch (e) {
      errors.push(`값 파일 JSON 파싱 오류: ${e.message}`);
    }
  }

  // CLI 오버라이드 적용 (render-site.mjs validateValues 호환을 위해 문자열로 유지)
  if (playTestingUrl !== undefined) values.playTestingUrl = playTestingUrl;
  if (joinPageUrl !== undefined) values.joinPageUrl = joinPageUrl;
  if (d7SurveyUrl !== undefined) values.d7SurveyUrl = d7SurveyUrl;
  if (d14SurveyUrl !== undefined) values.d14SurveyUrl = d14SurveyUrl;

  if (errors.length === 0) {
    // 비문자열 값을 render-site.mjs validateValues·.trim() 호출 전에 선차단한다(TypeError 방지)
    const stringValues = {};
    for (const [k, v] of Object.entries(values)) {
      if (typeof v !== 'string') {
        const kind = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
        errors.push(`${k}: 문자열이어야 해요 (현재 타입: ${kind})`);
      } else {
        stringValues[k] = v;
      }
    }

    errors.push(...validateValues(stringValues));

    for (const [k, v] of Object.entries(stringValues)) {
      const trimmed = v.trim();
      if (!trimmed) continue;
      if (PLACEHOLDER_TEST_RE.test(trimmed)) {
        errors.push(`${k}: 값 안에 미치환 자리표시({...})가 포함됨`);
      }
      const bannedHits = scanBanned(trimmed);
      for (const h of bannedHits) errors.push(`${k}: ${h}`);
    }

    const email = (stringValues.contactEmail || '').trim();
    if (email && !EMAIL_RE.test(email)) {
      errors.push(`contactEmail: 올바른 이메일 형식이 아님 (${email})`);
    }

    const expectedPkg = (stringValues.packageName || 'com.bumojasik.app').trim();
    const testing = (stringValues.playTestingUrl || '').trim();
    if (testing) {
      const m = testing.match(PLAY_TESTING_URL_RE);
      if (!m) {
        errors.push('playTestingUrl: https://play.google.com/apps/testing/<packageName> 형식이어야 함');
      } else if (m[1] !== expectedPkg) {
        errors.push(`playTestingUrl 패키지(${m[1]}) != packageName(${expectedPkg})`);
      }
    }

    const effectiveJoinUrl = (stringValues.joinPageUrl || '').trim() ||
      ((stringValues.domain || '').trim() ? `https://${stringValues.domain.trim()}/join` : '');
    if (effectiveJoinUrl && !HTTPS_URL_RE.test(effectiveJoinUrl)) {
      errors.push(`joinPageUrl: 유효한 https:// 주소가 아님 (${effectiveJoinUrl})`);
    }

    for (const [k, label] of [['d7SurveyUrl', 'D7 중간 설문'], ['d14SurveyUrl', 'D14 종료 설문']]) {
      const u = (stringValues[k] || '').trim();
      if (u && !HTTPS_URL_RE.test(u)) {
        errors.push(`${k}: ${label} 링크는 https:// 주소여야 함 (${u})`);
      }
    }
  }

  return {
    check: {
      id: 'values_validation',
      title: '값 파일·Play 테스트 링크·설문 링크 형식 및 금지어 검사',
      status: errors.length === 0 ? 'pass' : 'fail',
      summary: errors.length === 0
        ? `값 파일 유효 (${path.basename(resolvedValuesPath)})`
        : `${errors.length}건 오류 — ${errors[0]}`,
      details: { valuesFile: resolvedValuesPath, errors },
    },
    values,
  };
}

function simulateSiteRender(rootDir, values, target) {
  const errors = [];
  const remainingByPage = {};
  const missingKeys = new Set();
  let tmpOut = null;

  try {
    if (!fs.existsSync(rootDir)) {
      throw new Error(`저장소 루트를 찾지 못함: ${rootDir}`);
    }
    const resolvedRoot = fs.realpathSync(rootDir);
    const useRealRender = resolvedRoot === DEFAULT_ROOT;
    let renderedJoinHtml = null;
    const renderedLegalPages = {};
    let renderedInviteHtml = null;

    if (useRealRender) {
      tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-day0-preflight-'));
      const res = render({ values, outDir: tmpOut, allowRemaining: target !== 'launch' });
      for (const [page, rem] of Object.entries(res.report)) {
        if (rem.length > 0) remainingByPage[page] = rem;
      }
      for (const [page, rem] of Object.entries(res.skipped)) {
        if (rem.length > 0) remainingByPage[page] = rem;
      }
      for (const [, dest] of LEGAL_PAGES) {
        const p = path.join(tmpOut, dest);
        if (fs.existsSync(p)) renderedLegalPages[dest] = fs.readFileSync(p, 'utf8');
      }
      const inviteOutPath = path.join(tmpOut, 'c/index.html');
      if (fs.existsSync(inviteOutPath)) {
        renderedInviteHtml = fs.readFileSync(inviteOutPath, 'utf8');
      }
      const joinOutPath = path.join(tmpOut, 'join/index.html');
      if (fs.existsSync(joinOutPath)) {
        renderedJoinHtml = fs.readFileSync(joinOutPath, 'utf8');
      } else if (target === 'launch') {
        errors.push('launch 모드에서 join/index.html 이 생성되지 않음(빈칸 잔존으로 render-site가 건너뜀)');
      }
    } else {
      const draftsDir = path.join(rootDir, 'docs/team/legal/publish-drafts');
      for (const [src, dest] of LEGAL_PAGES) {
        const srcPath = path.join(draftsDir, src);
        if (!fs.existsSync(srcPath)) {
          errors.push(`법률 게시본 원본 없음: docs/team/legal/publish-drafts/${src}`);
          continue;
        }
        const r = fillPlaceholders(fs.readFileSync(srcPath, 'utf8'), values);
        renderedLegalPages[dest] = r.html;
        if (r.remaining.length > 0) remainingByPage[dest] = r.remaining;
      }
      const inviteSrcPath = path.join(rootDir, 'site/c/index.html');
      if (fs.existsSync(inviteSrcPath)) {
        const inviteRes = applyInviteConfig(fs.readFileSync(inviteSrcPath, 'utf8'), values);
        renderedInviteHtml = inviteRes.html;
        if (inviteRes.remaining.length > 0) {
          remainingByPage['c/index.html'] = inviteRes.remaining;
        }
      }
      const joinSrcPath = path.join(rootDir, 'site/join/index.html');
      if (!fs.existsSync(joinSrcPath)) {
        errors.push('site/join/index.html 없음');
      } else {
        const r = fillPlaceholders(fs.readFileSync(joinSrcPath, 'utf8'), values);
        if (r.remaining.length > 0) {
          remainingByPage['join/index.html'] = r.remaining;
          if (target === 'launch') {
            errors.push(`join/index.html 미치환 자리표시 ${r.remaining.length}건 잔존`);
          }
        } else {
          renderedJoinHtml = r.html;
        }
      }
    }

    for (const [page, remList] of Object.entries(remainingByPage)) {
      if (page === 'c/index.html') {
        missingKeys.add('domain');
        continue;
      }
      for (const ph of remList) {
        const key = placeholderToKey(ph);
        if (key) missingKeys.add(key);
      }
    }

    for (const [dest, html] of Object.entries(renderedLegalPages)) {
      const fullyFilled = !remainingByPage[dest];
      errors.push(...checkLegalHtmlInvariants(html, dest, { isRendered: fullyFilled }));
      errors.push(...checkRelativeLinks(dest, html, PUBLISHED_STATIC_FILES));
    }

    if (renderedInviteHtml) {
      const expectedHost = (values.domain || '').trim();
      const expectedPackage = (values.packageName || '').trim() || 'com.bumojasik.app';
      errors.push(...checkInviteHtmlInvariants(renderedInviteHtml, {
        isRendered: target === 'launch',
        expectedHost,
        expectedPackage,
      }));
      errors.push(...checkRelativeLinks('c/index.html', renderedInviteHtml, PUBLISHED_STATIC_FILES));
    }

    if (renderedJoinHtml) {
      const joinFullyFilled = !remainingByPage['join/index.html'];
      if (joinFullyFilled) {
        const postErrors = checkJoinHtmlInvariants(renderedJoinHtml, { isRendered: true });
        errors.push(...postErrors.map((e) => `렌더 후 /join: ${e}`));
        errors.push(...checkRelativeLinks('join/index.html', renderedJoinHtml, PUBLISHED_STATIC_FILES));
        const email = (values.contactEmail || '').trim();
        const hasValidMailto =
          (email && renderedJoinHtml.includes(`mailto:${email}`)) ||
          /href="mailto:[^\s@<>"{}]+@[^\s@<>"{}]+\.[^\s@<>"{}]+"/.test(renderedJoinHtml);
        if (email && !hasValidMailto) {
          errors.push('렌더 후 /join 에 유효한 mailto 문의 메일이 반영되지 않음');
        }
      }
    }
  } catch (e) {
    errors.push(`render-site 실행 실패: ${e.message}`);
  } finally {
    if (tmpOut) {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }
  }

  const remainingTotal = Object.values(remainingByPage).reduce((n, arr) => n + arr.length, 0);
  if (target === 'launch' && remainingTotal > 0) {
    errors.unshift(`게시본/모집 페이지 미치환 자리표시 총 ${remainingTotal}건 잔존`);
  }

  let status = 'pass';
  if (errors.length > 0) {
    status = 'fail';
  } else if (remainingTotal > 0) {
    status = 'pending';
  }

  return {
    id: 'site_render_simulation',
    title: 'site·/join 렌더링 시뮬레이션 및 미치환 자리표시 점검',
    status,
    summary:
      status === 'pass'
        ? '법률 3종 + /join 렌더 완료(미치환 0건 · 렌더 후 가드레일/고지 정상)'
        : status === 'pending'
          ? `렌더 구조 정상 · 실값 미입력 자리표시 ${remainingTotal}건 대기 (${[...missingKeys].join(', ')})`
          : errors[0],
    details: {
      remainingTotal,
      remainingByPage,
      missingKeys: [...missingKeys],
      errors,
    },
  };
}

function checkDay0LaunchReadiness(values, kitBlocks, target) {
  const errors = [];
  const missingDay0Keys = [];
  const optionalPendingKeys = [];

  const effectiveJoinUrl = (values.joinPageUrl || '').trim() ||
    ((values.domain || '').trim() ? `https://${values.domain.trim()}/join` : '');

  const requiredMap = [
    ['domain', (values.domain || '').trim(), '공개 도메인(예: gahwamansa.com — /c 앱 링크 HOST 및 CNAME)'],
    ['bizName', (values.bizName || '').trim(), '상호(Play 개발자명과 동일)'],
    ['contactEmail', (values.contactEmail || '').trim(), '문의 메일'],
    ['joinPageUrl', effectiveJoinUrl, '/join 공개 URL (joinPageUrl 또는 domain)'],
    ['playTestingUrl', (values.playTestingUrl || '').trim(), 'Play 비공개 테스트 옵트인 링크'],
    ['joinFormUrl', (values.joinFormUrl || '').trim(), '신청 설문 링크'],
    ['joinFormService', (values.joinFormService || '').trim(), '신청서 서비스 이름·문의처'],
    ['joinFormCountry', (values.joinFormCountry || '').trim(), '신청서 국외 보관 나라'],
    ['joinThanks', (values.joinThanks || '').trim(), '감사 방식 문구'],
  ];

  for (const [key, val] of requiredMap) {
    if (!val) missingDay0Keys.push(key);
  }

  const d7Url = (values.d7SurveyUrl || '').trim();
  const d14Url = (values.d14SurveyUrl || '').trim();
  if (!d7Url) optionalPendingKeys.push('d7SurveyUrl');
  if (!d14Url) optionalPendingKeys.push('d14SurveyUrl');

  const substitutions = {
    '{모집 페이지 링크}': effectiveJoinUrl,
    '{문의 메일}': (values.contactEmail || '').trim(),
    '{테스트 참여 링크}': (values.playTestingUrl || '').trim(),
    '{중간 설문 링크}': d7Url,
    '{종료 설문 링크}': d14Url,
  };

  // 발송 시 수신자별로 채우는 동적 슬롯은 Day-0 고정 실값 검증에서 제외
  const perRecipientSlots = new Set(['{카페 이름}', '{상대 앱 이름}', '{수정 요약}']);
  const day0GlobalSlots = new Set(['{모집 페이지 링크}', '{문의 메일}', '{테스트 참여 링크}']);
  const unresolvedInKit = {};

  for (const [name, body] of Object.entries(kitBlocks || {})) {
    let rendered = body;
    for (const [slot, val] of Object.entries(substitutions)) {
      if (val) rendered = rendered.split(slot).join(val);
    }

    const leftAll = [...new Set(rendered.match(PLACEHOLDER_RE) || [])];
    const leftDay0 = leftAll.filter((p) => day0GlobalSlots.has(p));
    const leftUnexpected = leftAll.filter(
      (p) => !perRecipientSlots.has(p) && !day0GlobalSlots.has(p) && p !== '{중간 설문 링크}' && p !== '{종료 설문 링크}',
    );
    if (leftDay0.length > 0) unresolvedInKit[name] = leftDay0;
    if (leftUnexpected.length > 0) {
      errors.push(`${name}: 알 수 없는 자리표시 잔존 ${leftUnexpected.join(', ')}`);
    }

    // 치환 후 금지어·치매 단정·유료 대행·전화번호 PII 재검사
    const bannedHits = scanBanned(rendered, { includeKitExtra: true });
    for (const h of bannedHits) errors.push(`${name} 치환본: ${h}`);
    if (PHONE_PII_RE.test(rendered)) {
      errors.push(`${name} 치환본: 개인 휴대전화(010-...) 패턴 포함`);
    }
  }

  if (target === 'launch' && missingDay0Keys.length > 0) {
    errors.unshift(`Day-0 발사 필수 실값 ${missingDay0Keys.length}건 누락: ${missingDay0Keys.join(', ')}`);
  }
  if (target === 'launch' && Object.keys(unresolvedInKit).length > 0) {
    errors.push(`외부 테스터 키트 치환 후 미해소 Day-0 자리표시 잔존: ${JSON.stringify(unresolvedInKit)}`);
  }

  let status = 'pass';
  if (errors.length > 0) {
    status = 'fail';
  } else if (missingDay0Keys.length > 0) {
    status = 'pending';
  }

  return {
    id: 'day0_launch_readiness',
    title: 'Day-0 Play 승인 당일 발사 실값·외부 테스터 문안 치환 시뮬레이션',
    status,
    summary:
      status === 'pass'
        ? `Day-0 필수 실값 ${requiredMap.length}종 충족 + 9개 문안 치환 검증 완료${optionalPendingKeys.length ? ` (D7/D14 설문은 추후 입력: ${optionalPendingKeys.join(', ')})` : ''}`
        : status === 'pending'
          ? `Day-0 발사 전 오너 입력 대기 ${missingDay0Keys.length}건: ${missingDay0Keys.join(', ')}`
          : errors[0],
    details: {
      missingDay0Keys,
      optionalPendingKeys,
      effectiveJoinUrl: effectiveJoinUrl || null,
      unresolvedInKit,
      errors,
    },
  };
}

function assertNonEmptyOption(name, val) {
  if (typeof val !== 'string' || val.trim() === '') {
    throw new Error(`옵션 값이 비어 있음: ${name}`);
  }
}

export function runPreflight(options = {}) {
  if (options.rootDir !== undefined) assertNonEmptyOption('--root', options.rootDir);
  if (options.valuesFile !== undefined) assertNonEmptyOption('--values-file', options.valuesFile);
  if (options.playTestingUrl !== undefined) assertNonEmptyOption('--play-testing-url', options.playTestingUrl);
  if (options.joinPageUrl !== undefined) assertNonEmptyOption('--join-page-url', options.joinPageUrl);
  if (options.d7SurveyUrl !== undefined) assertNonEmptyOption('--d7-survey-url', options.d7SurveyUrl);
  if (options.d14SurveyUrl !== undefined) assertNonEmptyOption('--d14-survey-url', options.d14SurveyUrl);

  const rootDir = options.rootDir !== undefined ? path.resolve(options.rootDir) : DEFAULT_ROOT;
  const target = options.target !== undefined ? options.target : 'check';
  if (target !== 'check' && target !== 'launch') {
    throw new Error(`지원하지 않는 --target 값: ${target} (check 또는 launch만 허용)`);
  }

  const checks = [];
  checks.push(checkCopySync(rootDir));
  checks.push(checkRemoteChecksSync(rootDir));

  const kitResult = checkExternalTesterKit(rootDir);
  const kitBlocks = kitResult._blocks;
  delete kitResult._blocks;
  checks.push(kitResult);

  checks.push(checkJoinSource(rootDir));
  checks.push(checkPublicWebPages(rootDir));

  const { check: valuesCheck, values } = loadAndValidateValues(rootDir, options);
  checks.push(valuesCheck);

  if (valuesCheck.status === 'pass') {
    checks.push(simulateSiteRender(rootDir, values, target));
    checks.push(checkDay0LaunchReadiness(values, kitBlocks, target));
  } else {
    checks.push({
      id: 'site_render_simulation',
      title: 'site·/join 렌더링 시뮬레이션 및 미치환 자리표시 점검',
      status: 'fail',
      summary: '값 파일 오류로 렌더링 시뮬레이션 중단',
      details: { skippedDueToValuesError: true, errors: valuesCheck.details.errors },
    });
    checks.push({
      id: 'day0_launch_readiness',
      title: 'Day-0 Play 승인 당일 발사 실값·외부 테스터 문안 치환 시뮬레이션',
      status: 'fail',
      summary: '값 파일 오류로 문안 치환 시뮬레이션 중단',
      details: { skippedDueToValuesError: true, errors: valuesCheck.details.errors },
    });
  }

  const counts = {
    pass: checks.filter((c) => c.status === 'pass').length,
    pending: checks.filter((c) => c.status === 'pending').length,
    fail: checks.filter((c) => c.status === 'fail').length,
  };

  const renderCheck = checks.find((c) => c.id === 'site_render_simulation');
  const day0Check = checks.find((c) => c.id === 'day0_launch_readiness');
  const missingLaunchKeys = [
    ...new Set([
      ...(renderCheck?.details?.missingKeys || []),
      ...(day0Check?.details?.missingDay0Keys || []),
    ]),
  ];

  const overall = counts.fail > 0 ? 'fail' : counts.pending > 0 ? 'ready_pending_values' : 'pass';
  const exitCode = counts.fail > 0 ? 1 : 0;

  return {
    target,
    overall,
    exitCode,
    checkedAt: new Date().toISOString(),
    counts,
    missingLaunchKeys,
    checks,
  };
}

export function parseArgs(argv) {
  const opts = {
    target: 'check',
    json: false,
    help: false,
  };
  const VALUE_FLAGS = {
    '--target': 'target',
    '--values-file': 'valuesFile',
    '--values': 'valuesFile',
    '--play-testing-url': 'playTestingUrl',
    '--join-page-url': 'joinPageUrl',
    '--d7-survey-url': 'd7SurveyUrl',
    '--d14-survey-url': 'd14SurveyUrl',
    '--root': 'rootDir',
  };
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (raw === '--help' || raw === '-h') {
      opts.help = true;
      continue;
    }
    if (raw === '--json') {
      opts.json = true;
      continue;
    }
    const eqIdx = raw.indexOf('=');
    const flag = eqIdx >= 0 ? raw.slice(0, eqIdx) : raw;
    const inlineVal = eqIdx >= 0 ? raw.slice(eqIdx + 1) : undefined;
    const key = VALUE_FLAGS[flag];
    if (!key) {
      throw new Error(`알 수 없는 옵션: ${raw}`);
    }
    let val;
    if (inlineVal !== undefined) {
      val = inlineVal;
    } else {
      if (i + 1 >= argv.length) {
        throw new Error(`옵션 값이 누락됨: ${flag}`);
      }
      val = argv[++i];
    }
    if (typeof val !== 'string' || val.trim() === '') {
      throw new Error(`옵션 값이 비어 있음: ${flag}`);
    }
    if (val.startsWith('-')) {
      throw new Error(`옵션 값이 누락되었거나 다음 플래그로 시작함: ${flag} ${val}`);
    }
    opts[key] = val;
  }
  return opts;
}

export function formatReport(report) {
  const lines = [];
  lines.push(`=== 가화만사성 Day-0 Play 발사 프리플라이트 (mode=${report.target}) ===`);
  const badge = { pass: 'PASS', pending: 'PENDING', fail: 'FAIL' };
  for (const c of report.checks) {
    lines.push(`[${badge[c.status]}] ${c.id}: ${c.summary}`);
    if (c.status === 'fail' && Array.isArray(c.details?.errors)) {
      for (const err of c.details.errors.slice(0, 10)) {
        lines.push(`   - ${err}`);
      }
    }
  }
  lines.push('');
  lines.push(
    `요약: overall=${report.overall} (pass=${report.counts.pass}, pending=${report.counts.pending}, fail=${report.counts.fail})`,
  );
  if (report.missingLaunchKeys.length > 0) {
    lines.push(`Day-0 발사 전 채울 실값(${report.missingLaunchKeys.length}종): ${report.missingLaunchKeys.join(', ')}`);
  }
  return lines.join('\n');
}

const USAGE = `사용: node scripts/day0-play-preflight.mjs [옵션]

옵션:
  --target <check|launch>      check(기본): 저장소 불변식 검증 + 미입력 실값 보고(exit 0)
                               launch: Day-0 실값·렌더·치환 전부 충족해야 exit 0
  --values-file <path>         값 JSON 경로 (기본: docs/team/legal/publish-drafts/values.example.json)
  --play-testing-url <url>     Play 비공개 테스트 옵트인 링크 (https://play.google.com/apps/testing/...)
  --join-page-url <url>        게시할 /join URL (생략 시 values.domain으로 https://<domain>/join 추론)
  --d7-survey-url <url>        D7 중간 설문 https URL (선택)
  --d14-survey-url <url>       D14 종료 설문 https URL (선택)
  --root <path>                저장소 루트 경로 (테스트용)
  --json                       JSON 형식으로 출력
  --help, -h                   도움말 출력`;

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === THIS_FILE;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(USAGE);
      process.exit(0);
    }
    const report = runPreflight(opts);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(formatReport(report));
    }
    process.exit(report.exitCode);
  } catch (e) {
    console.error(`day0-play-preflight 오류: ${e.message}`);
    process.exit(2);
  }
}
