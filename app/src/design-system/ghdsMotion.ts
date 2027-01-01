/**
 * 가화만사성 모션·연출 문법 정본 (GHDS v1.2 Motion & Staging Grammar).
 * - 100% 비-상업 순수 TS 모듈: 부모·자녀 화면 및 단위 검증 환경 어디서나 안전하게 사용한다.
 * - 시니어 안전 불변식: 호흡 주기 >= 2200ms, 점멸 0Hz(maxFlashHz = 0), 과회전 0도,
 *   종이꽃 최대 6조각, 동작 줄이기(reduceMotion) <= 220ms 정적 온기·투명도 폴백,
 *   useNativeDriver: true GPU 합성 속성(opacity, transform) 전용.
 */
export type GhdsMotionKind = 'voiceBreath' | 'pageTurn' | 'waxSealStamp' | 'calmArrival';

export type GhdsEasingKey =
  | 'hanjiUnfold'
  | 'reduceFade'
  | 'gentleOut'
  | 'breathSine'
  | 'sealLanding';

export interface GhdsSpringSpec {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  readonly useNativeDriver: true;
}

export const GHDS_SENIOR_SAFETY_LIMITS = {
  minBreathCycleMs: 2200,
  maxBreathCycleMs: 2800,
  maxFlashHz: 0,
  maxSafeCycleHz: 0.5,
  maxScaleAmplitude: 0.08,
  maxTranslateDp: 14,
  maxRotationDeg: 0,
  maxPetalCount: 6,
  reduceMotionFadeMs: 160,
  reduceMotionMaxFadeMs: 220,
  orbSlotSizeDp: 84,
  maxSafeBookletPages: 10000,
  allowedNativeDriverProps: ['opacity', 'transform'] as const,
} as const;

export const GHDS_SPRINGS: Record<GhdsMotionKind, GhdsSpringSpec> = {
  voiceBreath: {
    stiffness: 72,
    damping: 18,
    mass: 1.2,
    useNativeDriver: true,
  },
  pageTurn: {
    stiffness: 165,
    damping: 24,
    mass: 1.0,
    useNativeDriver: true,
  },
  waxSealStamp: {
    stiffness: 210,
    damping: 22,
    mass: 1.05,
    useNativeDriver: true,
  },
  calmArrival: {
    stiffness: 140,
    damping: 24,
    mass: 1.05,
    useNativeDriver: true,
  },
} as const;

export const GHDS_DURATIONS = {
  breathRecordingMs: 2200,
  breathPlayingMs: 2600,
  breathIdleMs: 2800,
  breathStaggerStepMs: 320,
  pageTurnAnticipationMs: 60,
  pageTurnOpenGlideMs: 200,
  pageTurnGlideMs: 220,
  pageTurnOpenSettleMs: 80,
  pageTurnSettleMs: 100,
  photoCrossfadeMs: 320,
  hapticDoublePulseGapMs: 90,
  sealAnticipationMs: 120,
  sealImpactMs: 280,
  sealSettleMs: 420,
  sealAutoSettleMs: 3600,
  petalDelayStepBaseMs: 80,
  petalDurationMinMs: 620,
  petalDurationMaxMs: 700,
  calmArrivalAnticipationMs: 60,
  calmArrivalGlideMs: 220,
  calmArrivalSettleMs: 100,
  calmArrivalFirstTenSecMs: 10000,
  interviewTickMs: 1000,
  interviewMaxDurationMs: 180000,
  standByClockPollMs: 30000,
  voiceRecordTickMs: 200,
  copyFeedbackShortMs: 2000,
  copyFeedbackMs: 2500,
  connectionBannerMs: 6000,
  otpResendCooldownMs: 60000,
  otpValidWindowMs: 600000,
  reduceMotionFadeMs: 160,
  reduceMotionMaxFadeMs: 220,
} as const;

export const GHDS_PETAL_TIMINGS = [
  {delayMs: 80, durationMs: 620},
  {delayMs: 140, durationMs: 660},
  {delayMs: 200, durationMs: 680},
  {delayMs: 260, durationMs: 640},
  {delayMs: 310, durationMs: 700},
  {delayMs: 350, durationMs: 700},
] as const;

export const GHDS_EASINGS = {
  hanjiUnfold: [0.22, 1, 0.36, 1] as readonly [number, number, number, number],
  reduceFade: [0.25, 0.1, 0.25, 1] as readonly [number, number, number, number],
  gentleOut: [0.25, 0.46, 0.45, 0.94] as readonly [number, number, number, number],
  breathSine: [0.37, 0, 0.63, 1] as readonly [number, number, number, number],
  sealLanding: [0.215, 0.61, 0.355, 1] as readonly [number, number, number, number],
} as const;

export interface GhdsEasingProvider<TBezier = (t: number) => number> {
  readonly quad: (t: number) => number;
  readonly cubic: (t: number) => number;
  readonly sin: (t: number) => number;
  readonly out: (fn: (t: number) => number) => (t: number) => number;
  readonly inOut: (fn: (t: number) => number) => (t: number) => number;
  readonly bezier: (x1: number, y1: number, x2: number, y2: number) => TBezier;
}

