/**
 * @jest-environment node
 */
import {
  GHDS_COLORS,
  GHDS_COMPONENT_STATES,
  GHDS_DURATIONS,
  GHDS_EASINGS,
  GHDS_RADIUS,
  GHDS_SENIOR_SAFETY_LIMITS,
  GHDS_SPACING,
  GHDS_SPRINGS,
  GHDS_THEMES,
  GHDS_TYPOGRAPHY,
  GHDS_VERSION,
  getGhdsTheme,
  resolveGhdsEasing,
  resolveGhdsMotion,
  type GhdsMotionKind,
  type GhdsThemeName,
} from '../src/design-system';
import {SUNDAY_FORBIDDEN_WORDS_38, auditSundayStoryCopy} from '../src/shared/sundayStoryPolicy';

declare const __dirname: string;
const fs: {
  existsSync(p: string): boolean;
  readFileSync(p: string, e: 'utf8'): string;
} = require('fs');
const path: {
  join(...p: string[]): string;
  resolve(...p: string[]): string;
} = require('path');

const SRC_ROOT = path.resolve(__dirname, '../src');

export type GhdsDriftRuleId =
  | 'RAW_COLOR'
  | 'MAGIC_MOTION'
  | 'ILLEGAL_RN_BORDER'
  | 'SENIOR_SAFETY_REGRESSION'
  | 'FORBIDDEN_COPY';

export interface GhdsDriftViolation {
  readonly rule: GhdsDriftRuleId;
  readonly file: string;
  readonly detail: string;
}

export interface LintGhdsOptions {
  readonly allowRawColors?: boolean;
  readonly allowMotionPrimitives?: boolean;
  readonly seniorStrictFile?: boolean;
  readonly disallowLegacyTokens?: boolean;
  readonly requireGhdsSsot?: boolean;
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, match => match.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function extractBraceBlocks(source: string): readonly string[] {
  const blocks: string[] = [];
  const stack: number[] = [];
  let quote: '"' | "'" | '`' | null = null;
  let escaped = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quote !== null) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '{') {
      stack.push(i);
    } else if (ch === '}' && stack.length > 0) {
      const start = stack.pop()!;
      blocks.push(source.slice(start, i + 1));
    }
  }
  return blocks;
}

function findMagicTimerLiterals(source: string): readonly string[] {
  const hits: string[] = [];
  const callRe = /\b(?:setInterval|setTimeout)\s*\(/g;
  for (const match of source.matchAll(callRe)) {
    const startIdx = (match.index ?? 0) + match[0].length;
    let depth = 1;
    let braceDepth = 0;
    let bracketDepth = 0;
    let quote: '"' | "'" | '`' | null = null;
    let escaped = false;
    let topLevelCommaIdx = -1;
    let endIdx = -1;

    for (let i = startIdx; i < source.length; i += 1) {
      const ch = source[i];
      if (quote !== null) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
        continue;
      }
      if (ch === '(') {
        depth += 1;
      } else if (ch === ')') {
        depth -= 1;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      } else if (ch === '{') {
        braceDepth += 1;
      } else if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
      } else if (ch === '[') {
        bracketDepth += 1;
      } else if (ch === ']') {
        bracketDepth = Math.max(0, bracketDepth - 1);
      } else if (ch === ',' && depth === 1 && braceDepth === 0 && bracketDepth === 0 && topLevelCommaIdx < 0) {
        topLevelCommaIdx = i;
      }
    }

    if (topLevelCommaIdx >= 0 && endIdx > topLevelCommaIdx) {
      const delayExpr = source.slice(topLevelCommaIdx + 1, endIdx).split(',')[0].trim();
      if (/^[1-9][\d_]*(?:\s*[*+\-/]\s*\d[\d_]*)*$/.test(delayExpr)) {
        hits.push(delayExpr);
      }
    }
  }
  return hits;
}

/**
 * GHDS v1.2 5대 디자인·모션 드리프트 자동 린트 엔진.
 */
