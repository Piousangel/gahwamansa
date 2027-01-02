/**
 * 가화만사성 v5.0 어르신 멀미 0% 모션 정책 및 Reduce Motion 존중 헬퍼.
 * - 급가속·흔들림·백색 플래시 0% 불변 규칙을 코드 수준에서 강제한다.
 * - 모든 화면 전환·디졸브 지속 시간은 최대 380ms 이하로 제한하며,
 *   OS 동작 줄이기(Reduce Motion) 또는 화면 읽기 활성 시 220ms 투명도 디졸브로 자동 전환한다.
 */

export const SENIOR_MOTION_MAX_DURATION_MS = 380 as const;
export const SENIOR_REDUCE_MOTION_DISSOLVE_MS = 220 as const;
export const SENIOR_MIN_TOUCH_TARGET_DP = 56 as const;
export const SENIOR_MAX_TILT_DEG = 14 as const;

export const SENIOR_BRAND_MOTION_COLORS = {
  hanjiBg: '#F5EFE6',
  camellia: '#B84A39',
  warmGold: '#E8B86D',
  inkText: '#241F1C',
  pineAccent: '#3B4A34',
} as const;

export type SeniorEasingKind = 'gentle_out' | 'warm_in_out' | 'linear_dissolve';

export type SeniorTransitionPresetId =
  | 'fadeOnly'
  | 'hanjiDissolve'
  | 'gentleReveal'
  | 'reduceMotionDissolve';

export interface SeniorTransitionPreset {
  readonly id: SeniorTransitionPresetId;
  readonly durationMs: number;
  readonly easing: SeniorEasingKind;
  readonly opacityOnly: boolean;
  readonly translateYPx: number;
  readonly maxRotationDeg: number;
  readonly allowShake: false;
  readonly allowSuddenAcceleration: false;
  readonly allowFlashWhite: false;
  readonly backgroundColor: typeof SENIOR_BRAND_MOTION_COLORS.hanjiBg;
}

export const SENIOR_MOTION_PRESETS: Readonly<
  Record<SeniorTransitionPresetId, SeniorTransitionPreset>
> = {
  fadeOnly: {
    id: 'fadeOnly',
    durationMs: 280,
    easing: 'warm_in_out',
    opacityOnly: true,
    translateYPx: 0,
    maxRotationDeg: 0,
    allowShake: false,
    allowSuddenAcceleration: false,
    allowFlashWhite: false,
    backgroundColor: SENIOR_BRAND_MOTION_COLORS.hanjiBg,
  },
  hanjiDissolve: {
    id: 'hanjiDissolve',
    durationMs: 320,
    easing: 'gentle_out',
    opacityOnly: true,
    translateYPx: 0,
    maxRotationDeg: 0,
    allowShake: false,
    allowSuddenAcceleration: false,
    allowFlashWhite: false,
    backgroundColor: SENIOR_BRAND_MOTION_COLORS.hanjiBg,
  },
  gentleReveal: {
    id: 'gentleReveal',
    durationMs: 360,
    easing: 'gentle_out',
    opacityOnly: false,
    translateYPx: 6,
    maxRotationDeg: 0,
    allowShake: false,
    allowSuddenAcceleration: false,
    allowFlashWhite: false,
    backgroundColor: SENIOR_BRAND_MOTION_COLORS.hanjiBg,
  },
  reduceMotionDissolve: {
    id: 'reduceMotionDissolve',
    durationMs: SENIOR_REDUCE_MOTION_DISSOLVE_MS,
    easing: 'linear_dissolve',
    opacityOnly: true,
    translateYPx: 0,
    maxRotationDeg: 0,
    allowShake: false,
    allowSuddenAcceleration: false,
    allowFlashWhite: false,
    backgroundColor: SENIOR_BRAND_MOTION_COLORS.hanjiBg,
  },
} as const;

export interface SeniorMotionPolicyInput {
  readonly reduceMotion?: boolean;
  readonly screenReaderEnabled?: boolean;
  readonly requestedPreset?: SeniorTransitionPresetId;
}

export interface ResolvedSeniorMotionPolicy {
  readonly reduceMotionActive: boolean;
  readonly preset: SeniorTransitionPreset;
  readonly durationMs: number;
  readonly opacityOnly: boolean;
  readonly maxTiltDeg: number;
  readonly disableParallax: boolean;
  readonly disableParticles: boolean;
  readonly allowShake: false;
  readonly allowSuddenAcceleration: false;
  readonly allowFlashWhite: false;
}

