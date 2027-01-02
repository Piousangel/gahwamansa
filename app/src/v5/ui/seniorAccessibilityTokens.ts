/**
 * 가화만사성 v5.0 어르신 2.0x 초접근성 디자인 규칙 & WCAG AAA 실측 검증기.
 * - 순수 TypeScript 모듈(React/RN 런타임 무의존, ParentStack 100% 안전).
 * - 최소 터치 타깃 56dp+, 기본 본문 >= 20sp, font_scale 2.0 가변 줄높이·패딩(0px 클리핑),
 *   WCAG 2.1 AAA 고대비(>= 7.0:1) 실측 검증 함수를 제공한다.
 */

export const MIN_SENIOR_TOUCH_DP = 56 as const;
export const MIN_SENIOR_PRIMARY_CTA_DP = 64 as const;
export const MIN_SENIOR_BODY_SP = 20 as const;
export const MIN_SENIOR_TITLE_SP = 24 as const;
export const MIN_SENIOR_GAP_DP = 14 as const;
export const SENIOR_MAX_FONT_SCALE = 2.0 as const;
export const SENIOR_HEADER_STACK_SCALE_THRESHOLD = 1.5 as const;

export const WCAG_AAA_MIN_CONTRAST_RATIO = 7.0 as const;
export const WCAG_AA_MIN_CONTRAST_RATIO = 4.5 as const;

/**
 * 가화만사성 한지·동백·묵색·송림 어르신 초접근성 팔레트 정본.
 * - 한지 배경 #F5EFE6 (백색 플래시 0%)
 * - 동백 포인트 #B84A39 (비텍스트 포인트·테두리·장식·아이콘 강조용)
 * - 묵색 본문 #241F1C (on #F5EFE6 = 14.27:1 AAA)
 * - 송림 강조 #3B4A34 (on #F5EFE6 = 8.29:1 AAA, on #FAF6F0 = 8.81:1 AAA)
 */
export const SENIOR_PALETTE = {
  hanjiBackground: '#F5EFE6',
  hanjiSurface: '#EBE2D5',
  hanjiCard: '#FAF6F0',
  hanjiPressed: '#E3D9CA',
  hanjiDivider: '#D9CEBD',
  inkPrimary: '#241F1C',
  inkSecondary: '#3E342C',
  pineAccent: '#3B4A34',
  camelliaPoint: '#B84A39',
  camelliaDeepCta: '#762A18',
  camelliaDeepInk: '#682312',
  onDarkText: '#FAF6F0',
  warmHighlight: '#F5EAE4',
} as const;

export type SeniorColorKey = keyof typeof SENIOR_PALETTE;

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface WcagContrastAuditResult {
  readonly foreground: string;
  readonly background: string;
  readonly ratio: number;
  readonly minRatio: number;
  readonly passesAAA: boolean;
  readonly passesAA: boolean;
}

export interface SeniorColorPairSpec {
  readonly id: string;
  readonly label: string;
  readonly foreground: string;
  readonly background: string;
}

export const SENIOR_AAA_COLOR_PAIRS: readonly SeniorColorPairSpec[] = [
  {
    id: 'ink_on_hanji',
    label: '묵색 본문 / 한지 배경',
    foreground: SENIOR_PALETTE.inkPrimary,
    background: SENIOR_PALETTE.hanjiBackground,
  },
  {
    id: 'ink_on_pressed_hanji',
    label: '묵색 본문 / 눌린 한지 표면',
    foreground: SENIOR_PALETTE.inkPrimary,
    background: SENIOR_PALETTE.hanjiSurface,
  },
  {
    id: 'pine_on_hanji',
    label: '송림 강조 / 한지 배경',
    foreground: SENIOR_PALETTE.pineAccent,
    background: SENIOR_PALETTE.hanjiBackground,
  },
  {
    id: 'pine_on_hanji_card',
    label: '송림 강조 / 밝은 한지 카드 (8.81:1)',
    foreground: SENIOR_PALETTE.pineAccent,
    background: SENIOR_PALETTE.hanjiCard,
  },
  {
    id: 'ink_secondary_on_hanji',
    label: '보조 묵색 / 한지 배경',
    foreground: SENIOR_PALETTE.inkSecondary,
    background: SENIOR_PALETTE.hanjiBackground,
  },
  {
    id: 'camellia_ink_on_hanji',
    label: '동백 딥잉크 / 한지 배경',
    foreground: SENIOR_PALETTE.camelliaDeepInk,
    background: SENIOR_PALETTE.hanjiBackground,
  },
  {
    id: 'cream_on_camellia_cta',
    label: '크림 글자 / 딥 동백 주 버튼',
    foreground: SENIOR_PALETTE.onDarkText,
    background: SENIOR_PALETTE.camelliaDeepCta,
  },
  {
    id: 'cream_on_pine',
    label: '크림 글자 / 송림 버튼 (8.81:1)',
    foreground: SENIOR_PALETTE.onDarkText,
    background: SENIOR_PALETTE.pineAccent,
  },
  {
    id: 'cream_on_ink',
    label: '크림 글자 / 묵색 버튼',
    foreground: SENIOR_PALETTE.onDarkText,
    background: SENIOR_PALETTE.inkPrimary,
  },
] as const;

