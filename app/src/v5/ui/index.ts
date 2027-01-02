/**
 * 가화만사성 v5.0 UI 통합 인덱스 (어르신 전용 / 자녀 전용 명시적 분리 export).
 *
 * [경계 준수 규칙 — ParentStack 오염 0%]
 * - ParentStack(어르신 화면)은 반드시 `./senior` (또는 개별 `Senior*` / `seniorAccessibilityTokens`)만 import합니다.
 * - ChildStack(자녀 화면)은 `./child` (또는 아래 자녀 전용 export)를 import합니다.
 */

// === 1. 어르신(ParentStack) 전용 2.0x 초접근성 토큰 & 컴포넌트 ===
export {
  DEFAULT_SENIOR_BACK_LABEL,
  MIN_SENIOR_BODY_SP,
  MIN_SENIOR_GAP_DP,
  MIN_SENIOR_PRIMARY_CTA_DP,
  MIN_SENIOR_TITLE_SP,
  MIN_SENIOR_TOUCH_DP,
  SENIOR_AAA_COLOR_PAIRS,
  SENIOR_HEADER_STACK_SCALE_THRESHOLD,
  SENIOR_MAX_FONT_SCALE,
  SENIOR_PALETTE,
  SENIOR_PRIMARY_BUTTON_TONES,
  SeniorLargeBackHeader,
  SeniorPrimaryButton,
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
  type SeniorLargeBackHeaderProps,
  type SeniorPrimaryButtonProps,
  type SeniorPrimaryButtonTone,
  type SeniorScaleMetrics,
  type SeniorScaleOptions,
  type TouchTargetCheckResult,
  type WcagContrastAuditResult,
} from './senior';

// === 2. 자녀(ChildStack) 전용 에디토리얼 타임라인 · 10초 가족 초대장 컴포넌트 ===
export {
  ALLOWED_CHILD_INVITE_HOSTS,
  CHILD_EDITORIAL_TIMELINE_STACK_SCOPE,
  CHILD_INVITE_SHARE_STACK_SCOPE,
  ChildEditorialTimelineCard,
  ChildInviteShareCard,
  DEFAULT_CHILD_INVITE_HOST,
  TIMELINE_KIND_META,
  buildChildInviteCopyPayload,
  buildEditorialTimelineSummary,
  buildOneTapSeniorInviteUrl,
  formatInviteCodeDisplay,
  formatTimelineDuration,
  normalizeSixDigitInviteCode,
  type ChildEditorialTimelineCardProps,
  type ChildInviteShareCardProps,
  type ChildInviteShareChannel,
  type ChildInviteSharePayload,
  type ChildInviteShareResult,
  type ChildTimelineItem,
  type ChildTimelineMomentKind,
  type EditorialTimelineSummary,
  type TimelineKindVisualMeta,
} from './child';
