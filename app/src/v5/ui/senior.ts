/**
 * 가화만사성 v5.0 어르신(ParentStack) 전용 초접근성 UI 배럴.
 * - ParentStack은 반드시 이 파일(또는 개별 Senior* 파일)만 import하여
 *   자녀(ChildStack) 컴포넌트 유입을 0%로 차단한다.
 */
export {
  MIN_SENIOR_BODY_SP,
  MIN_SENIOR_GAP_DP,
  MIN_SENIOR_PRIMARY_CTA_DP,
  MIN_SENIOR_TITLE_SP,
  MIN_SENIOR_TOUCH_DP,
  SENIOR_AAA_COLOR_PAIRS,
  SENIOR_HEADER_STACK_SCALE_THRESHOLD,
  SENIOR_MAX_FONT_SCALE,
  SENIOR_PALETTE,
  WCAG_AA_MIN_CONTRAST_RATIO,
  WCAG_AAA_MIN_CONTRAST_RATIO,
  auditAllSeniorColorPairs,
  computeContrastRatio,
  computeRelativeLuminance,
  computeSeniorScaledMetrics,
  ensureSeniorTouchTarget,
  parseHexColor,
  shouldStackSeniorHeader,
  validateWcagAaaContrast,
  type RgbColor,
  type SeniorColorKey,
  type SeniorColorPairSpec,
  type SeniorScaleMetrics,
  type SeniorScaleOptions,
  type TouchTargetCheckResult,
  type WcagContrastAuditResult,
} from './seniorAccessibilityTokens';

export {
  SENIOR_PRIMARY_BUTTON_TONES,
  SeniorPrimaryButton,
  type SeniorPrimaryButtonProps,
  type SeniorPrimaryButtonTone,
} from './SeniorPrimaryButton';

export {
  DEFAULT_SENIOR_BACK_LABEL,
  SeniorLargeBackHeader,
  type SeniorLargeBackHeaderProps,
} from './SeniorLargeBackHeader';