export interface SeniorScaleOptions {
  readonly baseFontSize?: number;
  readonly fontScale?: number;
  readonly minTouchHeight?: number;
  readonly basePaddingVertical?: number;
  readonly basePaddingHorizontal?: number;
}

export interface SeniorScaleMetrics {
  readonly fontScale: number;
  readonly baseFontSize: number;
  readonly effectiveFontSize: number;
  readonly lineHeight: number;
  readonly lineHeightRatio: number;
  readonly verticalPadding: number;
  readonly horizontalPadding: number;
  readonly minTouchHeight: number;
  readonly hitSlop: {
    readonly top: number;
    readonly bottom: number;
    readonly left: number;
    readonly right: number;
  };
  readonly maxFontSizeMultiplier: number;
  readonly allowVerticalWrap: true;
}

export interface TouchTargetCheckResult {
  readonly width: number;
  readonly height: number;
  readonly minRequired: number;
  readonly valid: boolean;
}

/**
 * #RGB 또는 #RRGGBB 16진수 색상을 0~255 sRGB 성분으로 파싱한다.
 */
export function parseHexColor(hex: string): RgbColor {
  const normalized = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(normalized)) {
    const r = parseInt(normalized[0] + normalized[0], 16);
    const g = parseInt(normalized[1] + normalized[1], 16);
    const b = parseInt(normalized[2] + normalized[2], 16);
    return {r, g, b};
  }
  if (/^[0-9a-fA-F]{6}$/.test(normalized)) {
    const r = parseInt(normalized.slice(0, 2), 16);
    const g = parseInt(normalized.slice(2, 4), 16);
    const b = parseInt(normalized.slice(4, 6), 16);
    return {r, g, b};
  }
  throw new Error(`Invalid hex color: ${hex}`);
}

function linearizeSrgbChannel(channel255: number): number {
  const srgb = channel255 / 255;
  if (srgb <= 0.04045) {
    return srgb / 12.92;
  }
  return Math.pow((srgb + 0.055) / 1.055, 2.4);
}

/**
 * WCAG 2.1 상대 휘도(Relative Luminance, 0.0 ~ 1.0)를 계산한다.
 */
export function computeRelativeLuminance(hex: string): number {
  const {r, g, b} = parseHexColor(hex);
  return (
    0.2126 * linearizeSrgbChannel(r) +
    0.7152 * linearizeSrgbChannel(g) +
    0.0722 * linearizeSrgbChannel(b)
  );
}

/**
 * WCAG 2.1 대비비(1.00 ~ 21.00)를 소수점 둘째 자리 반올림으로 반환한다.
 */
export function computeContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = computeRelativeLuminance(foregroundHex);
  const l2 = computeRelativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const raw = (lighter + 0.05) / (darker + 0.05);
  return Math.round(raw * 100) / 100;
}

/**
 * WCAG AAA(기본 >= 7.0:1) 대비비를 실측 검증한다.
 */
export function validateWcagAaaContrast(
  foregroundHex: string,
  backgroundHex: string,
  minRatio: number = WCAG_AAA_MIN_CONTRAST_RATIO,
): WcagContrastAuditResult {
  const ratio = computeContrastRatio(foregroundHex, backgroundHex);
  return {
    foreground: foregroundHex.toUpperCase(),
    background: backgroundHex.toUpperCase(),
    ratio,
    minRatio,
    passesAAA: ratio >= minRatio,
    passesAA: ratio >= WCAG_AA_MIN_CONTRAST_RATIO,
  };
}

/**
 * 등록된 어르신 정본 텍스트·배경 쌍 전체의 WCAG AAA(>= 7.0:1) 충족 여부를 일괄 감사한다.
 */
