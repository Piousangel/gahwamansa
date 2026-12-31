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
const CI_WORKFLOW_PATH = path.join(REPO_ROOT, '.github/workflows/site-preflight.yml');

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

// 공식 공공 분쟁조정·신고 기관 번호만 허용(1833-6972 개인정보분쟁조정위원회)
const PUBLIC_AGENCY_PHONE_ALLOWLIST = ['1833-6972'];

const FAKE_PII_PATTERNS = [
  { label: '가짜 사업자등록번호 숫자 패턴(NNN-NN-NNNNN)', re: /\b\d{3}-\d{2}-\d{5}\b/ },
  { label: '개인 휴대전화 번호 패턴(010-...)', re: /\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/ },
  { label: '가짜 유선·070 전화번호 패턴', re: /\b(?:02|0[3-6][1-5]|070)[-\s]?\d{3,4}[-\s]?\d{4}\b/ },
  { label: '가짜 대표번호 패턴(15xx/16xx/18xx-xxxx)', re: /\b(?:15\d{2}|16\d{2}|18\d{2})-\d{4}\b/ },
  { label: '주민등록번호 패턴', re: /\b\d{6}[-\s]?[1-4]\d{6}\b/ },
  { label: '가짜 도로명·지번 주소 패턴', re: /(?:서울특별시|부산광역시|대구광역시|인천광역시|경기도)\s+[가-힣]+(?:구|시|군)\s+[가-힣0-9]+(?:로|길|동)\s+\d+/ },
  { label: '비밀값·API·토스 키 패턴', re: /(?:sk_live_|test_sk_|live_sk_|test_ck_|live_ck_|AIza[0-9A-Za-z_-]{20,}|eyJ[A-Za-z0-9_-]{20,})/ },
];

// 법적·운영 자기모순 패턴 (H-01 방지)
const CONTRADICTION_PATTERNS = [
  { label: '개인정보처리방침 결제 정보 자기모순("쓰지 않는 정보: ... 결제 정보")', re: /쓰지\s*않는\s*정보[^.<\n]*결제\s*정보/ },
  { label: '계정 삭제 거래 기록 보관 정면 모순("지금은 결제를 받지 않아 거래 기록을 따로 보관하지 않습니다")', re: /지금은\s*결제를\s*받지\s*않아\s*거래\s*기록을\s*따로\s*보관하지\s*않습니다/ },
];

// 법률 문서에서 법적 면책을 위해 허용된 정확한 부정 문장 (day0-play-preflight.mjs와 동일)
const LEGAL_ALLOWED_DISCLAIMER_CLAUSES = [
  '이 앱은 의료기기가 아니며 질병을 진단하거나 치료하지 않습니다.',
  '서비스는 의료기기가 아니며, 질병을 예방, 진단, 치료하거나 인지 기능을 검사·개선한다고 약속하지 않습니다.',
  '서비스는 부모님의 안부나 안전을 확인하는 서비스가 아닙니다.',
  '요청을 제대로 처리했는지 확인하고',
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
    '통신판매업신고번호',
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
    '통신판매업신고번호',
  ],
  business: [
    '상호명',
    '대표자',
    '사업자등록번호',
    '통신판매업신고번호',
    '사업장 소재지',
    '고객문의 전화',
    '토스페이먼츠',
  ],
  privacy: [
    '토스페이먼츠',
    '5년',
    '전자상거래',
    '배송지',
    '통신판매업신고번호',
    '교환·환불 정책',
    '제작·배송 안내',
    // M-02: 개인정보 보호법 제28조의8 국외 이전 필수 고지 6항목
    '제28조의8',
    '국외 이전',
    'privacy@supabase.com',
    '거부',
  ],
  terms: [
    '토스페이먼츠',
    '단권 주문',
    '₩14,900',
    '₩45,000',
    '통신판매업신고번호',
    '교환·환불 정책',
    '제작·배송 안내',
  ],
  deleteAccount: [
    '전자상거래',
    '5년',
    '교환·환불 정책',
    '제작·배송 안내',
  ],
};

