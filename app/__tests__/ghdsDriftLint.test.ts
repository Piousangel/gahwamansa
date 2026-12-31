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

/**
 * GHDS v1.0 5대 디자인·모션 드리프트 자동 린트 엔진.
 */
export function lintGhdsSource(
  rawSource: string,
  fileLabel: string,
  options: LintGhdsOptions = {},
): readonly GhdsDriftViolation[] {
  const violations: GhdsDriftViolation[] = [];
  const code = stripComments(rawSource);

  // 1) Raw Hex / RGBA / OKLCH 리터럴 금지 (ghdsTokens.ts 외부)
  if (!options.allowRawColors) {
    const hexHits = code.match(/['"`]#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})['"`]/g) ?? [];
    for (const hit of hexHits) {
      violations.push({rule: 'RAW_COLOR', file: fileLabel, detail: `raw-hex:${hit}`});
    }
    const fnColorHits = code.match(/\b(?:rgba?|hsla?|oklch)\(\s*[\d.,%\s/]+\)/gi) ?? [];
    for (const hit of fnColorHits) {
      violations.push({rule: 'RAW_COLOR', file: fileLabel, detail: `raw-color-fn:${hit}`});
    }
  }

  // 2) 비규격 Magic Duration / Easing 금지 (ghdsMotion.ts 외부)
  if (!options.allowMotionPrimitives) {
    const magicDurationRe =
      /\b(?:duration|durationMs|periodMs|delayMs|autoSettleAfterMs|anticipationMs|impactMs|settleMs|glideMs|firstTenSecDurationMs)\s*:\s*([1-9]\d*)\b/g;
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
    if (hasBorderWidth && hasDirectionalBorder && hasRadius) {
      violations.push({
        rule: 'ILLEGAL_RN_BORDER',
        file: fileLabel,
        detail: 'mixed-borderWidth-directional-borderRadius',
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

  // 4) 시니어 안전 수치 회귀 금지 (fontSize < 18, 호흡 주기 < 2200ms, useNativeDriver: false / 비호환 속성)
  const seniorStyleBlockRe =
    /\b(?:elder\w*|guidance|ack\w*|senior\w*)\s*:\s*\{([^{}]*)\}/gi;
  for (const m of code.matchAll(seniorStyleBlockRe)) {
    const body = m[1];
    for (const fm of body.matchAll(/\bfontSize\s*:\s*(\d+(?:\.\d+)?)\b/g)) {
      const size = Number(fm[1]);
      if (size < 18) {
        violations.push({
          rule: 'SENIOR_SAFETY_REGRESSION',
          file: fileLabel,
          detail: `senior-fontSize-too-small:${size}`,
        });
      }
    }
  }
  if (options.seniorStrictFile) {
    for (const fm of code.matchAll(/\bfontSize\s*:\s*(\d+(?:\.\d+)?)\b/g)) {
      const size = Number(fm[1]);
      if (size < 18) {
        violations.push({
          rule: 'SENIOR_SAFETY_REGRESSION',
          file: fileLabel,
          detail: `strict-senior-fontSize-too-small:${size}`,
        });
      }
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
  const nonNativeAnimatedRe =
    /\bAnimated\.(?:timing|spring)\(\s*(?:width|height|top|left|right|bottom|margin\w*|padding\w*|backgroundColor|borderColor|borderWidth)\b/g;
  for (const m of code.matchAll(nonNativeAnimatedRe)) {
    violations.push({
      rule: 'SENIOR_SAFETY_REGRESSION',
      file: fileLabel,
      detail: `non-native-driver-prop:${m[0]}`,
    });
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

describe('GHDS v1.0 — Heirloom Senior Warmth Design & Motion System 드리프트 자동 린트 & SSOT 검증', () => {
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

    // 3) 불법 RN 보더 혼합 & 1px 보더 위반
    const badBorder = `
      const styles = {
        illegalCard: { borderWidth: 2, borderBottomWidth: 4, borderRadius: 12 },
        wireframeBox: { borderWidth: 1, borderRadius: 8 },
      };
    `;
    const borderHits = lintGhdsSource(badBorder, 'probe/badBorder.tsx');
    expect(borderHits.some(v => v.detail === 'mixed-borderWidth-directional-borderRadius')).toBe(true);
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
    expect(GHDS_VERSION).toBe('1.0.0');
    expect(SUNDAY_FORBIDDEN_WORDS_38.length).toBeGreaterThanOrEqual(38);
    expect(GHDS_TYPOGRAPHY.invariants.elderMinFontSizePt).toBeGreaterThanOrEqual(18);
    expect(GHDS_TYPOGRAPHY.invariants.elderRecommendedBodyPt).toBeGreaterThanOrEqual(20);
    expect(GHDS_TYPOGRAPHY.invariants.elderMaxFontScale).toBeGreaterThanOrEqual(2.0);
    expect(GHDS_SPACING.touchMin).toBeGreaterThanOrEqual(48);
    expect(GHDS_SPACING.touchGapMin).toBeGreaterThanOrEqual(12);
    expect(GHDS_RADIUS.capsule).toBe(999);

    // 시니어 타이포 역할 전수 >= 18pt 검증
    const elderRoles = [
      GHDS_TYPOGRAPHY.roles.elderDisplay,
      GHDS_TYPOGRAPHY.roles.elderTitle,
      GHDS_TYPOGRAPHY.roles.elderHeading,
      GHDS_TYPOGRAPHY.roles.elderStatus,
      GHDS_TYPOGRAPHY.roles.elderBody,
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

  test('[GHDS-05] GHDS SSOT 모듈 무상업 순수성 검증 (ParentStack 상업 침투 0건)', () => {
    const dsFiles = [
      'design-system/ghdsTokens.ts',
      'design-system/ghdsMotion.ts',
      'design-system/index.ts',
    ];
    const forbiddenImports =
      /(?:ChildStack|ChildPrintStore|PaidSheet|IAP|Billing|Purchase|Subscription|features\/|copy\/)/i;
    for (const rel of dsFiles) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');
      expect({rel, forbidden: forbiddenImports.test(src)}).toEqual({rel, forbidden: false});
    }
  });
});

export {};