export function auditAllSeniorColorPairs(
  pairs: readonly SeniorColorPairSpec[] = SENIOR_AAA_COLOR_PAIRS,
): {
  readonly allPassed: boolean;
  readonly results: readonly (SeniorColorPairSpec & WcagContrastAuditResult)[];
} {
  const results = pairs.map(pair => ({
    ...pair,
    ...validateWcagAaaContrast(pair.foreground, pair.background),
  }));
  return {
    allPassed: results.every(item => item.passesAAA),
    results,
  };
}

/**
 * OS font_scale(1.0 ~ 2.0)에 따른 가변 줄높이·컨테이너 패딩·최소 터치 높이를 계산한다.
 * - 기본 글자 크기는 어르신 가독성 하한(>= 20sp)을 자동 보장한다.
 * - font_scale 2.0에서 한글 받침/초성 잘림(클리핑)이 0px이 되도록 줄높이 비율과
 *   수직 패딩을 여유 있게 확장하고, 고정 height 대신 minTouchHeight + 자동 줄바꿈을 강제한다.
 */
export function computeSeniorScaledMetrics(
  options: SeniorScaleOptions = {},
): SeniorScaleMetrics {
  const rawScale =
    typeof options.fontScale === 'number' && Number.isFinite(options.fontScale)
      ? options.fontScale
      : 1.0;
  const clampedScale = Math.min(SENIOR_MAX_FONT_SCALE, Math.max(1.0, rawScale));

  const requestedBase =
    typeof options.baseFontSize === 'number' && Number.isFinite(options.baseFontSize)
      ? options.baseFontSize
      : MIN_SENIOR_BODY_SP;
  const baseFontSize = Math.max(MIN_SENIOR_BODY_SP, requestedBase);

  // font_scale이 커질수록 한글 행간을 살짝 더 넓혀(1.45 -> 1.55) 2.0x 줄바꿈 시 겹침/클리핑 0px 보장
  const lineHeightRatio = Number((1.45 + (clampedScale - 1.0) * 0.1).toFixed(2));
  const lineHeight = Math.ceil(baseFontSize * lineHeightRatio);
  const effectiveFontSize = Math.round(baseFontSize * clampedScale * 10) / 10;

  const basePadV = Math.max(12, options.basePaddingVertical ?? 14);
  const basePadH = Math.max(16, options.basePaddingHorizontal ?? 20);
  const verticalPadding = Math.round(basePadV + (clampedScale - 1.0) * 6);
  // 매우 큰 글씨(2.0x)에서는 좌우 패딩을 약간 줄여 한 줄에 더 많은 한글 어절이 자연스럽게 들어가게 한다
  const horizontalPadding = Math.max(14, Math.round(basePadH - (clampedScale - 1.0) * 4));

  const floorTouch = Math.max(MIN_SENIOR_TOUCH_DP, options.minTouchHeight ?? MIN_SENIOR_TOUCH_DP);
  const minTouchHeight = Math.max(
    floorTouch,
    Math.round(floorTouch + (clampedScale - 1.0) * 12),
  );

  return {
    fontScale: clampedScale,
    baseFontSize,
    effectiveFontSize,
    lineHeight,
    lineHeightRatio,
    verticalPadding,
    horizontalPadding,
    minTouchHeight,
    hitSlop: {top: 8, bottom: 8, left: 8, right: 8},
    maxFontSizeMultiplier: SENIOR_MAX_FONT_SCALE,
    allowVerticalWrap: true,
  };
}

/**
 * 터치 영역이 어르신 최소 기준(56dp 이상)을 충족하는지 검증하고 안전 보정값을 반환한다.
 */
export function ensureSeniorTouchTarget(
  heightDp: number,
  widthDp: number = MIN_SENIOR_TOUCH_DP,
): TouchTargetCheckResult {
  const safeHeight = Number.isFinite(heightDp) ? heightDp : 0;
  const safeWidth = Number.isFinite(widthDp) ? widthDp : 0;
  const valid = safeHeight >= MIN_SENIOR_TOUCH_DP && safeWidth >= MIN_SENIOR_TOUCH_DP;
  return {
    height: Math.max(MIN_SENIOR_TOUCH_DP, safeHeight),
    width: Math.max(MIN_SENIOR_TOUCH_DP, safeWidth),
    minRequired: MIN_SENIOR_TOUCH_DP,
    valid,
  };
}

/**
 * font_scale 1.5 이상(최대 2.0)에서는 상단 헤더의 되돌리기 버튼과 제목을 세로로 쌓아
 * 0px 클리핑과 넉넉한 터치 여백을 보장한다.
 */
export function shouldStackSeniorHeader(fontScale: number): boolean {
  if (!Number.isFinite(fontScale)) {
    return false;
  }
  return fontScale >= SENIOR_HEADER_STACK_SCALE_THRESHOLD;
}