const LINEAR_EASING = (t: number): number => t;

/**
 * React Native / Reanimated Easing 객체를 주입받아 GHDS 정본 이징 함수를 반환한다.
 * 컴포넌트 내부에 매직 베지어·이징 조합이 흩어지지 않도록 단일 진입점으로 통합하며,
 * 비정상 또는 null 공급자 주입 시 예외 없이 선형 이징으로 안전 폴백한다.
 */
export function resolveGhdsEasing<TBezier = (t: number) => number>(
  easingApi: GhdsEasingProvider<TBezier> | null | undefined,
  key: GhdsEasingKey,
): ((t: number) => number) | TBezier {
  if (!easingApi || typeof easingApi !== 'object') {
    return LINEAR_EASING;
  }
  switch (key) {
    case 'hanjiUnfold': {
      if (typeof easingApi.bezier !== 'function') {
        return LINEAR_EASING;
      }
      const [x1, y1, x2, y2] = GHDS_EASINGS.hanjiUnfold;
      return easingApi.bezier(x1, y1, x2, y2);
    }
    case 'reduceFade': {
      if (typeof easingApi.bezier !== 'function') {
        return LINEAR_EASING;
      }
      const [x1, y1, x2, y2] = GHDS_EASINGS.reduceFade;
      return easingApi.bezier(x1, y1, x2, y2);
    }
    case 'breathSine':
      if (typeof easingApi.inOut !== 'function' || typeof easingApi.sin !== 'function') {
        return LINEAR_EASING;
      }
      return easingApi.inOut(easingApi.sin);
    case 'sealLanding':
      if (typeof easingApi.out !== 'function' || typeof easingApi.cubic !== 'function') {
        return LINEAR_EASING;
      }
      return easingApi.out(easingApi.cubic);
    case 'gentleOut':
    default:
      if (typeof easingApi.out !== 'function' || typeof easingApi.quad !== 'function') {
        return LINEAR_EASING;
      }
      return easingApi.out(easingApi.quad);
  }
}

export interface ResolveGhdsMotionOptions {
  readonly reduceMotion?: boolean | null;
  readonly durationOverrideMs?: number | null;
  readonly intensity?: number | null;
}

export interface ResolvedGhdsMotion {
  readonly kind: GhdsMotionKind;
  readonly reduceMotion: boolean;
  readonly useNativeDriver: true;
  readonly fallbackKind: 'static_fade' | 'full_heirloom';
  readonly spring: GhdsSpringSpec;
  readonly easingKey: GhdsEasingKey;
  readonly bezier: readonly [number, number, number, number];
  readonly anticipationMs: number;
  readonly mainMs: number;
  readonly settleMs: number;
  readonly totalDurationMs: number;
  readonly cyclePeriodMs: number | null;
  readonly maxFrequencyHz: number;
  readonly maxFlashHz: 0;
  readonly maxRotationDeg: 0;
  readonly clampedIntensity: number;
  readonly allowedProperties: readonly ['opacity', 'transform'];
}

function normalizeZero(n: number): number {
  return n === 0 ? 0 : n;
}

function resolveMotionKind(kind: unknown): GhdsMotionKind {
  if (
    kind === 'voiceBreath' ||
    kind === 'pageTurn' ||
    kind === 'waxSealStamp' ||
    kind === 'calmArrival'
  ) {
    return kind;
  }
  return 'calmArrival';
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return normalizeZero(fallback);
  }
  if (value <= min) {
    return normalizeZero(min);
  }
  if (value >= max) {
    return normalizeZero(max);
  }
  return normalizeZero(value);
}

/**
 * GHDS 모션 규격 단일 해석기.
 * - NaN / Infinity / -Infinity / null / undefined / 비객체 인자 등 적대적 입력을 안전 기본값으로 수렴시킨다.
 * - reduceMotion=true 시 최대 220ms 이하(기본 160ms) 정적 온기·투명도 페이드로 강제 폴백한다.
 */
