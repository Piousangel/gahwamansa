import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLACEHOLDER_KEYS, render } from '../../scripts/render-site.mjs';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(THIS_DIR, '..');
const REPO_ROOT = path.resolve(SITE_DIR, '..');
const STYLE_CSS_PATH = path.join(SITE_DIR, 'style.css');
const GHDS_TOKENS_PATH = path.join(REPO_ROOT, 'app/src/design-system/ghdsTokens.ts');

export const POLICY_BANNED_WORDS = [
  // 상업·POD 금지어
  '구독', '매월', '정기결제', '정기 결제', '양장본', '프리뷰', '무료체험', '무료 체험', '프리미엄', '자동결제', '자동 결제',
  // 가드레일·의료·감시·압박·유아화 금지어
  '효도', '불효', '후회하기 전에', '안부', '안심', '실시간', '지켜', '했는지 확인', '소식 없음', '연속',
  '치매', '두뇌', '뇌 건강', '인지 기능', '기억력', '노인', '깜빡', '잘하셨어요', '숙제', '귀여워',
  '무조건', '평생', '1위', '효과 보장', '돌봄', '실버', '케어',
  '예방', '치료', '진단', '호전', '감시', '이상 감지', '이상감지', '아직', '못했', '못 했',
  '미완료', '일째', '틀렸', '취향', '좋아하시', '알아서', '마음 가는', '매일', '테스트', '수고했어요', '응원해요',
];

const FAKE_PII_PATTERNS = [
  { label: '가짜 사업자등록번호 숫자 패턴(NNN-NN-NNNNN)', re: /\b\d{3}-\d{2}-\d{5}\b/ },
  { label: '개인 휴대전화 번호 패턴(010-...)', re: /\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/ },
  { label: '가짜 유선·070 전화번호 패턴', re: /\b(?:02|0[3-6][1-5]|070)[-\s]?\d{3,4}[-\s]?\d{4}\b/ },
  { label: '주민등록번호 패턴', re: /\b\d{6}[-\s]?[1-4]\d{6}\b/ },
  { label: '가짜 도로명·지번 주소 패턴', re: /(?:서울특별시|부산광역시|대구광역시|인천광역시|경기도)\s+[가-힣]+(?:구|시|군)\s+[가-힣0-9]+(?:로|길|동)\s+\d+/ },
  { label: '비밀값·API 키 패턴', re: /(?:sk_live_|test_sk_|live_sk_|AIza[0-9A-Za-z_-]{20,}|eyJ[A-Za-z0-9_-]{20,})/ },
];

const REQUIRED_PG_SIGNALS = {
  refund: [
    '전자상거래',
    '제17조 제2항',
    '인쇄 착수 전',
    '100%',
    '파손',
    '낙장',
    '오인쇄',
    'QR',
    '영업일 3~5일',
    '토스페이먼츠',
    '[사업자등록 확정 후 기입 예정]',
    '[개업 승인 후 기입 예정]',
    'support@gahwamansa.com',
  ],
  shipping: [
    '16쪽 A5',
    '₩14,900',
    '₩45,000',
    '단권 주문',
    '영업일 2~4일',
    '영업일 1~3일',
    '도서',
    '무료배송',
    '토스페이먼츠',
    '[사업자등록 확정 후 기입 예정]',
    'support@gahwamansa.com',
  ],
  business: [
    '[사업자등록 확정 후 기입 예정]',
    '[대표자명 기입 예정]',
    '[개업 승인 후 기입 예정]',
    '[통신판매업 신고 완료 후 기입 예정]',
    '[사업장 소재지 확정 후 기입 예정]',
    '[대표 전화번호 개통 후 기입 예정]',
    'support@gahwamansa.com',
    '토스페이먼츠',
  ],
  privacy: [
    '토스페이먼츠',
    '5년',
    '전자상거래',
    '배송지',
    '교환·환불 정책',
    '제작·배송 안내',
    '[사업자등록 확정 후 기입 예정]',
    'support@gahwamansa.com',
  ],
  terms: [
    '토스페이먼츠',
    '단권 주문',
    '₩14,900',
    '₩45,000',
    '교환·환불 정책',
    '제작·배송 안내',
    '[사업자등록 확정 후 기입 예정]',
    'support@gahwamansa.com',
  ],
  deleteAccount: [
    '전자상거래',
    '5년',
    '교환·환불 정책',
    '제작·배송 안내',
    '[사업자등록 확정 후 기입 예정]',
    'support@gahwamansa.com',
  ],
};