export interface SeniorMotionSafetyCheckInput {
  readonly durationMs: number;
  readonly maxRotationDeg?: number;
  readonly hasShake?: boolean;
  readonly hasSuddenAcceleration?: boolean;
  readonly hasWhiteFlash?: boolean;
}

/** NaN·Infinity 입력을 안전하게 차단하며 [min, max] 범위로 고정한다. */
export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

/** 어르신 전환 지속 시간 상한(<= 380ms, Reduce Motion 시 <= 220ms)을 강제한다. */
export function clampSeniorDurationMs(
  durationMs: number,
  reduceMotion = false,
): number {
  const cap = reduceMotion
    ? SENIOR_REDUCE_MOTION_DISSOLVE_MS
    : SENIOR_MOTION_MAX_DURATION_MS;
  return Math.round(clampNumber(durationMs, 0, cap));
}

/** 멀미 방지를 위해 기울기·회전 각도를 [-14deg, 14deg] (Reduce Motion 시 0deg)로 제한한다. */
export function clampSeniorRotationDeg(
  deg: number,
  reduceMotion = false,
): number {
  if (reduceMotion) {
    return 0;
  }
  const safe = Number.isFinite(deg) ? deg : 0;
  return Number(
    clampNumber(safe, -SENIOR_MAX_TILT_DEG, SENIOR_MAX_TILT_DEG).toFixed(2),
  );
}

/** 급가속 없는 부드러운 감속 곡선 (Cubic Ease-Out, 오버슈트 0%). */
export function easeGentleOut(t: number): number {
  const x = clampNumber(t, 0, 1);
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

/** 시작과 끝이 모두 잔잔한 코사인 곡선 (Sine In-Out, 멀미 0%). */
export function easeWarmInOut(t: number): number {
  const x = clampNumber(t, 0, 1);
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
}

/** OS Reduce Motion 설정에 따라 표준 값과 축소 모션 값을 안전하게 분기한다. */
export function respectReduceMotion<TStandard, TReduced>(
  reduceMotion: boolean,
  standardValue: TStandard,
  reducedValue: TReduced,
): TStandard | TReduced {
  return reduceMotion ? reducedValue : standardValue;
}

/**
 * 어르신 화면 전환 최종 모션 정책을 결정한다.
 * - OS Reduce Motion 또는 화면 읽기(TalkBack/VoiceOver)가 켜져 있으면
 *   즉시 220ms 순수 투명도 디졸브(이동·기울기·파티클 0)로 전환한다.
 */
export function resolveSeniorMotionPolicy(
  input: SeniorMotionPolicyInput = {},
): ResolvedSeniorMotionPolicy {
  const reduceMotionActive = Boolean(
    input.reduceMotion || input.screenReaderEnabled,
  );

  if (reduceMotionActive) {
    const preset = SENIOR_MOTION_PRESETS.reduceMotionDissolve;
    return {
      reduceMotionActive: true,
      preset,
      durationMs: preset.durationMs,
      opacityOnly: true,
      maxTiltDeg: 0,
      disableParallax: true,
      disableParticles: true,
      allowShake: false,
      allowSuddenAcceleration: false,
      allowFlashWhite: false,
    };
  }

  const presetId = input.requestedPreset ?? 'fadeOnly';
  const preset = SENIOR_MOTION_PRESETS[presetId];
  return {
    reduceMotionActive: false,
    preset,
    durationMs: clampSeniorDurationMs(preset.durationMs, false),
    opacityOnly: preset.opacityOnly,
    maxTiltDeg: SENIOR_MAX_TILT_DEG,
    disableParallax: true,
    disableParticles: false,
    allowShake: false,
    allowSuddenAcceleration: false,
    allowFlashWhite: false,
  };
}

/** 임의의 전환 설정이 어르신 멀미 0% 불변식을 만족하는지 검증한다. */
export function isMotionSafeForSeniors(
  config: SeniorMotionSafetyCheckInput,
): boolean {
  if (
    !Number.isFinite(config.durationMs) ||
    config.durationMs < 0 ||
    config.durationMs > SENIOR_MOTION_MAX_DURATION_MS
  ) {
    return false;
  }
  const rot = config.maxRotationDeg ?? 0;
  if (!Number.isFinite(rot) || Math.abs(rot) > SENIOR_MAX_TILT_DEG) {
    return false;
  }
  if (config.hasShake || config.hasSuddenAcceleration || config.hasWhiteFlash) {
    return false;
  }
  return true;
}