const EXPECTED_PRE_REG_PLACEHOLDERS = [
  '[사업자등록 확정 후 기입 예정]',
  '[대표자명 기입 예정]',
  '[개업 승인 후 기입 예정]',
  '[통신판매업 신고 완료 후 기입 예정]',
  '[사업장 소재지 확정 후 기입 예정]',
  '[대표 전화번호 개통 후 기입 예정]',
];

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

function stripAllowedLegalDisclaimers(text) {
  let out = text;
  for (const clause of LEGAL_ALLOWED_DISCLAIMER_CLAUSES) {
    out = out.split(clause).join(' ');
  }
  return out;
}

export function auditPolicyHtml(html, { pageKey, isRendered = false, allowLegalDisclaimers = false } = {}) {
  const violations = [];

  // 1. Strict CSP (unsafe-inline 0건, 인라인 <style> 0건, <script> 0건, 외부 CDN 0건)
  const cspMatch = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/i);
  if (!cspMatch) {
    violations.push(`${pageKey}: Strict CSP 메타 태그 누락`);
  } else {
    const csp = cspMatch[1];
    if (!/default-src 'none'/.test(csp) || !/style-src 'self'/.test(csp) || !/base-uri 'none'/.test(csp) || !/form-action 'none'/.test(csp)) {
      violations.push(`${pageKey}: Strict CSP 필수 지시어 누락 (${csp})`);
    }
    if (/unsafe-inline|unsafe-eval/i.test(csp)) {
      violations.push(`${pageKey}: CSP에 'unsafe-inline'/'unsafe-eval' 허용 금지 (${csp})`);
    }
    if (/\b(?:frame-ancestors|report-uri|sandbox)\b/i.test(csp)) {
      violations.push(`${pageKey}: <meta> CSP 금지 지시어 포함 (${csp})`);
    }
  }
  if (!/<meta\s+name="referrer"\s+content="no-referrer">/.test(html)) {
    violations.push(`${pageKey}: no-referrer 메타 태그 누락`);
  }
  if (/<style\b/i.test(html)) {
    violations.push(`${pageKey}: 인라인 <style> 태그 0건 위반 (공용 style.css 사용 필수)`);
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

  // 2. Semantic landmarks, skip-link & table <caption> (L-01)
  if (!/<a class="skip" href="#main-content">/.test(html)) violations.push(`${pageKey}: skip-link 누락`);
  if (!/<header>[\s\S]*?<nav\b/.test(html)) violations.push(`${pageKey}: <header>/<nav> 랜드마크 누락`);
  if (!/<main id="main-content" tabindex="-1">/.test(html)) violations.push(`${pageKey}: <main id="main-content"> 랜드마크 누락`);
  if (!/<\/main>\s*<footer>/.test(html)) violations.push(`${pageKey}: <footer> 랜드마크 분리 누락`);
  const tables = [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)];
  for (let i = 0; i < tables.length; i += 1) {
    if (!/<caption\b[^>]*>[^<]+<\/caption>/i.test(tables[i][1])) {
      violations.push(`${pageKey}: table #${i + 1} 에 스크린리더용 <caption> 누락 (L-01)`);
    }
  }

  // 3. Banned words (59+) & Korean exclamation mark & Contradictions (H-01)
  const visible = visibleText(html);
  const scanTarget = allowLegalDisclaimers ? stripAllowedLegalDisclaimers(visible) : visible;
  for (const w of POLICY_BANNED_WORDS) {
    if (scanTarget.includes(w)) {
      violations.push(`${pageKey}: 금지어 '${w}' 검출`);
    }
  }
  if (/[가-힣][^'"`\n<>]*!/.test(visible)) {
    violations.push(`${pageKey}: 한글 감탄부호(!) 검출`);
  }
  if (/\[운영자 입력 필요|이 문서는 초안입니다|class="check"/.test(html)) {
    violations.push(`${pageKey}: 구 v1 초안 표식 잔존`);
  }
  for (const { label, re } of CONTRADICTION_PATTERNS) {
    if (re.test(visible)) {
      violations.push(`${pageKey}: ${label}`);
    }
  }

  // 4. Zero Fake PII / Fake Registration Numbers / Secrets (only for non-rendered source or if leaked)
  if (!isRendered) {
    let piiTarget = visible;
    for (const allowed of PUBLIC_AGENCY_PHONE_ALLOWLIST) {
      piiTarget = piiTarget.split(allowed).join(' ');
    }
    for (const { label, re } of FAKE_PII_PATTERNS) {
      if (re.test(piiTarget)) {
        violations.push(`${pageKey}: ${label}`);
      }
    }
  }

  // 5. Template placeholder hygiene
  if (isRendered) {
    const noComments = html.replace(/<!--[\s\S]*?-->/g, '');
    const curlyLeft = noComments.match(/\{[^{}]*\}/g) || [];
    if (curlyLeft.length > 0) {
      violations.push(`${pageKey}: 렌더 후 미치환 중괄호 자리표시 잔존 (${curlyLeft.join(', ')})`);
    }
    const bracketLeft = noComments.match(/\[[^\[\]]*기입 예정\]/g) || [];
    if (bracketLeft.length > 0) {
      violations.push(`${pageKey}: 렌더 후 미치환 대괄호 사업자 자리표시 잔존 (${bracketLeft.join(', ')})`);
    }
  }

  // 6. Required PG content signals
  for (const token of REQUIRED_PG_SIGNALS[pageKey] || []) {
    if (!visible.includes(token)) {
      violations.push(`${pageKey}: 필수 PG 고지 항목 누락 ('${token}')`);
    }
  }

  return violations;
}

export function auditStyleCssGhdsV12(css, ghdsTokensSrc) {
  const violations = [];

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
  const supportsMatch = css.match(/@supports\s*\(color:\s*oklch\(0 0 0\)\)\{([\s\S]*?)\n\}/);
  if (!rootLightMatch || !rootDarkMatch || !supportsMatch) {
    violations.push('style.css: 라이트/다크 :root 또는 @supports (color: oklch(0 0 0)) 블록 누락');
    return violations;
  }

  const okLightMatch = supportsMatch[1].match(/:root\{([^}]+)\}/);
  const okDarkMatch = supportsMatch[1].match(/@media\s*\(prefers-color-scheme:dark\)\{:root\{([^}]+)\}\}/);
  if (!okLightMatch || !okDarkMatch) {
    violations.push('style.css: @supports 블록 내 라이트/다크 :root OKLCH 매핑 누락');
    return violations;
  }

  const parseHexVars = (raw) =>
    Object.fromEntries([...raw.matchAll(/--([a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2].toUpperCase()]));
  const parseOklchVars = (raw) =>
    Object.fromEntries([...raw.matchAll(/--([a-z-]+)\s*:\s*(oklch\([^)]+\))/g)].map((m) => [m[1], m[2]]));

  const light = parseHexVars(rootLightMatch[1]);
  const dark = parseHexVars(rootDarkMatch[1]);
  const lightOk = parseOklchVars(okLightMatch[1]);
  const darkOk = parseOklchVars(okDarkMatch[1]);

  // M-01: 전 21개 CSS 색상 변수 × 2테마 = 42개 Hex + 42개 OKLCH 1:1 바인딩 검증
  const expectedMap = [
    ['bg', 'bgPrimary', 'bgPrimary'],
    ['bg-secondary', 'bgSecondary', 'bgSecondary'],
    ['card', 'surfaceElevated', 'surfaceElevated'],
    ['surface-warm', 'surfaceRecording', 'surfaceRecording'],
    ['surface-pressed', 'surfacePressed', 'surfacePressed'],
    ['surface-error', 'surfaceError', 'surfaceError'],
    ['fg', 'textPrimary', 'textPrimary'],
    ['muted', 'textSecondary', 'textMuted'],
    ['muted-alt', 'textMuted', 'textSecondary'],
    ['text-accent', 'textAccent', 'textAccent'],
    ['accent', 'accentPrimary', 'accentPrimary'],
    ['on-accent', 'textOnAccent', 'surfaceElevated'],
    ['accent-surface', 'accentSurface', 'accentSurface'],
    ['on-accent-surface', 'textOnAccent', 'textOnAccent'],
    ['accent-secondary', 'accentSecondary', 'accentSecondary'],
    ['text-disabled', 'textDisabled', 'textDisabled'],
    ['text-error', 'textError', 'textError'],
    ['line', 'inkTrack', 'inkTrack'],
    ['warn-bg', 'surfaceRecording', 'accentSurface'],
    ['warn-fg', 'textAccent', 'textOnAccent'],
    ['focus', 'textPrimary', 'accentPrimary'],
  ];

  for (const [cssVar, hanjiKey, oledKey] of expectedMap) {
    const hTok = extractTokenFromTs(hanjiTs, hanjiKey);
    const oTok = extractTokenFromTs(oledTs, oledKey);
    if (!hTok || light[cssVar] !== hTok.hex) {
      violations.push(`style.css(hanji Hex): --${cssVar} (${light[cssVar]}) != ghdsTokens.${hanjiKey} (${hTok?.hex})`);
    }
    if (!oTok || dark[cssVar] !== oTok.hex) {
      violations.push(`style.css(nightOled Hex): --${cssVar} (${dark[cssVar]}) != ghdsTokens.${oledKey} (${oTok?.hex})`);
    }
    if (!hTok || lightOk[cssVar] !== hTok.oklch) {
      violations.push(`style.css(hanji OKLCH): --${cssVar} (${lightOk[cssVar]}) != ghdsTokens.${hanjiKey} (${hTok?.oklch})`);
    }
    if (!oTok || darkOk[cssVar] !== oTok.oklch) {
      violations.push(`style.css(nightOled OKLCH): --${cssVar} (${darkOk[cssVar]}) != ghdsTokens.${oledKey} (${oTok?.oklch})`);
    }
  }

  // Senior a11y, L-01 (>= 18px floor) & L-02 (360px inline link flow) invariants
  if (!/body\{[^}]*font\s*:\s*1\.(?:125|1875|25)rem\/1\.(?:65|7|75)/.test(css)) {
    violations.push('style.css: 본문 18px+(>=1.125rem) 및 줄높이 >=1.65 누락');
  }
  const smallRemMatches = [...css.matchAll(/font-size\s*:\s*(\d*\.?\d+)rem/g)]
    .map((m) => Number(m[1]))
    .filter((v) => v < 1.125);
  if (smallRemMatches.length > 0) {
    violations.push(`style.css: 18px(1.125rem) 미만 font-size 검출 (${smallRemMatches.join(', ')}rem) (L-01)`);
  }
  if (!/word-break\s*:\s*keep-all/.test(css)) violations.push('style.css: word-break: keep-all 누락');
  if (!/@media\s*\(prefers-reduced-motion\s*:\s*reduce\)/.test(css)) {
    violations.push('style.css: prefers-reduced-motion: reduce 누락');
  }
  if (!/nav a\{[^}]*min-height\s*:\s*48px/.test(css)) violations.push('style.css: nav a min-height: 48px 누락');
  if (!/main a,footer a\{[^}]*min-height\s*:\s*48px/.test(css)) violations.push('style.css: main/footer a min-height: 48px 누락');
  if (!/main p a,main li a,main dd a\{[^}]*display\s*:\s*inline/.test(css)) {
    violations.push('style.css: 문장 내 인라인 링크 360px 줄바꿈 보호 규칙(display:inline) 누락 (L-02)');
  }
  if (!/details\.policy-item summary\{[^}]*min-height\s*:\s*(?:48|52)px/.test(css)) {
    violations.push('style.css: accordion summary min-height >=48px 누락');
  }
  if (/@import|url\(\s*["']?\s*(?:https?:)?\/\//i.test(css)) {
    violations.push('style.css: 외부 CSS/폰트 리소스 검출');
  }

  // WCAG AAA (>= 7.0:1) on all real rendered text combinations + SC 1.4.11 (>= 3.0:1) on UI
  for (const [mode, t] of [['hanji', light], ['nightOled', dark]]) {
    const textPairs = [
      ['fg', 'bg'],
      ['fg', 'bg-secondary'],
      ['fg', 'card'],
      ['fg', 'surface-warm'],
      ['fg', 'surface-pressed'],
      ['muted', 'bg'],
      ['muted', 'bg-secondary'],
      ['muted', 'card'],
      ['text-accent', 'bg'],
      ['text-accent', 'bg-secondary'],
      ['text-accent', 'card'],
      ['text-accent', 'surface-warm'],
      ['accent', 'bg'],
      ['accent', 'card'],
      ['on-accent', 'accent'],
      ['on-accent-surface', 'accent-surface'],
      ['card', 'fg'], // .policy-cta:hover
      ['warn-fg', 'warn-bg'],
      ['text-error', 'surface-error'],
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
      ['line', 'bg-secondary'],
      ['line', 'card'],
      ['focus', 'bg'],
      ['focus', 'card'],
      ['accent-secondary', 'bg'],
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

test('RED Negative Control (Fail-Before-Fix): 악성 합성 입력 13종(H-01/M-01/M-02/L-01/L-02 포함)을 모두 즉시 탐지한다', () => {
  const baseValidRefund = fs.readFileSync(path.join(SITE_DIR, 'refund/index.html'), 'utf8');
  const baseValidPrivacy = fs.readFileSync(path.join(SITE_DIR, 'privacy/index.html'), 'utf8');
  const baseCss = fs.readFileSync(STYLE_CSS_PATH, 'utf8');
  const ghdsTs = fs.readFileSync(GHDS_TOKENS_PATH, 'utf8');

  // 1. 가짜 사업자등록번호
  const vFakeBiz = auditPolicyHtml(
    baseValidRefund.replace('[개업 승인 후 기입 예정]', '000-00-00000'),
    { pageKey: 'refund' },
  );
  assert.ok(vFakeBiz.some((v) => v.includes('사업자등록번호')), '가짜 사업자번호 RED 탐지');

  // 2. 가짜 개인 휴대전화, 도로명 주소, 가짜 대표번호(1588-0000), 토스 클라이언트 키(test_ck_)
  const vFakePii = auditPolicyHtml(
    baseValidRefund
      .replace('[대표 전화번호 개통 후 기입 예정]', '010-1234-5678 / 1588-0000')
      .replace('[사업장 소재지 확정 후 기입 예정]', '서울특별시 강남구 테헤란로 123 test_ck_abc123'),
    { pageKey: 'refund' },
  );
  assert.ok(vFakePii.some((v) => v.includes('010')), '가짜 010 RED 탐지');
  assert.ok(vFakePii.some((v) => v.includes('대표번호')), '가짜 대표번호 RED 탐지');
  assert.ok(vFakePii.some((v) => v.includes('도로명')), '가짜 도로명 주소 RED 탐지');
  assert.ok(vFakePii.some((v) => v.includes('토스 키')), '토스 클라이언트 키 RED 탐지');

  // 3. 상업 금지어 7종 + 한글 감탄부호(!)
  const vBanned = auditPolicyHtml(
    baseValidRefund.replace('단권 주문형', '매월 정기결제 구독 프리미엄 양장본 프리뷰 무료체험입니다!'),
    { pageKey: 'refund' },
  );
  for (const w of ['구독', '매월', '정기결제', '양장본', '프리뷰', '무료체험', '프리미엄', '감탄부호']) {
    assert.ok(vBanned.some((v) => v.includes(w)), `금지어 '${w}' RED 탐지`);
  }

  // 4. 인라인 <script>, 인라인 <style>, onclick 핸들러, CSP unsafe-inline (H-01)
  const vCsp = auditPolicyHtml(
    baseValidRefund
      .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
      .replace('</head>', '<style>.bad{border:2px solid red}</style></head>')
      .replace('</body>', '<script>alert(1)</script><a onclick="x()">x</a></body>'),
    { pageKey: 'refund' },
  );
  assert.ok(vCsp.some((v) => v.includes('unsafe-inline')), 'CSP unsafe-inline RED 탐지');
  assert.ok(vCsp.some((v) => v.includes('<style>')), '인라인 <style> RED 탐지');
  assert.ok(vCsp.some((v) => v.includes('<script>')), '인라인 <script> RED 탐지');
  assert.ok(vCsp.some((v) => v.includes('이벤트 핸들러')), '인라인 onclick RED 탐지');

  // 5. 법적 자기모순 (H-01)
  const vContra = auditPolicyHtml(
    baseValidPrivacy.replace('</body>', '<p>쓰지 않는 정보: 위치, 결제 정보.</p><p>지금은 결제를 받지 않아 거래 기록을 따로 보관하지 않습니다.</p></body>'),
    { pageKey: 'privacy' },
  );
  assert.ok(vContra.some((v) => v.includes('결제 정보 자기모순')), 'privacy 결제 모순 RED 탐지');
  assert.ok(vContra.some((v) => v.includes('거래 기록 보관 정면 모순')), 'delete-account 거래 기록 모순 RED 탐지');

  // 6. 개인정보 보호법 제28조의8 국외 이전 필수 고지 누락 (M-02)
  const vCrossBorder = auditPolicyHtml(
    baseValidPrivacy.replace(/제28조의8/g, '제1조').replace(/privacy@supabase\.com/g, 'removed'),
    { pageKey: 'privacy' },
  );
  assert.ok(vCrossBorder.some((v) => v.includes('제28조의8')), '제28조의8 국외 이전 누락 RED 탐지');

  // 7. 표 <caption> 누락 (L-01)
  const vCaption = auditPolicyHtml(
    baseValidRefund.replace(/<caption[\s\S]*?<\/caption>/gi, ''),
    { pageKey: 'refund' },
  );
  assert.ok(vCaption.some((v) => v.includes('<caption>')), '표 <caption> 누락 RED 탐지');

  // 8. 렌더 후 미치환 자리표시 잔존 (H-01)
  const vUnfilled = auditPolicyHtml(baseValidRefund, { pageKey: 'refund', isRendered: true });
  assert.ok(vUnfilled.some((v) => v.includes('미치환 대괄호')), '렌더 후 미치환 대괄호 RED 탐지');

  // 9. 외부 CDN / 폰트
  const vCdn = auditPolicyHtml(
    baseValidRefund.replace('</head>', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR"></head>'),
    { pageKey: 'refund' },
  );
  assert.ok(vCdn.some((v) => v.includes('외부 CDN')), '외부 CDN RED 탐지');

  // 10. GHDS v1.2 토큰 드리프트 + @supports OKLCH 바인딩 변이 + 18px 미만 + L-02 제거
  const vCssDrift = auditStyleCssGhdsV12(
    baseCss
      .replace('--bg:#F5EFE6', '--bg:#FFFFFF')
      .replace('--text-accent:#682312', '--text-accent:#B85000')
      .replace('--bg:oklch(0.9543 0.0136 78.3)', '--bg:oklch(0.9999 0.0000 0.0)')
      .replace('font-size:1.125rem', 'font-size:1.05rem')
      .replace('main p a,main li a,main dd a{display:inline;', 'main p a{display:flex;')
      .replace(/@media\s*\(prefers-reduced-motion:reduce\)\{[\s\S]*?\}\s*\}/, ''),
    ghdsTs,
  );
  assert.ok(vCssDrift.some((v) => v.includes('hanji Hex')), 'GHDS Hex 드리프트 RED 탐지');
  assert.ok(vCssDrift.some((v) => v.includes('hanji OKLCH')), 'GHDS @supports OKLCH 바인딩 드리프트 RED 탐지');
  assert.ok(vCssDrift.some((v) => v.includes('18px(1.125rem) 미만')), 'L-01 18px 미만 font-size RED 탐지');
  assert.ok(vCssDrift.some((v) => v.includes('360px 줄바꿈 보호')), 'L-02 인라인 링크 보호 누락 RED 탐지');
  assert.ok(vCssDrift.some((v) => v.includes('WCAG AAA')), '저대비 RED 탐지');
  assert.ok(vCssDrift.some((v) => v.includes('prefers-reduced-motion')), 'reduced-motion 누락 RED 탐지');

  // 11. 깨진 내부 링크
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-link-red-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'bad.html'), '<a href="missing-page/">broken</a>');
    const broken = auditInternalLinks(tmpDir, ['bad.html']);
    assert.ok(broken.length === 1, '깨진 내부 링크 RED 탐지');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('GREEN: site/ 전체 PG 정책 페이지 8종이 Strict CSP · 금지어 0 · 가짜 PII 0 · 제28조의8 국외이전 · 표 caption을 100% 통과한다', () => {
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
    const violations = auditPolicyHtml(html, { pageKey, isRendered: false });
    assert.deepEqual(violations, [], `${rel} 위반 0건 기대: ${violations.join(' | ')}`);
  }

  // /business/ 에 6대 미확정 플레이스홀더가 빠짐없이 존재
  const bizHtml = fs.readFileSync(path.join(SITE_DIR, 'business/index.html'), 'utf8');
  for (const ph of EXPECTED_PRE_REG_PLACEHOLDERS) {
    assert.ok(bizHtml.includes(ph), `site/business/index.html 필수 플레이스홀더 누락: ${ph}`);
  }

  const broken = auditInternalLinks(
    SITE_DIR,
    pages.map(([rel]) => rel),
  );
  assert.deepEqual(broken, [], `site/ 내부 링크 깨짐 0건 기대: ${broken.join(' | ')}`);
});

test('GREEN: site/style.css 가 app/src/design-system/ghdsTokens.ts 전 21개 토큰(42 Hex + 42 OKLCH) · >=18px · L-02 · WCAG AAA / SC 1.4.11 과 100% 정합한다', () => {
  const css = fs.readFileSync(STYLE_CSS_PATH, 'utf8');
  const ghdsTs = fs.readFileSync(GHDS_TOKENS_PATH, 'utf8');
  const violations = auditStyleCssGhdsV12(css, ghdsTs);
  assert.deepEqual(violations, [], `GHDS v1.2 CSS 정합 위반 0건 기대: ${violations.join(' | ')}`);
});

test('GREEN (H-01/M-01): render-site.mjs /tmp 심링크 빌드 최종 출력물 12종 전수가 단일 정본·Strict CSP(unsafe-inline 0)·모순 0·미치환 0·링크 깨짐 0건을 통과한다', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-pg-render-'));
  const valPath = path.join(tmpRoot, 'values.json');
  const outDir = path.join(tmpRoot, 'out');
  const previewOutDir = path.join(tmpRoot, 'preview-out');
  const linkScript = path.join(tmpRoot, 'render-site-link.mjs');
  try {
    const values = {
      ...Object.fromEntries(PLACEHOLDER_KEYS.map(([, k]) => [k, '가화만사성 확인값'])),
      effectiveDate: '2027-01-10',
      bizName: '가화만사성스튜디오',
      ceoName: '대표자실명예시',
      bizRegNo: '등록번호확정값',
      mailOrderRegNo: '통신판매업신고확정값',
      bizAddress: '사업장소재지확정값',
      contactPhone: '대표전화확정값',
      contactEmail: 'support@gahwamansa.com',
      joinFormUrl: 'https://forms.example.com/gahwa',
      domain: 'gahwamansa.com',
    };
    fs.writeFileSync(valPath, JSON.stringify(values), 'utf8');
    fs.symlinkSync(path.join(REPO_ROOT, 'scripts/render-site.mjs'), linkScript);

    execFileSync(process.execPath, [linkScript, '--values', valPath, '--out', outDir], { encoding: 'utf8' });

    const expectedPages = [
      ['index.html', 'privacy'],
      ['privacy.html', 'privacy'],
      ['privacy/index.html', 'privacy'],
      ['terms.html', 'terms'],
      ['terms/index.html', 'terms'],
      ['refund.html', 'refund'],
      ['refund/index.html', 'refund'],
      ['shipping.html', 'shipping'],
      ['shipping/index.html', 'shipping'],
      ['business.html', 'business'],
      ['business/index.html', 'business'],
      ['delete-account.html', 'deleteAccount'],
    ];

    for (const [rel, pageKey] of expectedPages) {
      const full = path.join(outDir, rel);
      assert.ok(fs.existsSync(full), `렌더 결과에 ${rel} 생성 필수`);
      const html = fs.readFileSync(full, 'utf8');
      const violations = auditPolicyHtml(html, {
        pageKey,
        isRendered: true,
        allowLegalDisclaimers: pageKey === 'privacy' || pageKey === 'terms',
      });
      assert.deepEqual(violations, [], `render-site 출력물 ${rel} 감사 위반 0건 기대: ${violations.join(' | ')}`);
      // 실값 치환 일관성 확인 (전 12종 중 사업자 정보 포함 페이지에 실값 반영)
      if (pageKey !== 'deleteAccount') {
        assert.ok(html.includes('가화만사성스튜디오'), `${rel} 에 치환된 상호명 반영 필수`);
        assert.ok(html.includes('통신판매업신고확정값'), `${rel} 에 치환된 통신판매업신고번호 반영 필수`);
      }
    }
    assert.ok(!fs.existsSync(path.join(outDir, 'policy')), '테스트 폴더(site/policy)는 빌드 산출물에서 제외');

    const broken = auditInternalLinks(
      outDir,
      expectedPages.map(([rel]) => rel),
    );
    assert.deepEqual(broken, [], `render-site 출력 내부 링크 깨짐 0건 기대: ${broken.join(' | ')}`);

    // 미리보기 모드(allowRemaining: true, 빈 values)에서는 /refund/, /shipping/, /business/ 의 사전 고지 플레이스홀더 보존
    const previewRes = render({ values: {}, outDir: previewOutDir, allowRemaining: true });
    assert.equal(previewRes.ok, true);
    const previewBiz = fs.readFileSync(path.join(previewOutDir, 'business/index.html'), 'utf8');
    assert.ok(previewBiz.includes('[사업자등록 확정 후 기입 예정]'), '미리보기 모드에서는 사전 고지 플레이스홀더 유지');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('GREEN (M-01): .github/workflows/site-preflight.yml CI에 site/policy/policy.test.mjs 가 배선되어 있다', () => {
  const yml = fs.readFileSync(CI_WORKFLOW_PATH, 'utf8');
  assert.match(yml, /site\/policy\/policy\.test\.mjs/, 'site-preflight.yml 에 policy.test.mjs 실행 스텝 배선 필수');
  assert.match(yml, /app\/src\/design-system\/ghdsTokens\.ts/, 'site-preflight.yml 경로 필터에 ghdsTokens.ts 포함 필수');
});