export function resolveGhdsMotion(
  kind: GhdsMotionKind,
  options?: ResolveGhdsMotionOptions | null,
): ResolvedGhdsMotion {
  const safeKind = resolveMotionKind(kind);
  const safeOpts = options && typeof options === 'object' ? options : {};
  const reduceMotion = Boolean(safeOpts.reduceMotion);
  const clampedIntensity = clampFinite(safeOpts.intensity, 0, 1, 0.72);
  const spring = GHDS_SPRINGS[safeKind];

  if (reduceMotion) {
    const fadeMs = Math.round(
      clampFinite(
        safeOpts.durationOverrideMs,
        0,
        GHDS_SENIOR_SAFETY_LIMITS.reduceMotionMaxFadeMs,
        GHDS_DURATIONS.reduceMotionFadeMs,
      ),
    );
    return {
      kind: safeKind,
      reduceMotion: true,
      useNativeDriver: true,
      fallbackKind: 'static_fade',
      spring,
      easingKey: 'reduceFade',
      bezier: GHDS_EASINGS.reduceFade,
      anticipationMs: 0,
      mainMs: fadeMs,
      settleMs: 0,
      totalDurationMs: fadeMs,
      cyclePeriodMs: null,
      maxFrequencyHz: 0,
      maxFlashHz: 0,
      maxRotationDeg: 0,
      clampedIntensity,
      allowedProperties: GHDS_SENIOR_SAFETY_LIMITS.allowedNativeDriverProps,
    };
  }

  if (safeKind === 'voiceBreath') {
    const periodMs = Math.round(
      clampFinite(
        safeOpts.durationOverrideMs,
        GHDS_SENIOR_SAFETY_LIMITS.minBreathCycleMs,
        GHDS_SENIOR_SAFETY_LIMITS.maxBreathCycleMs,
        GHDS_DURATIONS.breathPlayingMs,
      ),
    );
    const anticipationMs = Math.round(periodMs * 0.18);
    const mainMs = Math.round(periodMs * 0.44);
    const settleMs = periodMs - anticipationMs - mainMs;
    return {
      kind: safeKind,
      reduceMotion: false,
      useNativeDriver: true,
      fallbackKind: 'full_heirloom',
      spring,
      easingKey: 'breathSine',
      bezier: GHDS_EASINGS.breathSine,
      anticipationMs,
      mainMs,
      settleMs,
      totalDurationMs: periodMs,
      cyclePeriodMs: periodMs,
      maxFrequencyHz: Number((1000 / periodMs).toFixed(3)),
      maxFlashHz: 0,
      maxRotationDeg: 0,
      clampedIntensity,
      allowedProperties: GHDS_SENIOR_SAFETY_LIMITS.allowedNativeDriverProps,
    };
  }

  if (safeKind === 'pageTurn') {
    const anticipationMs = GHDS_DURATIONS.pageTurnAnticipationMs;
    const mainMs = Math.round(
      clampFinite(safeOpts.durationOverrideMs, 160, 320, GHDS_DURATIONS.pageTurnGlideMs),
    );
    const settleMs = GHDS_DURATIONS.pageTurnSettleMs;
    return {
      kind: safeKind,
      reduceMotion: false,
      useNativeDriver: true,
      fallbackKind: 'full_heirloom',
      spring,
      easingKey: 'hanjiUnfold',
      bezier: GHDS_EASINGS.hanjiUnfold,
      anticipationMs,
      mainMs,
      settleMs,
      totalDurationMs: anticipationMs + mainMs + settleMs,
      cyclePeriodMs: null,
      maxFrequencyHz: 0,
      maxFlashHz: 0,
      maxRotationDeg: 0,
      clampedIntensity,
      allowedProperties: GHDS_SENIOR_SAFETY_LIMITS.allowedNativeDriverProps,
    };
  }

  if (safeKind === 'waxSealStamp') {
    const anticipationMs = GHDS_DURATIONS.sealAnticipationMs;
    const mainMs = Math.round(
      clampFinite(safeOpts.durationOverrideMs, 180, 380, GHDS_DURATIONS.sealImpactMs),
    );
    const settleMs = GHDS_DURATIONS.sealSettleMs;
    return {
      kind: safeKind,
      reduceMotion: false,
      useNativeDriver: true,
      fallbackKind: 'full_heirloom',
      spring,
      easingKey: 'sealLanding',
      bezier: GHDS_EASINGS.sealLanding,
      anticipationMs,
      mainMs,
      settleMs,
      totalDurationMs: anticipationMs + mainMs + settleMs,
      cyclePeriodMs: null,
      maxFrequencyHz: 0,
      maxFlashHz: 0,
      maxRotationDeg: 0,
      clampedIntensity,
      allowedProperties: GHDS_SENIOR_SAFETY_LIMITS.allowedNativeDriverProps,
    };
  }

  const anticipationMs = GHDS_DURATIONS.calmArrivalAnticipationMs;
  const mainMs = Math.round(
    clampFinite(safeOpts.durationOverrideMs, 160, 320, GHDS_DURATIONS.calmArrivalGlideMs),
  );
  const settleMs = GHDS_DURATIONS.calmArrivalSettleMs;
  return {
    kind: 'calmArrival',
    reduceMotion: false,
    useNativeDriver: true,
    fallbackKind: 'full_heirloom',
    spring,
    easingKey: 'hanjiUnfold',
    bezier: GHDS_EASINGS.hanjiUnfold,
    anticipationMs,
    mainMs,
    settleMs,
    totalDurationMs: anticipationMs + mainMs + settleMs,
    cyclePeriodMs: null,
    maxFrequencyHz: 0,
    maxFlashHz: 0,
    maxRotationDeg: 0,
    clampedIntensity,
    allowedProperties: GHDS_SENIOR_SAFETY_LIMITS.allowedNativeDriverProps,
  };
}