function contrastRatio(hexA, hexB) {
  const lum = (hex) => {
    const clean = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => {
      const s = parseInt(clean.slice(i, i + 2), 16) / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(hexA);
  const l2 = lum(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function visibleText(html) {
  const noComments = html.replace(/<!--[\s\S]*?-->/g, '');
  const noStyle = noComments.replace(/<style[\s\S]*?<\/style>/g, '');
  const noScript = noStyle.replace(/<script[\s\S]*?<\/script>/g, '');
  const metaDesc = [...noScript.matchAll(/<meta\b[^>]*name="description"[^>]*content="([^"]*)"/gi)]
    .map((m) => m[1])
    .join(' ');
  return `${metaDesc} ${noScript.replace(/<[^>]+>/g, ' ')}`;
}

export function auditPolicyHtml(html, { pageKey }) {
  const violations = [];

  // 1. Strict CSP & Zero inline script / external CDN / trackers
  if (!/<meta\s+http-equiv="Content-Security-Policy"\s+content="default-src 'none';[^"]*base-uri 'none';\s*form-action 'none'"/.test(html)) {
    violations.push(`${pageKey}: Strict CSP (default-src 'none') 누락`);
  }
  if (/\b(?:frame-ancestors|report-uri|sandbox)\b/i.test(html)) {
    violations.push(`${pageKey}: <meta> CSP 금지 지시어 포함`);
  }
  if (!/<meta\s+name="referrer"\s+content="no-referrer">/.test(html)) {
    violations.push(`${pageKey}: no-referrer 메타 태그 누락`);
  }
  if (/<script\b/i.test(html)) {
    violations.push(`${pageKey}: 인라인/외부 <script> 태그 0건 위반`);
  }
  if (/\son[a-z]+\s*=/i.test(html)) {
    violations.push(`${pageKey}: 인라인 이벤트 핸들러(on*=) 검출`);
  }
  const extTagRe = /<(?!a[\s>])[a-z][^>]*?\b(?:src|srcset|href|action|poster|data|formaction)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]*/gi;
  const extHits = html.match(extTagRe) || [];
  if (extHits.length > 0) {
    violations.push(`${pageKey}: 외부 CDN/폰트/트래커 자원 검출 (${extHits.join(', ')})`);
  }
  if (/cloudflareinsights|fonts\.googleapis\.com|googletagmanager|gtag\(|fbq\(/i.test(html)) {
    violations.push(`${pageKey}: 외부 트래커·비콘·폰트 호스트 검출`);
  }

  // 2. Semantic landmarks & skip-link
  if (!/<a class="skip" href="#main-content">/.test(html)) violations.push(`${pageKey}: skip-link 누락`);
  if (!/<header>[\s\S]*?<nav\b/.test(html)) violations.push(`${pageKey}: <header>/<nav> 랜드마크 누락`);
  if (!/<main id="main-content" tabindex="-1">/.test(html)) violations.push(`${pageKey}: <main id="main-content"> 랜드마크 누락`);
  if (!/<\/main>\s*<footer>/.test(html)) violations.push(`${pageKey}: <footer> 랜드마크 분리 누락`);

  // 3. Banned words (48+) & Korean exclamation mark
  const visible = visibleText(html);
  for (const w of POLICY_BANNED_WORDS) {
    if (visible.includes(w)) {
      violations.push(`${pageKey}: 금지어 '${w}' 검출`);
    }
  }
  if (/[가-힣][^'"`\n<>]*!/.test(visible)) {
    violations.push(`${pageKey}: 한글 감탄부호(!) 검출`);
  }
  if (/\[운영자 입력 필요|이 문서는 초안입니다|class="check"/.test(html)) {
    violations.push(`${pageKey}: 구 v1 초안 표식 잔존`);
  }

  // 4. Zero Fake PII / Fake Business Registration Numbers / Secrets
  for (const { label, re } of FAKE_PII_PATTERNS) {
    if (re.test(visible)) {
      violations.push(`${pageKey}: ${label}`);
    }
  }

  // 5. Required PG content signals
  for (const token of REQUIRED_PG_SIGNALS[pageKey] || []) {
    if (!visible.includes(token)) {
      violations.push(`${pageKey}: 필수 PG 고지 항목 누락 ('${token}')`);
    }
  }

  return violations;
}

export function auditStyleCssGhdsV12(css, ghdsTokensSrc) {
  const violations = [];

  // Parse GHDS v1.2 canonical hex & oklch tokens from app/src/design-system/ghdsTokens.ts
  const extractThemeSection = (themeName) => {
    const start = ghdsTokensSrc.indexOf(`${themeName}: {`);
    const next = themeName === 'hanji' ? ghdsTokensSrc.indexOf('nightOled: {', start) : ghdsTokensSrc.indexOf('export function getGhdsTheme', start);
    return ghdsTokensSrc.slice(start, next);
  };
  const extractTokenFromTs = (section, key) => {
    const re = new RegExp(`${key}:\\s*\\{[\\s\\S]*?hex:\\s*'([^']+)'[\\s\\S]*?oklch:\\s*'([^']+)'`);
    const m = section.match(re);
    return m ? { hex: m[1].toUpperCase(), oklch: m[2] } : null;
  };

  const hanjiTs = extractThemeSection('hanji');
  const oledTs = extractThemeSection('nightOled');

  const rootLightMatch = css.match(/:root\{([^}]+)\}/);
  const rootDarkMatch = css.match(/@media\s*\(prefers-color-scheme:dark\)\{:root\{([^}]+)\}\}/);
  if (!rootLightMatch || !rootDarkMatch) {
    violations.push('style.css: 라이트/다크 :root 블록 누락');
    return violations;
  }

  const parseVars = (raw) =>
    Object.fromEntries([...raw.matchAll(/--([a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2].toUpperCase()]));
  const light = parseVars(rootLightMatch[1]);
  const dark = parseVars(rootDarkMatch[1]);

  const expectedMap = [
    ['bg', 'bgPrimary'],
    ['bg-secondary', 'bgSecondary'],
    ['card', 'surfaceElevated'],
    ['surface-warm', 'surfaceRecording'],
    ['surface-pressed', 'surfacePressed'],
    ['fg', 'textPrimary'],
    ['text-accent', 'textAccent'],
    ['accent', 'accentPrimary'],
    ['accent-surface', 'accentSurface'],
    ['line', 'inkTrack'],
  ];

  for (const [cssVar, tsKey] of expectedMap) {
    const hTok = extractTokenFromTs(hanjiTs, tsKey);
    const oTok = extractTokenFromTs(oledTs, tsKey);
    if (!hTok || light[cssVar] !== hTok.hex) {
      violations.push(`style.css(hanji): --${cssVar} (${light[cssVar]}) != ghdsTokens.${tsKey} (${hTok?.hex})`);
    }
    if (!oTok || dark[cssVar] !== oTok.hex) {
      violations.push(`style.css(nightOled): --${cssVar} (${dark[cssVar]}) != ghdsTokens.${tsKey} (${oTok?.hex})`);
    }
    if (hTok && !css.includes(hTok.oklch)) {
      violations.push(`style.css(hanji): OKLCH 좌표 누락 (${tsKey}: ${hTok.oklch})`);
    }
    if (oTok && !css.includes(oTok.oklch)) {
      violations.push(`style.css(nightOled): OKLCH 좌표 누락 (${tsKey}: ${oTok.oklch})`);
    }
  }

  // Senior a11y & typography invariants
  if (!/body\{[^}]*font\s*:\s*1\.(?:125|1875|25)rem\/1\.(?:65|7|75)/.test(css)) {
    violations.push('style.css: 본문 18px+(>=1.125rem) 및 줄높이 >=1.65 누락');
  }
  if (!/word-break\s*:\s*keep-all/.test(css)) violations.push('style.css: word-break: keep-all 누락');
  if (!/@media\s*\(prefers-reduced-motion\s*:\s*reduce\)/.test(css)) {
    violations.push('style.css: prefers-reduced-motion: reduce 누락');
  }
  if (!/nav a\{[^}]*min-height\s*:\s*48px/.test(css)) violations.push('style.css: nav a min-height: 48px 누락');
  if (!/main a,footer a\{[^}]*min-height\s*:\s*48px/.test(css)) violations.push('style.css: main/footer a min-height: 48px 누락');
  if (!/details\.policy-item summary\{[^}]*min-height\s*:\s*(?:48|52)px/.test(css)) {
    violations.push('style.css: accordion summary min-height >=48px 누락');
  }
  if (/@import|url\(\s*["']?\s*(?:https?:)?\/\//i.test(css)) {
    violations.push('style.css: 외부 CSS/폰트 리소스 검출');
  }

  // WCAG AAA (>= 7.0:1) text contrast & SC 1.4.11 (>= 3.0:1) UI contrast
  for (const [mode, t] of [['hanji', light], ['nightOled', dark]]) {
    const textPairs = [
      ['fg', 'bg'],
      ['fg', 'bg-secondary'],
      ['fg', 'card'],
      ['fg', 'surface-warm'],
      ['muted', 'bg'],
      ['muted', 'card'],
      ['text-accent', 'bg'],
      ['text-accent', 'card'],
      ['text-accent', 'surface-warm'],
      ['on-accent', 'accent'],
      ['on-accent-surface', 'accent-surface'],
      ['warn-fg', 'warn-bg'],
    ];
    for (const [fgK, bgK] of textPairs) {
      if (!t[fgK] || !t[bgK]) {
        violations.push(`style.css(${mode}): 토큰 누락 --${fgK}/--${bgK}`);
      } else {
        const cr = contrastRatio(t[fgK], t[bgK]);
        if (cr < 7.0) {
          violations.push(`style.css(${mode}): 텍스트 --${fgK}/--${bgK} 대비 ${cr.toFixed(2)}:1 < 7.0:1 (WCAG AAA)`);
        }
      }
    }
    const uiPairs = [
      ['line', 'bg'],
      ['line', 'card'],
      ['focus', 'bg'],
      ['focus', 'card'],
    ];
    for (const [uiK, bgK] of uiPairs) {
      if (!t[uiK] || !t[bgK]) {
        violations.push(`style.css(${mode}): UI 토큰 누락 --${uiK}/--${bgK}`);
      } else {
        const cr = contrastRatio(t[uiK], t[bgK]);
        if (cr < 3.0) {
          violations.push(`style.css(${mode}): 비텍스트 --${uiK}/--${bgK} 대비 ${cr.toFixed(2)}:1 < 3.0:1 (SC 1.4.11)`);
        }
      }
    }
  }

  return violations;
}

export function auditInternalLinks(baseDir, htmlRelPaths) {
  const broken = [];
  for (const rel of htmlRelPaths) {
    const full = path.join(baseDir, rel);
    if (!fs.existsSync(full)) {
      broken.push(`missing file: ${rel}`);
      continue;
    }
    const html = fs.readFileSync(full, 'utf8');
    const dir = path.posix.dirname(rel);
    for (const m of html.matchAll(/<(?:a|link)\b[^>]*\bhref="([^"]*)"/gi)) {
      const href = m[1].trim();
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('data:') || /^https?:\/\//i.test(href)) {
        continue;
      }
      const clean = href.split('#')[0].split('?')[0];
      if (!clean) continue;
      let resolved = path.posix.normalize(path.posix.join(dir === '.' ? '' : dir, clean));
      if (resolved.endsWith('/') || resolved === '' || resolved === '.') {
        resolved = path.posix.join(resolved === '.' ? '' : resolved, 'index.html');
      }
      if (resolved.startsWith('..') || !fs.existsSync(path.join(baseDir, resolved))) {
        broken.push(`${rel} -> '${href}' (resolved '${resolved}' missing)`);
      }
    }
  }
  return broken;
}

test('RED Negative Control (Fail-Before-Fix): 악성 합성 입력 8종을 모두 즉시 탐지한다', () => {
  const baseValidRefund = fs.readFileSync(path.join(SITE_DIR, 'refund/index.html'), 'utf8');
  const baseCss = fs.readFileSync(STYLE_CSS_PATH, 'utf8');
  const ghdsTs = fs.readFileSync(GHDS_TOKENS_PATH, 'utf8');

  // 1. 가짜 사업자등록번호
  const vFakeBiz = auditPolicyHtml(
    baseValidRefund.replace('[개업 승인 후 기입 예정]', '000-00-00000'),
    { pageKey: 'refund' },
  );
  assert.ok(vFakeBiz.some((v) => v.includes('사업자등록번호')), '가짜 사업자번호(000-00-00000) RED 탐지');

  // 2. 가짜 개인 휴대전화 및 도로명 주소
  const vFakePii = auditPolicyHtml(
    baseValidRefund
      .replace('[대표 전화번호 개통 후 기입 예정]', '010-1234-5678')
      .replace('[사업장 소재지 확정 후 기입 예정]', '서울특별시 강남구 테헤란로 123'),
    { pageKey: 'refund' },
  );
  assert.ok(vFakePii.some((v) => v.includes('010')), '가짜 010 전화번호 RED 탐지');
  assert.ok(vFakePii.some((v) => v.includes('도로명')), '가짜 도로명 주소 RED 탐지');

  // 3. 상업 금지어(구독/매월/양장본/프리뷰/무료체험/프리미엄) + 한글 감탄부호(!)
  const vBanned = auditPolicyHtml(
    baseValidRefund.replace('단권 주문형', '매월 정기결제 구독 프리미엄 양장본 프리뷰 무료체험입니다!'),
    { pageKey: 'refund' },
  );
  for (const w of ['구독', '매월', '정기결제', '양장본', '프리뷰', '무료체험', '프리미엄', '감탄부호']) {
    assert.ok(vBanned.some((v) => v.includes(w)), `금지어 '${w}' RED 탐지`);
  }

  // 4. 인라인 <script> 및 onclick 핸들러
  const vScript = auditPolicyHtml(
    baseValidRefund.replace('</body>', '<script>alert(1)</script><a onclick="x()">x</a></body>'),
    { pageKey: 'refund' },
  );
  assert.ok(vScript.some((v) => v.includes('<script>')), '인라인 <script> RED 탐지');
  assert.ok(vScript.some((v) => v.includes('이벤트 핸들러')), '인라인 onclick RED 탐지');

  // 5. 외부 CDN / 폰트 / CF 비콘
  const vCdn = auditPolicyHtml(
    baseValidRefund.replace('</head>', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR"></head>'),
    { pageKey: 'refund' },
  );
  assert.ok(vCdn.some((v) => v.includes('외부 CDN')), '외부 CDN RED 탐지');

  // 6. GHDS v1.2 토큰 드리프트 + 저대비 + reduced-motion 누락
  const vCssDrift = auditStyleCssGhdsV12(
    baseCss
      .replace('--bg:#F5EFE6', '--bg:#FFFFFF')
      .replace('--text-accent:#682312', '--text-accent:#B85000')
      .replace(/@media\s*\(prefers-reduced-motion:reduce\)\{[\s\S]*?\}\s*\}/, ''),
    ghdsTs,
  );
  assert.ok(vCssDrift.some((v) => v.includes('bgPrimary')), 'GHDS 토큰 드리프트 RED 탐지');
  assert.ok(vCssDrift.some((v) => v.includes('WCAG AAA')), '저대비 RED 탐지');
  assert.ok(vCssDrift.some((v) => v.includes('prefers-reduced-motion')), 'reduced-motion 누락 RED 탐지');

  // 7. 필수 PG 고지 누락
  const vMissingPg = auditPolicyHtml(
    baseValidRefund.replace(/영업일 3~5일/g, '추후 안내'),
    { pageKey: 'refund' },
  );
  assert.ok(vMissingPg.some((v) => v.includes('영업일 3~5일')), '필수 PG 환불 기한 누락 RED 탐지');

  // 8. 깨진 내부 링크
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-link-red-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'bad.html'), '<a href="missing-page/">broken</a>');
    const broken = auditInternalLinks(tmpDir, ['bad.html']);
    assert.ok(broken.length === 1, '깨진 내부 링크 RED 탐지');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('GREEN: site/ 전체 PG 정책 페이지 8종이 Strict CSP · 금지어 0 · 가짜 PII 0 · PG 필수 요건을 100% 통과한다', () => {
  const pages = [
    ['refund/index.html', 'refund'],
    ['shipping/index.html', 'shipping'],
    ['business/index.html', 'business'],
    ['privacy/index.html', 'privacy'],
    ['index.html', 'privacy'],
    ['terms/index.html', 'terms'],
    ['terms.html', 'terms'],
    ['delete-account.html', 'deleteAccount'],
  ];

  for (const [rel, pageKey] of pages) {
    const html = fs.readFileSync(path.join(SITE_DIR, rel), 'utf8');
    const violations = auditPolicyHtml(html, { pageKey });
    assert.deepEqual(violations, [], `${rel} 위반 0건 기대: ${violations.join(' | ')}`);
  }

  const broken = auditInternalLinks(
    SITE_DIR,
    pages.map(([rel]) => rel),
  );
  assert.deepEqual(broken, [], `site/ 내부 링크 깨짐 0건 기대: ${broken.join(' | ')}`);
});

test('GREEN: site/style.css 가 app/src/design-system/ghdsTokens.ts (GHDS v1.2 OKLCH/Hex) 및 WCAG AAA / SC 1.4.11 과 100% 정합한다', () => {
  const css = fs.readFileSync(STYLE_CSS_PATH, 'utf8');
  const ghdsTs = fs.readFileSync(GHDS_TOKENS_PATH, 'utf8');
  const violations = auditStyleCssGhdsV12(css, ghdsTs);
  assert.deepEqual(violations, [], `GHDS v1.2 CSS 정합 위반 0건 기대: ${violations.join(' | ')}`);
});

test('GREEN: render-site.mjs /tmp 심링크 빌드 시 전 PG 정책 페이지·루트 별칭 생성 및 내부 링크 깨짐 0건', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-pg-render-'));
  const valPath = path.join(tmpRoot, 'values.json');
  const outDir = path.join(tmpRoot, 'out');
  const linkScript = path.join(tmpRoot, 'render-site-link.mjs');
  try {
    const values = {
      ...Object.fromEntries(PLACEHOLDER_KEYS.map(([, k]) => [k, '확인 완료'])),
      joinFormUrl: 'https://forms.example.com/gahwa',
      domain: 'gahwamansa.com',
      contactEmail: 'support@gahwamansa.com',
    };
    fs.writeFileSync(valPath, JSON.stringify(values), 'utf8');
    fs.symlinkSync(path.join(REPO_ROOT, 'scripts/render-site.mjs'), linkScript);

    execFileSync(process.execPath, [linkScript, '--values', valPath, '--out', outDir], { encoding: 'utf8' });

    const expectedPages = [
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
    ];
    for (const rel of expectedPages) {
      assert.ok(fs.existsSync(path.join(outDir, rel)), `렌더 결과에 ${rel} 생성 필수`);
    }
    assert.ok(!fs.existsSync(path.join(outDir, 'policy')), '테스트 폴더(site/policy)는 빌드 산출물에서 제외');

    const broken = auditInternalLinks(outDir, expectedPages);
    assert.deepEqual(broken, [], `render-site 출력 내부 링크 깨짐 0건 기대: ${broken.join(' | ')}`);

    // API 직접 render() 호출도 동일하게 0 remaining으로 통과
    const apiOut = path.join(tmpRoot, 'api-out');
    const res = render({ values, outDir: apiOut });
    assert.equal(res.ok, true);
    assert.equal(res.total, 0);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