export function lintGhdsSource(
  rawSource: string,
  fileLabel: string,
  options: LintGhdsOptions = {},
): readonly GhdsDriftViolation[] {
  const violations: GhdsDriftViolation[] = [];
  const code = stripComments(rawSource);

  // 1) Raw Hex / RGBA / OKLCH 및 템플릿 리터럴 동적 색상 보간 금지 (ghdsTokens.ts 외부)
  if (!options.allowRawColors) {
    const hexHits = code.match(/['"`]#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})['"`]/g) ?? [];
    for (const hit of hexHits) {
      violations.push({rule: 'RAW_COLOR', file: fileLabel, detail: `raw-hex:${hit}`});
    }
    const tplHexHits =
      code.match(/`#\$\{[^}]+\}[^`]*`|`#[0-9a-fA-F]{1,8}\$\{[^}]+\}[^`]*`/g) ?? [];
    for (const hit of tplHexHits) {
      violations.push({rule: 'RAW_COLOR', file: fileLabel, detail: `template-hex:${hit}`});
    }
    const fnColorHits = code.match(/\b(?:rgba?|hsla?|oklch)\(\s*[\d.,%\s/]+\)/gi) ?? [];
    for (const hit of fnColorHits) {
      violations.push({rule: 'RAW_COLOR', file: fileLabel, detail: `raw-color-fn:${hit}`});
    }
    const tplFnColorHits =
      code.match(/`[^`]*\b(?:rgba?|hsla?|oklch)\(\s*[^)`]*\$\{[^}]+\}[^)`]*\)[^`]*`/gi) ?? [];
    for (const hit of tplFnColorHits) {
      violations.push({rule: 'RAW_COLOR', file: fileLabel, detail: `template-color-fn:${hit}`});
    }
    const cssNamedColorRe =
      /\b(?:color|backgroundColor|borderColor|borderTopColor|borderBottomColor|borderLeftColor|borderRightColor|shadowColor|tintColor)\s*:\s*['"`](?:white|black|red|blue|green|gray|grey|yellow|orange|purple|pink|cyan|magenta|brown|silver|gold|navy|teal|maroon|olive|lime|aqua|fuchsia)['"`]/gi;
    for (const m of code.matchAll(cssNamedColorRe)) {
      violations.push({rule: 'RAW_COLOR', file: fileLabel, detail: `css-named-color:${m[0]}`});
    }
  }

  if (options.disallowLegacyTokens) {
    const legacyImportRe =
      /from\s+['"][^'"]*(?:theme\/hybridTokens|ui\/tokens|ui\/ds\/roles|ui\/stageA\/stageATokens)['"]/g;
    for (const m of code.matchAll(legacyImportRe)) {
      violations.push({rule: 'RAW_COLOR', file: fileLabel, detail: `legacy-token-import:${m[0]}`});
    }
    const legacyRefRe =
      /\b(?:hybridColors|hybridRadii|stageAColors|stageARadii)\.\w+|\bds\.(?:color|radius|touch|space)\.\w+|\b(?<!\.)color\.(?:inkTitle|inkSub|inkBody|ink|dangerInk|card|action|actionSoft|paper|done)\b|\b(?<!\.)radius\.(?:card|row|chip|button)\b|\b(?<!\.)size\.touchMin\b|\bFONT_SCALE_MAX\b/g;
    for (const m of code.matchAll(legacyRefRe)) {
      violations.push({rule: 'RAW_COLOR', file: fileLabel, detail: `legacy-token-ref:${m[0]}`});
    }
    const rawFontWeightRe = /\bfontWeight\s*:\s*(?:['"`][^'"`]+['"`]|\d+)/g;
    for (const m of code.matchAll(rawFontWeightRe)) {
      violations.push({
        rule: 'SENIOR_SAFETY_REGRESSION',
        file: fileLabel,
        detail: `raw-font-weight:${m[0]}`,
      });
    }
  }

  // 2) 비규격 Magic Duration / delay / Easing 금지 (ghdsMotion.ts 외부)
  if (!options.allowMotionPrimitives) {
    const magicDurationRe =
      /\b(?:duration|durationMs|periodMs|delay|delayMs|autoSettleAfterMs|anticipationMs|impactMs|settleMs|glideMs|firstTenSecDurationMs)\s*:\s*([1-9]\d*)\b/g;
    for (const m of code.matchAll(magicDurationRe)) {
      violations.push({rule: 'MAGIC_MOTION', file: fileLabel, detail: `magic-duration:${m[0]}`});
    }

    const magicBreathTernaryRe = /\?\s*(2[0-9]{3}|[1-9]\d{2,3})\s*:/g;
    for (const m of code.matchAll(magicBreathTernaryRe)) {
      violations.push({rule: 'MAGIC_MOTION', file: fileLabel, detail: `magic-ternary-ms:${m[0]}`});
    }

    const magicDelayCallRe = /\bAnimated\.delay\(\s*([1-9]\d*)\s*\)/g;
    for (const m of code.matchAll(magicDelayCallRe)) {
      violations.push({rule: 'MAGIC_MOTION', file: fileLabel, detail: `magic-delay:${m[0]}`});
    }

    const magicBezierRe = /\bEasing\.bezier\(\s*[\d.\s,]+\)|\bbezier\s*:\s*\[\s*[\d.\s,]+\]/g;
    for (const m of code.matchAll(magicBezierRe)) {
      violations.push({rule: 'MAGIC_MOTION', file: fileLabel, detail: `magic-bezier:${m[0]}`});
    }

    const rawEasingCallRe = /\bEasing\.(?:out|in|inOut)\(/g;
    for (const m of code.matchAll(rawEasingCallRe)) {
      violations.push({rule: 'MAGIC_MOTION', file: fileLabel, detail: `raw-easing:${m[0]}`});
    }

    if (options.disallowLegacyTokens) {
      for (const literal of findMagicTimerLiterals(code)) {
        violations.push({rule: 'MAGIC_MOTION', file: fileLabel, detail: `magic-timer-ms:${literal}`});
      }
    }
  }

  // 3) 불법 RN 보더 혼합 및 1px Box-in-Box 금지
  const braceBlocks = extractBraceBlocks(code);
  for (const block of braceBlocks) {
    // 블록 자체의 직속 프로퍼티만 검사 (내부 중첩 객체는 제거)
    let shallow = block.slice(1, -1);
    while (/\{[^{}]*\}/.test(shallow)) {
      shallow = shallow.replace(/\{[^{}]*\}/g, ' ');
    }
    const hasBorderWidth = /\bborderWidth\s*:/.test(shallow);
    const hasDirectionalBorder = /\bborder(?:Top|Bottom|Left|Right)Width\s*:/.test(shallow);
    const hasRadius = /\bborder(?:(?:Top|Bottom)(?:Left|Right))?Radius\s*:/.test(shallow);
    if (hasDirectionalBorder && hasRadius) {
      violations.push({
        rule: 'ILLEGAL_RN_BORDER',
        file: fileLabel,
        detail: hasBorderWidth
          ? 'mixed-borderWidth-directional-borderRadius'
          : 'mixed-directional-border-borderRadius',
      });
    }
    if (/\bborderWidth\s*:\s*1\b/.test(shallow)) {
      violations.push({
        rule: 'ILLEGAL_RN_BORDER',
        file: fileLabel,
        detail: 'one-px-wireframe-border',
      });
    }
  }

  // 4) 시니어 안전 수치 회귀 금지 (fontSize < 18, 호흡 주기 < 2200ms, useNativeDriver: false / 비호환 속성 바인딩)
  const fontSizeMatches = [...code.matchAll(/\bfontSize\s*:\s*(\d+(?:\.\d+)?)\b/g)];
  for (const fm of fontSizeMatches) {
    const size = Number(fm[1]);
    if (size >= 18) {
      continue;
    }
    if (options.seniorStrictFile) {
      violations.push({
        rule: 'SENIOR_SAFETY_REGRESSION',
        file: fileLabel,
        detail: `strict-senior-fontSize-too-small:${size}`,
      });
      continue;
    }
    // 직전 객체 키를 역추적해 child* 또는 sealGlyph 전용 역할만 예외 허용
    const before = code.slice(0, fm.index ?? 0);
    const openBraceIdx = before.lastIndexOf('{');
    const prefixBeforeBrace = openBraceIdx >= 0 ? before.slice(Math.max(0, openBraceIdx - 60), openBraceIdx) : '';
    const isExemptChildOrSeal = /\b(?:child\w*|sealGlyph)\s*:\s*$/.test(prefixBeforeBrace);
    if (!isExemptChildOrSeal) {
      violations.push({
        rule: 'SENIOR_SAFETY_REGRESSION',
        file: fileLabel,
        detail: `senior-fontSize-too-small:${size}`,
      });
    }
  }
  for (const pm of code.matchAll(
    /\b(?:minBreathPeriodMs|minBreathCycleMs|breathRecordingMs|breathPlayingMs|breathIdleMs|periodMs)\s*:\s*(\d+(?:\.\d+)?)\b/g,
  )) {
    const ms = Number(pm[1]);
    if (ms > 0 && ms < 2200) {
      violations.push({
        rule: 'SENIOR_SAFETY_REGRESSION',
        file: fileLabel,
        detail: `breath-period-below-2200ms:${ms}`,
      });
    }
  }
  if (/\buseNativeDriver\s*:\s*false\b/.test(code)) {
    violations.push({
      rule: 'SENIOR_SAFETY_REGRESSION',
      file: fileLabel,
      detail: 'useNativeDriver-false',
    });
  }
  const nonNativePropNames =
    'width|height|minWidth|maxWidth|minHeight|maxHeight|top|left|right|bottom|margin\\w*|padding\\w*|backgroundColor|borderColor|borderWidth|borderTopWidth|borderBottomWidth|borderLeftWidth|borderRightWidth|borderRadius|fontSize|lineHeight|color|flex|gap';
  const nonNativeAnimatedTargetRe = new RegExp(
    `\\bAnimated\\.(?:timing|spring|decay)\\(\\s*([A-Za-z_$][\\w$]*)`,
    'g',
  );
  const animatedVars = new Set<string>();
  const layoutNameRe =
    /(?:width|height|top|left|right|bottom|margin|padding|backgroundColor|bgColor|borderColor|borderWidth)/i;
  for (const m of code.matchAll(nonNativeAnimatedTargetRe)) {
    const targetVar = m[1];
    animatedVars.add(targetVar);
    if (layoutNameRe.test(targetVar)) {
      violations.push({
        rule: 'SENIOR_SAFETY_REGRESSION',
        file: fileLabel,
        detail: `non-native-driver-prop:${m[0]}`,
      });
    }
  }
  for (const m of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*new\s+Animated\.Value/g)) {
    animatedVars.add(m[1]);
  }
  for (const m of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([A-Za-z_$][\w$]*)\.interpolate\s*\(/g)) {
    if (animatedVars.has(m[2])) {
      animatedVars.add(m[1]);
    }
  }
  if (animatedVars.size > 0) {
    const varGroup = [...animatedVars].join('|');
    const styleBindingRe = new RegExp(
      `\\b(${nonNativePropNames})\\s*:\\s*(?:${varGroup})\\b`,
      'g',
    );
    for (const m of code.matchAll(styleBindingRe)) {
      violations.push({
        rule: 'SENIOR_SAFETY_REGRESSION',
        file: fileLabel,
        detail: `non-native-style-binding:${m[0]}`,
      });
    }
  }

  if (options.disallowLegacyTokens) {
    const text20SizeRe = /<Text20\b[^>]*\bsize=\{[^}]+\}/g;
    for (const m of code.matchAll(text20SizeRe)) {
      violations.push({
        rule: 'SENIOR_SAFETY_REGRESSION',
        file: fileLabel,
        detail: `legacy-text20-size:${m[0]}`,
      });
    }
    const hardcodedTouchPropRe = /\b(?:minHeight|touch)=\{(\d+)\}/g;
    for (const m of code.matchAll(hardcodedTouchPropRe)) {
      violations.push({
        rule: 'SENIOR_SAFETY_REGRESSION',
        file: fileLabel,
        detail: `hardcoded-touch-prop:${m[0]}`,
      });
    }
  }

  if (options.requireGhdsSsot) {
    const hasGhdsImport = /from\s+['"][^'"]*(?:design-system|ui\/ghds)(?:\/[^'"]*)?['"]/.test(code);
    if (!hasGhdsImport) {
      violations.push({
        rule: 'RAW_COLOR',
        file: fileLabel,
        detail: 'missing-ghds-ssot-import',
      });
    }
  }

  // 5) 금지어 ("구독"/"매월"/"양장본"/"프리뷰"/"!" 및 38종 금지어) 0건
  const copySafeText = rawSource.replace(/!==|!=/g, ' ');
  const audit = auditSundayStoryCopy(copySafeText);
  for (const hit of audit.hits) {
    if (hit !== '!') {
      violations.push({rule: 'FORBIDDEN_COPY', file: fileLabel, detail: `forbidden-word:${hit}`});
    }
  }
  if (/[가-힣][^'"`\n<>]*!/.test(rawSource)) {
    violations.push({rule: 'FORBIDDEN_COPY', file: fileLabel, detail: 'korean-exclamation'});
  }

  return violations;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [
    parseInt(c.slice(0, 2), 16),
    parseInt(c.slice(2, 4), 16),
    parseInt(c.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function compositeHex(fgHex: string, bgHex: string, alpha: number): string {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  const mixed = fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)));
  return `#${mixed.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

describe('GHDS v1.2 — Heirloom Senior Warmth Design & Motion System 드리프트 자동 린트 & SSOT 검증', () => {
  test('[GHDS-01] 합성 위반 5종(Negative Controls) RED 검증: 5대 드리프트 규칙 전수 탐지', () => {
    // 1) Raw Hex & RGBA 위반
    const badColor = `const style = { backgroundColor: '#F5EFE6', shadowColor: 'rgba(35, 29, 25, 0.5)' };`;
    const colorHits = lintGhdsSource(badColor, 'probe/badColor.tsx');
    expect(colorHits.some(v => v.rule === 'RAW_COLOR')).toBe(true);
    expect(colorHits.length).toBeGreaterThanOrEqual(2);

    // 2) Magic Duration & Easing.bezier 위반
    const badMotion = `
      const curve = Easing.bezier(0.22, 1, 0.36, 1);
      Animated.timing(val, { toValue: 1, duration: 240, easing: Easing.out(Easing.quad), useNativeDriver: true });
    `;
    const motionHits = lintGhdsSource(badMotion, 'probe/badMotion.tsx');
    expect(motionHits.filter(v => v.rule === 'MAGIC_MOTION').length).toBeGreaterThanOrEqual(3);

    // 3) 불법 RN 보더 혼합 (3-way 및 2-way borderLeftWidth+borderRadius) & 1px 보더 위반
    const badBorder = `
      const styles = {
        illegalCard: { borderWidth: 2, borderBottomWidth: 4, borderRadius: 12 },
        illegalQuote: { borderLeftWidth: 3, borderRadius: 8 },
        wireframeBox: { borderWidth: 1, borderRadius: 8 },
      };
    `;
    const borderHits = lintGhdsSource(badBorder, 'probe/badBorder.tsx');
    expect(borderHits.some(v => v.detail === 'mixed-borderWidth-directional-borderRadius')).toBe(true);
    expect(borderHits.some(v => v.detail === 'mixed-directional-border-borderRadius')).toBe(true);
    expect(borderHits.some(v => v.detail === 'one-px-wireframe-border')).toBe(true);

    // 4) 시니어 안전 수치 회귀 (fontSize < 18, breath < 2200ms, useNativeDriver: false, Animated width)
    const badSenior = `
      const styles = { elderBody: { fontSize: 14 } };
      const spec = { periodMs: 1200 };
      Animated.timing(width, { toValue: 100, duration: GHDS_DURATIONS.pageTurnGlideMs, useNativeDriver: false });
    `;
    const seniorHits = lintGhdsSource(badSenior, 'probe/badSenior.tsx', {seniorStrictFile: true});
    expect(seniorHits.some(v => v.detail.includes('fontSize-too-small'))).toBe(true);
    expect(seniorHits.some(v => v.detail.includes('breath-period-below-2200ms'))).toBe(true);
    expect(seniorHits.some(v => v.detail === 'useNativeDriver-false')).toBe(true);
    expect(seniorHits.some(v => v.detail.includes('non-native-driver-prop'))).toBe(true);

    // 5) 금지어 ("구독"/"매월"/"양장본"/"프리뷰"/"!") 위반
    const badCopy = `const msg = '매월 구독하면 양장본 프리뷰를 무료로 드려요!';`;
    const copyHits = lintGhdsSource(badCopy, 'probe/badCopy.tsx');
    expect(copyHits.some(v => v.detail === 'forbidden-word:구독')).toBe(true);
    expect(copyHits.some(v => v.detail === 'forbidden-word:매월')).toBe(true);
    expect(copyHits.some(v => v.detail === 'forbidden-word:양장본')).toBe(true);
    expect(copyHits.some(v => v.detail === 'forbidden-word:프리뷰')).toBe(true);
    expect(copyHits.some(v => v.detail === 'korean-exclamation')).toBe(true);
  });

  test('[GHDS-02] 핵심 촉각 컴포넌트 4종 · tactileStaging.ts · GHDS SSOT 모듈 드리프트 0건 GREEN', () => {
    const targets: readonly {rel: string; opts: LintGhdsOptions}[] = [
      {rel: 'design-system/ghdsTokens.ts', opts: {allowRawColors: true}},
      {rel: 'design-system/ghdsMotion.ts', opts: {allowMotionPrimitives: true}},
      {rel: 'design-system/index.ts', opts: {}},
      {rel: 'shared/tactileStaging.ts', opts: {}},
      {rel: 'ui/tactile/AmberBreathRing.tsx', opts: {}},
      {rel: 'ui/tactile/HanjiSpreadTransitionView.tsx', opts: {}},
      {rel: 'ui/tactile/WarmSealCelebrationBanner.tsx', opts: {}},
      {rel: 'ui/tactile/ElderCalmArrivalCue.tsx', opts: {seniorStrictFile: true}},
    ];

    const allViolations: GhdsDriftViolation[] = [];
    for (const target of targets) {
      const fullPath = path.join(SRC_ROOT, target.rel);
      expect(fs.existsSync(fullPath)).toBe(true);
      const raw = fs.readFileSync(fullPath, 'utf8');
      allViolations.push(...lintGhdsSource(raw, target.rel, target.opts));
    }

    expect(allViolations).toEqual([]);
  });

  test('[GHDS-03] GHDS 토큰 불변식: 버전 · 2테마 OKLCH+Hex · 시니어 18pt+/20pt+ · 48dp+/12dp+ · 5종 상태 · WCAG AAA & SC 1.4.11 전수 PASS', () => {
    expect(GHDS_VERSION).toBe('1.2.0');
    expect(SUNDAY_FORBIDDEN_WORDS_38.length).toBeGreaterThanOrEqual(38);
    expect(GHDS_TYPOGRAPHY.invariants.elderMinFontSizePt).toBeGreaterThanOrEqual(18);
    expect(GHDS_TYPOGRAPHY.invariants.elderRecommendedBodyPt).toBeGreaterThanOrEqual(20);
    expect(GHDS_TYPOGRAPHY.invariants.elderMaxFontScale).toBeGreaterThanOrEqual(2.0);
    expect(GHDS_TYPOGRAPHY.invariants.elderFixedChromeMaxFontScale).toBe(1.5);
    expect(GHDS_SPACING.touchMin).toBeGreaterThanOrEqual(48);
    expect(GHDS_SPACING.touchChildMin).toBeGreaterThanOrEqual(48);
    expect(GHDS_SPACING.touchChildPrimary).toBeGreaterThanOrEqual(48);
    expect(GHDS_SPACING.touchGapMin).toBeGreaterThanOrEqual(12);
    expect(GHDS_RADIUS.capsule).toBe(999);

    // 시니어 타이포 역할 전수 >= 18pt 검증
    const elderRoles = [
      GHDS_TYPOGRAPHY.roles.elderDisplay,
      GHDS_TYPOGRAPHY.roles.elderTitle,
      GHDS_TYPOGRAPHY.roles.elderHeading,
      GHDS_TYPOGRAPHY.roles.elderStatus,
      GHDS_TYPOGRAPHY.roles.elderBody,
      GHDS_TYPOGRAPHY.roles.elderSerifBody,
      GHDS_TYPOGRAPHY.roles.elderButton,
      GHDS_TYPOGRAPHY.roles.elderMeta,
    ];
    for (const role of elderRoles) {
      expect(role.fontSize).toBeGreaterThanOrEqual(18);
      expect(role.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2.0);
    }

    // 5종 컴포넌트 상태 정합성
    expect(Object.keys(GHDS_COMPONENT_STATES).sort()).toEqual([
      'default',
      'disabled',
      'error',
      'loading',
      'pressed',
    ]);
    expect(GHDS_COMPONENT_STATES.disabled.accessibilityDisabled).toBe(true);
    expect(GHDS_COMPONENT_STATES.loading.accessibilityBusy).toBe(true);

    // 2테마 OKLCH 좌표 & Hex 포맷 검증 + getGhdsTheme 폴백
    expect(getGhdsTheme('hanji').name).toBe('hanji');
    expect(getGhdsTheme('nightOled').name).toBe('nightOled');
    expect(getGhdsTheme(null).name).toBe('hanji');
    expect(getGhdsTheme(undefined).name).toBe('hanji');

    const hexRe = /^#[0-9A-F]{6}$/;
    const oklchRe = /^oklch\(\d\.\d{4}\s+\d\.\d{4}\s+\d+(?:\.\d)?\)$/;

    for (const themeName of ['hanji', 'nightOled'] as readonly GhdsThemeName[]) {
      const theme = GHDS_THEMES[themeName];
      const colors = GHDS_COLORS[themeName];
      for (const [key, val] of Object.entries(theme)) {
        if (typeof val === 'object' && val !== null && 'hex' in val) {
          expect({themeName, key, hex: val.hex}).toEqual({
            themeName,
            key,
            hex: expect.stringMatching(hexRe),
          });
          expect({themeName, key, oklch: val.oklch}).toEqual({
            themeName,
            key,
            oklch: expect.stringMatching(oklchRe),
          });
        }
      }

      // 텍스트 WCAG AAA >= 7.0:1
      const textPairs: readonly [string, string, string][] = [
        ['textPrimary on bgPrimary', colors.textPrimary, colors.bgPrimary],
        ['textPrimary on bgSecondary', colors.textPrimary, colors.bgSecondary],
        ['textPrimary on surfaceElevated', colors.textPrimary, colors.surfaceElevated],
        ['textSecondary on bgPrimary', colors.textSecondary, colors.bgPrimary],
        ['textMuted on bgSecondary', colors.textMuted, colors.bgSecondary],
        ['textAccent on bgPrimary', colors.textAccent, colors.bgPrimary],
        ['textAccent on bgSecondary', colors.textAccent, colors.bgSecondary],
        ['textAccent on surfaceRecording', colors.textAccent, colors.surfaceRecording],
        ['textOnAccent on accentSurface', colors.textOnAccent, colors.accentSurface],
        ['textDisabled on surfaceDisabled', colors.textDisabled, colors.surfaceDisabled],
        ['textError on surfaceError', colors.textError, colors.surfaceError],
      ];
      for (const [label, fg, bg] of textPairs) {
        const cr = contrastRatio(fg, bg);
        expect({themeName, label, cr: Number(cr.toFixed(2)), pass: cr >= 7.0}).toEqual({
          themeName,
          label,
          cr: expect.any(Number),
          pass: true,
        });
      }

      // 비텍스트 SC 1.4.11 >= 3.0:1 (알파 합성 포함)
      const nonTextPairs: readonly [string, string, string, number][] = [
        ['accentPrimary on bgPrimary', colors.accentPrimary, colors.bgPrimary, 1.0],
        ['accentSecondary on bgPrimary', colors.accentSecondary, colors.bgPrimary, 1.0],
        ['voiceAmberCore@0.72 on bgSecondary', colors.voiceAmberCore, colors.bgSecondary, 0.72],
        ['voiceAmberGlow@0.72 on bgSecondary', colors.voiceAmberGlow, colors.bgSecondary, 0.72],
        ['voiceAmberEmphasis on bgPrimary', colors.voiceAmberEmphasis, colors.bgPrimary, 1.0],
        ['hanjiPetal@0.90 on surfaceElevated', colors.hanjiPetal, colors.surfaceElevated, 0.9],
        ['hanjiSpine@0.82 on bgPrimary', colors.hanjiSpine, colors.bgPrimary, 0.82],
        ['statusError on surfaceError', colors.statusError, colors.surfaceError, 1.0],
      ];
      for (const [label, fg, bg, alpha] of nonTextPairs) {
        const eff = compositeHex(fg, bg, alpha);
        const cr = contrastRatio(eff, bg);
        expect({themeName, label, cr: Number(cr.toFixed(2)), pass: cr >= 3.0}).toEqual({
          themeName,
          label,
          cr: expect.any(Number),
          pass: true,
        });
      }
    }
  });

  test('[GHDS-04] GHDS 모션 문법 & resolveGhdsMotion 적대적 입력 방어 (NaN / Infinity / null / -0 / reduceMotion)', () => {
    expect(GHDS_SENIOR_SAFETY_LIMITS.minBreathCycleMs).toBeGreaterThanOrEqual(2200);
    expect(GHDS_SENIOR_SAFETY_LIMITS.maxFlashHz).toBe(0);
    expect(GHDS_SENIOR_SAFETY_LIMITS.maxPetalCount).toBeLessThanOrEqual(6);
    expect(GHDS_DURATIONS.reduceMotionFadeMs).toBeLessThanOrEqual(220);
    expect(GHDS_EASINGS.hanjiUnfold).toEqual([0.22, 1, 0.36, 1]);

    const kinds: readonly GhdsMotionKind[] = [
      'voiceBreath',
      'pageTurn',
      'waxSealStamp',
      'calmArrival',
    ];
    for (const kind of kinds) {
      const spring = GHDS_SPRINGS[kind];
      expect(spring.stiffness).toBeGreaterThan(0);
      expect(spring.damping).toBeGreaterThan(0);
      expect(spring.mass).toBeGreaterThan(0);
      expect(spring.useNativeDriver).toBe(true);

      const full = resolveGhdsMotion(kind, {reduceMotion: false});
      expect(full.useNativeDriver).toBe(true);
      expect(full.maxFlashHz).toBe(0);
      expect(full.maxRotationDeg).toBe(0);
      expect(full.anticipationMs + full.mainMs + full.settleMs).toBe(full.totalDurationMs);
      if (kind === 'voiceBreath') {
        expect(full.cyclePeriodMs).toBeGreaterThanOrEqual(2200);
        expect(full.maxFrequencyHz).toBeLessThan(0.5);
      }

      const reduced = resolveGhdsMotion(kind, {reduceMotion: true});
      expect(reduced.reduceMotion).toBe(true);
      expect(reduced.fallbackKind).toBe('static_fade');
      expect(reduced.totalDurationMs).toBeLessThanOrEqual(220);
      expect(reduced.anticipationMs).toBe(0);
      expect(reduced.settleMs).toBe(0);
      expect(reduced.useNativeDriver).toBe(true);
    }

    // 적대적 입력 방어
    const hostileDurations = [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -500,
      999999,
      -0,
    ];
    for (const bad of hostileDurations) {
      const breath = resolveGhdsMotion('voiceBreath', {
        reduceMotion: false,
        durationOverrideMs: bad,
        intensity: bad,
      });
      expect(breath.cyclePeriodMs).toBeGreaterThanOrEqual(2200);
      expect(breath.cyclePeriodMs).toBeLessThanOrEqual(2800);
      expect(Number.isFinite(breath.clampedIntensity)).toBe(true);
      expect(Object.is(breath.clampedIntensity, -0)).toBe(false);

      const reduced = resolveGhdsMotion('pageTurn', {
        reduceMotion: true,
        durationOverrideMs: bad,
      });
      expect(reduced.totalDurationMs).toBeGreaterThanOrEqual(0);
      expect(reduced.totalDurationMs).toBeLessThanOrEqual(220);
    }

    const fallbackNull = resolveGhdsMotion(null as never, null);
    expect(fallbackNull.kind).toBe('calmArrival');
    expect(fallbackNull.useNativeDriver).toBe(true);

    // resolveGhdsEasing 어댑터 검증
    const fakeEasing = {
      quad: (t: number) => t * t,
      cubic: (t: number) => t * t * t,
      sin: (t: number) => Math.sin(t),
      out: (fn: (t: number) => number) => (t: number) => 1 - fn(1 - t),
      inOut: (fn: (t: number) => number) => fn,
      bezier: (x1: number, y1: number, x2: number, y2: number) => (t: number) =>
        (x1 + y1 + x2 + y2) * 0 + t,
    };
    expect(typeof resolveGhdsEasing(fakeEasing, 'hanjiUnfold')).toBe('function');
    expect(typeof resolveGhdsEasing(fakeEasing, 'reduceFade')).toBe('function');
    expect(typeof resolveGhdsEasing(fakeEasing, 'breathSine')).toBe('function');
    expect(typeof resolveGhdsEasing(fakeEasing, 'sealLanding')).toBe('function');
    expect(typeof resolveGhdsEasing(fakeEasing, 'gentleOut')).toBe('function');
  });

  test('[GHDS-05] GHDS SSOT 모듈 및 GHDS 프리미티브 무상업 순수성 검증 (ParentStack 상업 침투 0건)', () => {
    const dsFiles = [
      'design-system/ghdsTokens.ts',
      'design-system/ghdsMotion.ts',
      'design-system/index.ts',
      'ui/ghds/GhdsText.tsx',
      'ui/ghds/GhdsBackBar.tsx',
      'ui/ghds/GhdsPressable.tsx',
      'navigation/backRegistry.ts',
    ];
    const forbiddenImports =
      /(?:ChildStack|ChildPrintStore|PaidSheet|IAP|Billing|Purchase|Subscription|features\/|copy\/)/i;
    for (const rel of dsFiles) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');
      expect({rel, forbidden: forbiddenImports.test(src)}).toEqual({rel, forbidden: false});
    }
  });

  test('[GHDS-06][H-01][M-02] 5종 상태 opacity 알파 합성 WCAG AAA(>=7.0:1) & inkTrack SC 1.4.11(>=3.0:1) 전수 검증', () => {
    for (const themeName of ['hanji', 'nightOled'] as readonly GhdsThemeName[]) {
      const colors = GHDS_COLORS[themeName];
      for (const stateSpec of Object.values(GHDS_COMPONENT_STATES)) {
        const fg = colors[stateSpec.textToken];
        const bg = colors[stateSpec.surfaceToken];
        const alpha = stateSpec.opacity;

        // 1) 텍스트만 state.opacity 적용 시 알파 합성 명암비
        const effTextOnSurface = compositeHex(fg, bg, alpha);
        const textCr = contrastRatio(effTextOnSurface, bg);
        expect({
          themeName,
          state: stateSpec.state,
          mode: 'text-opacity',
          cr: Number(textCr.toFixed(2)),
          pass: textCr >= 7.0,
        }).toEqual({
          themeName,
          state: stateSpec.state,
          mode: 'text-opacity',
          cr: expect.any(Number),
          pass: true,
        });

        // 2) 컨테이너 전체(배경+텍스트)에 state.opacity 적용해 bgPrimary 위 합성 시 명암비
        const effBgOnPrimary = compositeHex(bg, colors.bgPrimary, alpha);
        const effFgOnPrimary = compositeHex(fg, effBgOnPrimary, alpha);
        const containerCr = contrastRatio(effFgOnPrimary, effBgOnPrimary);
        expect({
          themeName,
          state: stateSpec.state,
          mode: 'container-opacity',
          cr: Number(containerCr.toFixed(2)),
          pass: containerCr >= 7.0,
        }).toEqual({
          themeName,
          state: stateSpec.state,
          mode: 'container-opacity',
          cr: expect.any(Number),
          pass: true,
        });
      }

      // M-02: inkTrack 진행 트랙 SC 1.4.11 >= 3.0:1 (bgPrimary & bgSecondary 양면)
      for (const bgKey of ['bgPrimary', 'bgSecondary'] as const) {
        const cr = contrastRatio(colors.inkTrack, colors[bgKey]);
        expect({
          themeName,
          pair: `inkTrack on ${bgKey}`,
          cr: Number(cr.toFixed(2)),
          pass: cr >= 3.0,
        }).toEqual({
          themeName,
          pair: `inkTrack on ${bgKey}`,
          cr: expect.any(Number),
          pass: true,
        });
      }
    }
  });

  test('[GHDS-07][H-02] 드리프트 린터 4종 적대적 우회 차단 (템플릿 색상 · RN delay · useNativeDriver+비네이티브 스타일 · 비-elder fontSize<18)', () => {
    // 1) 템플릿 리터럴 동적 색상 보간
    const tplColor =
      'const a = `#${r}ff00`; const b = `#F5EFE6${alpha}`; const c = `rgba(10, 20, 30, ${alpha})`;';
    const tplHits = lintGhdsSource(tplColor, 'probe/tplColor.tsx');
    expect(tplHits.filter(v => v.rule === 'RAW_COLOR').length).toBeGreaterThanOrEqual(3);

    // 2) RN 표준 Animated.timing({ delay: 300 }) 매직 숫자
    const rnDelay =
      'Animated.timing(val, { toValue: 1, duration: GHDS_DURATIONS.pageTurnGlideMs, delay: 300, useNativeDriver: true });';
    const delayHits = lintGhdsSource(rnDelay, 'probe/rnDelay.tsx');
    expect(delayHits.some(v => v.rule === 'MAGIC_MOTION' && v.detail.includes('delay: 300'))).toBe(
      true,
    );

    // 3) useNativeDriver: true + 비-네이티브 스타일 바인딩 (backgroundColor / width / height / borderWidth / boxWidth)
    const nonNativeStyle1 = `
      const progress = new Animated.Value(0);
      Animated.timing(progress, { toValue: 1, duration: GHDS_DURATIONS.pageTurnGlideMs, useNativeDriver: true });
      const bg = progress.interpolate({ inputRange: [0, 1], outputRange: [GHDS_COLORS.hanji.bgPrimary, GHDS_COLORS.hanji.bgSecondary] });
      const el = <Animated.View style={{ backgroundColor: bg }} />;
    `;
    const nnHits1 = lintGhdsSource(nonNativeStyle1, 'probe/nn1.tsx');
    expect(nnHits1.some(v => v.rule === 'SENIOR_SAFETY_REGRESSION')).toBe(true);

    const nonNativeStyle2 = `
      const anim = new Animated.Value(0);
      Animated.timing(anim, { toValue: 100, duration: GHDS_DURATIONS.pageTurnGlideMs, useNativeDriver: true });
      const el = <Animated.View style={{ width: anim, height: anim, borderWidth: anim }} />;
    `;
    const nnHits2 = lintGhdsSource(nonNativeStyle2, 'probe/nn2.tsx');
    expect(nnHits2.filter(v => v.rule === 'SENIOR_SAFETY_REGRESSION').length).toBeGreaterThanOrEqual(
      3,
    );

    const nonNativeStyle3 = `
      Animated.timing(boxWidth, { toValue: 100, duration: GHDS_DURATIONS.pageTurnGlideMs, useNativeDriver: true });
    `;
    const nnHits3 = lintGhdsSource(nonNativeStyle3, 'probe/nn3.tsx');
    expect(nnHits3.some(v => v.rule === 'SENIOR_SAFETY_REGRESSION')).toBe(true);

    // 4) 기본 옵션에서 비-elder* 스타일 키 및 인라인 <Text style={{ fontSize: 14 }}> 탐지 (child*/sealGlyph만 예외)
    const sneakFont = `
      const styles = StyleSheet.create({
        title: { fontSize: 14 },
        childNote: { fontSize: 14 },
        sealGlyph: { fontSize: 16 },
      });
      const inline = <Text style={{ fontSize: 15 }}>안내</Text>;
    `;
    const fontHits = lintGhdsSource(sneakFont, 'probe/sneakFont.tsx');
    expect(
      fontHits.filter(v => v.rule === 'SENIOR_SAFETY_REGRESSION' && v.detail.includes('fontSize'))
        .length,
    ).toBe(2);
  });

  test('[GHDS-08][M-01][L-03] GHDS-v1.md ↔ 코드 SSOT 1:1 정합 · 전 52토큰 OKLCH 수학 검산 · 문서 일반 서술 금지어 0건', () => {
    const srgbToLinear = (c: number) =>
      c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const hexToOklch = (hex: string): string => {
      const [r, g, b] = hexToRgb(hex).map(v => srgbToLinear(v / 255));
      const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
      const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
      const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
      const cbrt = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), 1 / 3);
      const l_ = cbrt(l);
      const m_ = cbrt(m);
      const s_ = cbrt(s);
      const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
      const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
      const b_ = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
      const C = Math.sqrt(a * a + b_ * b_);
      const H = C < 1e-6 ? 0 : ((Math.atan2(b_, a) * 180) / Math.PI + 360) % 360;
      return `oklch(${L.toFixed(4)} ${C.toFixed(4)} ${H.toFixed(1)})`;
    };

    const docPath = path.resolve(SRC_ROOT, '../../docs/design-system/GHDS-v1.md');
    expect(fs.existsSync(docPath)).toBe(true);
    const doc = fs.readFileSync(docPath, 'utf8');
    const hanjiSectionStart = doc.indexOf('### 3.1');
    const nightSectionStart = doc.indexOf('### 3.2');
    const section4Start = doc.indexOf('## 4.');
    expect(hanjiSectionStart).toBeGreaterThan(-1);
    expect(nightSectionStart).toBeGreaterThan(hanjiSectionStart);
    expect(section4Start).toBeGreaterThan(nightSectionStart);
    const themeSections: Record<GhdsThemeName, string> = {
      hanji: doc.slice(hanjiSectionStart, nightSectionStart),
      nightOled: doc.slice(nightSectionStart, section4Start),
    };

    // 1) 전 52개 컬러 토큰 OKLCH 수학 1:1 일치 + 각 테마 섹션 내 27/27 키 1:1 등재 확인
    for (const themeName of ['hanji', 'nightOled'] as readonly GhdsThemeName[]) {
      const theme = GHDS_THEMES[themeName];
      const section = themeSections[themeName];
      for (const [key, val] of Object.entries(theme)) {
        if (key === 'name' || key === 'displayName') {
          continue;
        }
        expect({themeName, key, inDoc: section.includes(`\`${key}\``)}).toEqual({
          themeName,
          key,
          inDoc: true,
        });
        if (typeof val === 'object' && val !== null && 'hex' in val) {
          const expectedOklch = hexToOklch(val.hex);
          expect({themeName, key, oklch: val.oklch}).toEqual({
            themeName,
            key,
            oklch: expectedOklch,
          });
          expect({themeName, key, oklchInDoc: section.includes(expectedOklch)}).toEqual({
            themeName,
            key,
            oklchInDoc: true,
          });
        }
      }
    }

    // 2) GHDS_SPRINGS(voiceBreath 포함) · GHDS_SPACING · GHDS_DURATIONS 핵심 키 문서 등재
    for (const springKey of Object.keys(GHDS_SPRINGS)) {
      expect({springKey, inDoc: doc.includes(`GHDS_SPRINGS.${springKey}`)}).toEqual({
        springKey,
        inDoc: true,
      });
    }
    for (const spacingKey of Object.keys(GHDS_SPACING)) {
      expect({spacingKey, inDoc: doc.includes(spacingKey)}).toEqual({
        spacingKey,
        inDoc: true,
      });
    }
    for (const durationKey of [
      'petalDurationMinMs',
      'petalDurationMaxMs',
      'calmArrivalFirstTenSecMs',
      'interviewTickMs',
      'interviewMaxDurationMs',
      'standByClockPollMs',
      'voiceRecordTickMs',
      'copyFeedbackShortMs',
      'copyFeedbackMs',
      'connectionBannerMs',
      'otpResendCooldownMs',
      'otpValidWindowMs',
    ]) {
      expect({durationKey, inDoc: doc.includes(durationKey)}).toEqual({
        durationKey,
        inDoc: true,
      });
    }

    // 3) L-03: 문서 일반 서술(금지어 정책 인용 줄 제외)에 38종+7종 금지어 잔존 0건
    const nonPolicyLines = doc
      .split('\n')
      .filter(
        line =>
          !line.includes('구독·압박 카피 및 금지어') &&
          !line.includes('금지어') &&
          !line.includes('주석 금지어'),
      );
    const bodyText = nonPolicyLines.join('\n');
    expect(bodyText.includes('테스트')).toBe(false);
    expect(bodyText.includes('깜빡')).toBe(false);
    expect(bodyText.includes('구독')).toBe(false);
    expect(bodyText.includes('매월')).toBe(false);
    expect(bodyText.includes('양장본')).toBe(false);
    expect(bodyText.includes('프리뷰')).toBe(false);
    expect(bodyText.includes('안심')).toBe(false);
  });

  test('[GHDS-09][L-01][L-02] reduceFade 실전 적용 · resolveGhdsEasing null 방어 · ackButtonPressed surfacePressed 정합', () => {
    // L-01a: resolveGhdsEasing 적대적/null 공급자 방어 (TypeError 0건)
    const fallbackFn1 = resolveGhdsEasing(null as never, 'hanjiUnfold');
    const fallbackFn2 = resolveGhdsEasing({} as never, 'reduceFade');
    expect(fallbackFn1(0.5)).toBe(0.5);
    expect(fallbackFn2(0.25)).toBe(0.25);

    // L-01b: 3개 촉각 컴포넌트의 reduceMotion 분기가 reduceFade를 사용
    for (const rel of [
      'ui/tactile/HanjiSpreadTransitionView.tsx',
      'ui/tactile/WarmSealCelebrationBanner.tsx',
      'ui/tactile/ElderCalmArrivalCue.tsx',
    ]) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');
      expect({rel, usesReduceFade: src.includes("resolveGhdsEasing(Easing, 'reduceFade')")}).toEqual(
        {rel, usesReduceFade: true},
      );
    }

    // L-02: ElderCalmArrivalCue ackButtonPressed가 surfacePressed 정본 사용
    const cueSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/tactile/ElderCalmArrivalCue.tsx'), 'utf8');
    expect(cueSrc).toMatch(/ackButtonPressed:\s*\{\s*backgroundColor:\s*GHDS_COLORS\.hanji\.surfacePressed/);
  });

  test('[GHDS-10][v1.1] 레거시 핵심 3화면(홈·음성 녹음·가족 초대) + 야간 OLED 동반 화면 + GHDS 프리미티브 드리프트 0건 GREEN', () => {
    const v11Targets: readonly {rel: string; opts: LintGhdsOptions}[] = [
      {
        rel: 'features/frame/ParentLivingFrameScreen.tsx',
        opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true},
      },
      {
        rel: 'features/frame/StandByDeskFrameView.tsx',
        opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true},
      },
      {
        rel: 'features/interview/SundayInterviewScreen.tsx',
        opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true},
      },
      {
        rel: 'features/link/ConnectScreen.tsx',
        opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true},
      },
      {
        rel: 'ui/ghds/GhdsText.tsx',
        opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true},
      },
      {
        rel: 'ui/ghds/GhdsBackBar.tsx',
        opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true},
      },
    ];

    const byFile: Record<string, readonly GhdsDriftViolation[]> = {};
    for (const target of v11Targets) {
      const fullPath = path.join(SRC_ROOT, target.rel);
      expect(fs.existsSync(fullPath)).toBe(true);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const found = lintGhdsSource(raw, target.rel, target.opts);
      if (found.length > 0) {
        byFile[target.rel] = found;
      }
    }

    expect(byFile).toEqual({});
  });

  test('[GHDS-11][v1.1] v1.1 레거시 토큰·타이머·터치 우회 Negative Controls 및 GHDS-v1.md v1.1.0 부록 1:1 정합', () => {
    // 1) v1.1 확장 린터 Negative Controls (레거시 토큰·매직 타이머·Text20 size·하드코딩 터치·SSOT 미참조 탐지)
    const legacyProbe = `
      import {hybridColors} from '../../theme/hybridTokens';
      import {color} from '../../ui/tokens';
      const bg = hybridColors.cottonHanji;
      const sub = color.inkSub;
      setInterval(() => {}, 1000);
      const a = <Text20 size={28}>제목</Text20>;
      const b = <StageAButton minHeight={52} />;
    `;
    const probeHits = lintGhdsSource(legacyProbe, 'probe/legacyScreen.tsx', {
      seniorStrictFile: true,
      disallowLegacyTokens: true,
      requireGhdsSsot: true,
    });
    expect(probeHits.some(v => v.detail.includes('legacy-token-import'))).toBe(true);
    expect(probeHits.some(v => v.detail.includes('legacy-token-ref:hybridColors.cottonHanji'))).toBe(true);
    expect(probeHits.some(v => v.detail.includes('legacy-token-ref:color.inkSub'))).toBe(true);
    expect(probeHits.some(v => v.detail === 'magic-timer-ms:1000')).toBe(true);
    expect(probeHits.some(v => v.detail.includes('legacy-text20-size'))).toBe(true);
    expect(probeHits.some(v => v.detail === 'hardcoded-touch-prop:minHeight={52}')).toBe(true);
    expect(probeHits.some(v => v.detail === 'missing-ghds-ssot-import')).toBe(true);

    // 2) v1.1 신규 시니어 타이포 역할 안전 불변식
    expect(GHDS_TYPOGRAPHY.roles.elderTitleLarge.fontSize).toBeGreaterThanOrEqual(18);
    expect(GHDS_TYPOGRAPHY.roles.elderTitleCompact.fontSize).toBeGreaterThanOrEqual(18);
    expect(GHDS_TYPOGRAPHY.roles.elderCodeDisplay.fontSize).toBeGreaterThanOrEqual(18);
    expect(GHDS_TYPOGRAPHY.roles.elderCodeDisplayOneLine.fontSize).toBeGreaterThanOrEqual(18);
    expect(GHDS_SPACING.touchElderRecord).toBeGreaterThanOrEqual(GHDS_SPACING.touchMin);
    expect(GHDS_DURATIONS.interviewTickMs).toBe(1000);
    expect(GHDS_DURATIONS.interviewMaxDurationMs).toBe(180000);
    expect(GHDS_DURATIONS.standByClockPollMs).toBe(30000);

    // 3) GHDS-v1.md §7 v1.1.0 이관 부록 1:1 정합
    const docPath = path.resolve(SRC_ROOT, '../../docs/design-system/GHDS-v1.md');
    const doc = fs.readFileSync(docPath, 'utf8');
    expect(doc).toContain("GHDS_VERSION = '1.2.0'");
    expect(doc).toContain('## 7. GHDS v1.1 이관 부록');
    expect(doc).toContain('## 8. GHDS v1.2 이관 부록');
    for (const key of [
      'elderTitleLarge',
      'elderTitleCompact',
      'elderCodeDisplay',
      'elderCodeDisplayOneLine',
      'ParentLivingFrameScreen.tsx',
      'StandByDeskFrameView.tsx',
      'SundayInterviewScreen.tsx',
      'ConnectScreen.tsx',
    ]) {
      expect({key, inDoc: doc.includes(key)}).toEqual({key, inDoc: true});
    }
  });

  test('[GHDS-12][v1.2] 자녀 서브화면 전면(22화면·모달·섹션·크롬 + ChildStack + GhdsPressable) 드리프트 0건 GREEN', () => {
    const v12ChildTargets: readonly {rel: string; opts: LintGhdsOptions}[] = [
      {rel: 'app/ChildStack.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'app/ChildChrome.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/ChildHome.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/ChildAlbumScreen.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/ChildPrintStoreScreen.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/FamilySeasonalCalendarSection.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/MilestoneCoverShowcase.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'ui/stageA/MagazineSpreadModal.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/ChildDialectPolishSheet.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/ChildDigitalPassSheet.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/ChildCheerSheet.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/ChildHomeEmpty.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/NewConnectionBanner.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/TitleDupNotice.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/ChildGate.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/ChildLogin.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/RelationScreen.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/ChildCodeScreen.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/ChildWaitScreen.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/ChildSettings.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/ChildAppInfo.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/ChildPgPolicyScreen.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/ChildNotifyPrompt.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/child/FamilyPushRow.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'shared/CodeShow.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'ui/ghds/GhdsPressable.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
    ];

    const byFile: Record<string, readonly GhdsDriftViolation[]> = {};
    for (const target of v12ChildTargets) {
      const fullPath = path.join(SRC_ROOT, target.rel);
      expect(fs.existsSync(fullPath)).toBe(true);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const found = lintGhdsSource(raw, target.rel, target.opts);
      if (found.length > 0) {
        byFile[target.rel] = found;
      }
    }

    expect(byFile).toEqual({});
  });

  test('[GHDS-13][v1.2][L-01][L-02] v1.2 확장 Negative Controls(CSS 명명색·fontWeight·ds.touch) · L-01/L-02 해소 · GHDS-v1.md v1.2.0 1:1 정합', () => {
    // 1) v1.2 확장 Negative Controls
    const v12Probe = `
      const styles = {
        badColor: { backgroundColor: 'white', color: 'black' },
        badWeight: { fontWeight: '700' },
        badLegacy: { minHeight: ds.touch.child.primary, gap: ds.space.between.child },
      };
      const lim = FONT_SCALE_MAX;
    `;
    const hits = lintGhdsSource(v12Probe, 'probe/v12Probe.tsx', {
      disallowLegacyTokens: true,
      requireGhdsSsot: true,
    });
    expect(hits.filter(v => v.detail.startsWith('css-named-color:')).length).toBeGreaterThanOrEqual(2);
    expect(hits.some(v => v.detail.startsWith('raw-font-weight:'))).toBe(true);
    expect(hits.some(v => v.detail === 'legacy-token-ref:ds.touch.child')).toBe(true);
    expect(hits.some(v => v.detail === 'legacy-token-ref:ds.space.between')).toBe(true);
    expect(hits.some(v => v.detail === 'legacy-token-ref:FONT_SCALE_MAX')).toBe(true);

    // 2) L-01: GhdsBackBar가 elderFixedChromeMaxFontScale(1.5)를 직접 참조
    const backBarSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/ghds/GhdsBackBar.tsx'), 'utf8');
    expect(backBarSrc).toContain('GHDS_TYPOGRAPHY.invariants.elderFixedChromeMaxFontScale');
    expect(backBarSrc).not.toContain('childMaxFontScale');

    // 3) L-02: GHDS-v1.md 본문 버전(v1.2) 및 pressed @0.88 정밀 명암비(8.79:1 / 11.62:1) 1:1 정합
    const docPath = path.resolve(SRC_ROOT, '../../docs/design-system/GHDS-v1.md');
    const doc = fs.readFileSync(docPath, 'utf8');
    expect(doc).not.toContain('GHDS v1.0');
    expect(doc).toContain('8.79:1');
    expect(doc).toContain('11.62:1');
    expect(doc).not.toContain('8.71:1');
    expect(doc).not.toContain('`@0.88` `11.58:1`');
    expect(doc).not.toContain('(`8.71:1` / `11.58:1`');
    for (const key of [
      'elderFixedChromeMaxFontScale',
      'elderSerifBody',
      'childSubtitle',
      'childMetaLabel',
      'childCaption',
      'childSealMicro',
      'touchChildMin',
      'touchChildPrimary',
      'tabBarHeight',
      'milestoneCoverCard',
      'GhdsPressable',
      'ChildHome.tsx',
      'ChildAlbumScreen.tsx',
      'ChildPrintStoreScreen.tsx',
      'FamilySeasonalCalendarSection.tsx',
      'MilestoneCoverShowcase.tsx',
      'MagazineSpreadModal.tsx',
    ]) {
      expect({key, inDoc: doc.includes(key)}).toEqual({key, inDoc: true});
    }
  });

  test('[GHDS-14][v1.2-R2][M-01][L-01][L-02] 멀티문 타이머 우회 차단 · surfacePressed/@0.88 AAA 전수 · accentWarmDot 정밀 명암비 1:1 정합', () => {
    // 1) L-01: 세미콜론 포함 멀티라인 콜백 setTimeout/setInterval 매직 숫자 탐지 + 정상 상수 무오탐
    const timerProbe = `
      import {GHDS_DURATIONS} from '../../design-system';
      setTimeout(() => { a(); b(); }, 2500);
      setInterval(() => { tick(); log(); }, 1_000);
      setTimeout(() => { retry(); }, 60 * 1000);
    `;
    const timerHits = lintGhdsSource(timerProbe, 'probe/multiStmtTimer.tsx', {
      disallowLegacyTokens: true,
      requireGhdsSsot: true,
    });
    expect(timerHits.filter(v => v.rule === 'MAGIC_MOTION').length).toBe(3);

    const safeTimerProbe = `
      import {GHDS_DURATIONS} from '../../design-system';
      setTimeout(() => { a(); b(); }, GHDS_DURATIONS.copyFeedbackMs);
      const cut = raw.slice(0, 6);
    `;
    const safeHits = lintGhdsSource(safeTimerProbe, 'probe/safeTimer.tsx', {
      disallowLegacyTokens: true,
      requireGhdsSsot: true,
    });
    expect(safeHits).toEqual([]);

    // 2) M-01: hanji surfacePressed 및 surfaceElevated @0.88 위 textPrimary/textSecondary/textError AAA >= 7.0:1
    const h = GHDS_COLORS.hanji;
    for (const fgKey of ['textPrimary', 'textSecondary', 'textError'] as const) {
      const crPressedSurface = contrastRatio(h[fgKey], h.surfacePressed);
      expect({pair: `${fgKey}/surfacePressed`, cr: Number(crPressedSurface.toFixed(2)), pass: crPressedSurface >= 7.0}).toEqual({
        pair: `${fgKey}/surfacePressed`,
        cr: expect.any(Number),
        pass: true,
      });
      const crPressedOpacity = contrastRatio(
        compositeHex(h[fgKey], h.surfaceElevated, GHDS_COMPONENT_STATES.pressed.opacity),
        h.surfaceElevated,
      );
      expect({pair: `${fgKey}@0.88/surfaceElevated`, cr: Number(crPressedOpacity.toFixed(2)), pass: crPressedOpacity >= 7.0}).toEqual({
        pair: `${fgKey}@0.88/surfaceElevated`,
        cr: expect.any(Number),
        pass: true,
      });
    }

    // 3) L-02: GHDS-v1.md §3.1/§3.2 accentWarmDot 정밀 Python 명암비(5.13/4.57, 10.63/9.61) 1:1 정합
    const docPath = path.resolve(SRC_ROOT, '../../docs/design-system/GHDS-v1.md');
    const doc = fs.readFileSync(docPath, 'utf8');
    expect(doc).toContain('`5.13:1` (`bgPrimary`), `4.57:1` (`bgSecondary`)');
    expect(doc).toContain('`10.63:1` (`bgPrimary`), `9.61:1` (`bgSecondary`)');
    expect(doc).not.toContain('`5.06:1`');
    expect(doc).not.toContain('`4.51:1`');
    expect(doc).not.toContain('`10.80:1`');
    expect(doc).not.toContain('`9.76:1`');
  });

  test('[GHDS-15][Wave1B+2B-1] 신규 인앱 PG 정책 뷰어 · RoleSelect · WarmHeartEchoBanner · 4계절 시드 드리프트 0건 GREEN', () => {
    const wave1bTargets: readonly {rel: string; opts: LintGhdsOptions}[] = [
      {rel: 'features/child/ChildPgPolicyScreen.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'shared/pgPolicyContent.ts', opts: {disallowLegacyTokens: true}},
      {rel: 'data/fourSeasonFamilySeed.ts', opts: {disallowLegacyTokens: true}},
      {rel: 'features/link/RoleSelect.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'ui/tactile/WarmHeartEchoBanner.tsx', opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/frame/ParentLivingFrameScreen.tsx', opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/frame/ParentMoreSheet.tsx', opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/frame/StandByDeskFrameView.tsx', opts: {seniorStrictFile: true, disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'features/home/ChildPrintStoreScreen.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
      {rel: 'ui/stageA/MagazineSpreadModal.tsx', opts: {disallowLegacyTokens: true, requireGhdsSsot: true}},
    ];
    const byFile: Record<string, readonly GhdsDriftViolation[]> = {};
    for (const target of wave1bTargets) {
      const fullPath = path.join(SRC_ROOT, target.rel);
      expect(fs.existsSync(fullPath)).toBe(true);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const found = lintGhdsSource(raw, target.rel, target.opts);
      if (found.length > 0) {
        byFile[target.rel] = found;
      }
    }
    expect(byFile).toEqual({});
  });
});

export {};
