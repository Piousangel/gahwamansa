/**
 * 가화만사성 v5.0 빨간 X 0% · 따뜻한 동백/벚꽃 꽃잎 축하 파티클 계산기 (petalCelebration).
 * - 어르신 눈부심과 어지럼증을 방지하기 위해 최대 8개 이하의 느리고 포근한 낙하 곡선만 생성한다.
 * - 브랜드 색상: 동백(#B84A39), 황금 온기(#E8B86D), 한지 연벚꽃(#E9B8B3)만 사용하며,
 *   원색 적색 경고·빨간 X·오답 흔들림을 0%로 차단한다.
 * - OS Reduce Motion 활성 시 움직이는 꽃잎 대신 정적인 따뜻한 테두리 광택(220ms 디졸브)으로 자동 전환한다.
 */
import {
  SENIOR_BRAND_MOTION_COLORS,
  SENIOR_MAX_TILT_DEG,
  SENIOR_REDUCE_MOTION_DISSOLVE_MS,
  clampNumber,
  easeGentleOut,
} from './seniorMotionPolicy';

export const MAX_CELEBRATION_PETALS = 8 as const;
export const DEFAULT_CELEBRATION_PETAL_COUNT = 6 as const;

export const PETAL_COLOR_CAMELLIA = SENIOR_BRAND_MOTION_COLORS.camellia;
export const PETAL_COLOR_WARM_GOLD = SENIOR_BRAND_MOTION_COLORS.warmGold;
export const PETAL_COLOR_SOFT_BLOSSOM = '#E9B8B3' as const;

export const PETAL_CELEBRATION_PALETTE = [
  PETAL_COLOR_CAMELLIA,
  PETAL_COLOR_WARM_GOLD,
  PETAL_COLOR_SOFT_BLOSSOM,
] as const;

const APPROVED_CELEBRATION_COLOR_SET = new Set<string>(
  PETAL_CELEBRATION_PALETTE.map(hex => hex.toUpperCase()),
);

export const PETAL_MAX_SWAY_ROTATION_DEG = SENIOR_MAX_TILT_DEG;
export const PETAL_MAX_OPACITY = 0.84 as const;
export const PETAL_FALL_DURATION_RANGE_MS = {
  min: 1850,
  max: 2550,
} as const;

export type PetalColorHex = (typeof PETAL_CELEBRATION_PALETTE)[number];
export type PetalKind = 'camellia' | 'warm_gold' | 'blossom';
export type PetalTheme = 'mixed' | 'camellia' | 'blossom';
export type CelebrationVisualMode =
  | 'drifting_petals'
  | 'static_warm_border_glow';
export type CelebrationFeedbackKind =
  | 'correct_celebration'
  | 'gentle_encouragement';

export interface CelebrationPetalSpec {
  readonly id: string;
  readonly kind: PetalKind;
  readonly color: PetalColorHex;
  readonly startXRatio: number;
  readonly swayAmplitudePx: number;
  readonly swayDirection: 1 | -1;
  readonly fallDistancePx: number;
  readonly maxRotationDeg: number;
  readonly sizePx: number;
  readonly delayMs: number;
  readonly durationMs: number;
  readonly maxOpacity: number;
}

export interface PetalSamplePoint {
  readonly progress: number;
  readonly xOffsetPx: number;
  readonly yOffsetPx: number;
  readonly rotationDeg: number;
  readonly opacity: number;
  readonly isActive: boolean;
}

export interface StaticWarmBorderGlow {
  readonly enabled: boolean;
  readonly borderColor:
    | typeof PETAL_COLOR_WARM_GOLD
    | typeof PETAL_COLOR_CAMELLIA;
  readonly backgroundTint: typeof SENIOR_BRAND_MOTION_COLORS.hanjiBg;
  readonly borderWidthDp: number;
  readonly glowOpacity: number;
  readonly transitionDurationMs: typeof SENIOR_REDUCE_MOTION_DISSOLVE_MS;
  readonly isStatic: true;
}

export interface PetalCelebrationPlan {
  readonly mode: CelebrationVisualMode;
  readonly feedbackKind: CelebrationFeedbackKind;
  readonly hasRedX: false;
  readonly hasErrorShake: false;
  readonly maxPetalCap: typeof MAX_CELEBRATION_PETALS;
  readonly petals: readonly CelebrationPetalSpec[];
  readonly staticBorderGlow: StaticWarmBorderGlow;
  readonly accessibleAnnouncementKo: string;
}

export interface PetalCelebrationOptions {
  readonly count?: number;
  readonly reduceMotion?: boolean;
  readonly feedbackKind?: CelebrationFeedbackKind;
  readonly theme?: PetalTheme;
}

interface PetalSeedTemplate {
  readonly startXRatio: number;
  readonly swayAmplitudePx: number;
  readonly swayDirection: 1 | -1;
  readonly fallDistancePx: number;
  readonly maxRotationDeg: number;
  readonly sizePx: number;
  readonly delayMs: number;
  readonly durationMs: number;
  readonly maxOpacity: number;
}

/** 결정적(deterministic) 8개 한지 꽃잎 궤적 시드 — 느리고 눈부심 없는 포근한 낙하 */
const PETAL_SEED_TEMPLATES: readonly PetalSeedTemplate[] = [
  {
    startXRatio: 0.14,
    swayAmplitudePx: 10,
    swayDirection: 1,
    fallDistancePx: 142,
    maxRotationDeg: 10,
    sizePx: 15,
    delayMs: 0,
    durationMs: 2100,
    maxOpacity: 0.82,
  },
  {
    startXRatio: 0.27,
    swayAmplitudePx: 12,
    swayDirection: -1,
    fallDistancePx: 158,
    maxRotationDeg: 12,
    sizePx: 14,
    delayMs: 90,
    durationMs: 2300,
    maxOpacity: 0.8,
  },
  {
    startXRatio: 0.4,
    swayAmplitudePx: 9,
    swayDirection: 1,
    fallDistancePx: 148,
    maxRotationDeg: 11,
    sizePx: 16,
    delayMs: 160,
    durationMs: 1950,
    maxOpacity: 0.84,
  },
  {
    startXRatio: 0.52,
    swayAmplitudePx: 11,
    swayDirection: -1,
    fallDistancePx: 164,
    maxRotationDeg: 13,
    sizePx: 15,
    delayMs: 60,
    durationMs: 2400,
    maxOpacity: 0.8,
  },
  {
    startXRatio: 0.64,
    swayAmplitudePx: 10,
    swayDirection: 1,
    fallDistancePx: 150,
    maxRotationDeg: 12,
    sizePx: 17,
    delayMs: 210,
    durationMs: 2200,
    maxOpacity: 0.82,
  },
  {
    startXRatio: 0.76,
    swayAmplitudePx: 13,
    swayDirection: -1,
    fallDistancePx: 160,
    maxRotationDeg: 14,
    sizePx: 14,
    delayMs: 130,
    durationMs: 2500,
    maxOpacity: 0.78,
  },
  {
    startXRatio: 0.86,
    swayAmplitudePx: 8,
    swayDirection: -1,
    fallDistancePx: 138,
    maxRotationDeg: 9,
    sizePx: 15,
    delayMs: 280,
    durationMs: 2050,
    maxOpacity: 0.8,
  },
  {
    startXRatio: 0.34,
    swayAmplitudePx: 11,
    swayDirection: 1,
    fallDistancePx: 154,
    maxRotationDeg: 11,
    sizePx: 13,
    delayMs: 340,
    durationMs: 2450,
    maxOpacity: 0.76,
  },
] as const;

function resolvePetalKindAndColor(
  index: number,
  theme: PetalTheme,
): {readonly kind: PetalKind; readonly color: PetalColorHex} {
  if (theme === 'camellia') {
    return index % 2 === 0
      ? {kind: 'camellia', color: PETAL_COLOR_CAMELLIA}
      : {kind: 'warm_gold', color: PETAL_COLOR_WARM_GOLD};
  }
  if (theme === 'blossom') {
    return index % 2 === 0
      ? {kind: 'blossom', color: PETAL_COLOR_SOFT_BLOSSOM}
      : {kind: 'warm_gold', color: PETAL_COLOR_WARM_GOLD};
  }
  const slot = index % 3;
  if (slot === 0) {
    return {kind: 'camellia', color: PETAL_COLOR_CAMELLIA};
  }
  if (slot === 1) {
    return {kind: 'warm_gold', color: PETAL_COLOR_WARM_GOLD};
  }
  return {kind: 'blossom', color: PETAL_COLOR_SOFT_BLOSSOM};
}

/**
 * 따뜻한 꽃잎 축하 또는 다정한 격려 연출 계획을 생성한다.
 * - 꽃잎 개수는 절대 8개를 초과하지 않는다 (1..8).
 * - OS Reduce Motion 활성 또는 다정한 격려(gentle_encouragement) 시
 *   정적 따뜻한 테두리 광택(static_warm_border_glow)으로 전환한다.
 * - 빨간 X 및 흔들림은 항상 false로 불변 보장된다.
 */
export function createPetalCelebrationPlan(
  options: PetalCelebrationOptions = {},
): PetalCelebrationPlan {
  const reduceMotion = Boolean(options.reduceMotion);
  const feedbackKind: CelebrationFeedbackKind =
    options.feedbackKind ?? 'correct_celebration';
  const theme: PetalTheme = options.theme ?? 'mixed';

  if (feedbackKind === 'gentle_encouragement') {
    return {
      mode: 'static_warm_border_glow',
      feedbackKind,
      hasRedX: false,
      hasErrorShake: false,
      maxPetalCap: MAX_CELEBRATION_PETALS,
      petals: [],
      staticBorderGlow: {
        enabled: true,
        borderColor: PETAL_COLOR_WARM_GOLD,
        backgroundTint: SENIOR_BRAND_MOTION_COLORS.hanjiBg,
        borderWidthDp: 3,
        glowOpacity: 0.72,
        transitionDurationMs: SENIOR_REDUCE_MOTION_DISSOLVE_MS,
        isStatic: true,
      },
      accessibleAnnouncementKo: '천천히 다시 골라 보셔도 괜찮아요',
    };
  }

  if (reduceMotion) {
    return {
      mode: 'static_warm_border_glow',
      feedbackKind,
      hasRedX: false,
      hasErrorShake: false,
      maxPetalCap: MAX_CELEBRATION_PETALS,
      petals: [],
      staticBorderGlow: {
        enabled: true,
        borderColor: PETAL_COLOR_WARM_GOLD,
        backgroundTint: SENIOR_BRAND_MOTION_COLORS.hanjiBg,
        borderWidthDp: 3,
        glowOpacity: 0.78,
        transitionDurationMs: SENIOR_REDUCE_MOTION_DISSOLVE_MS,
        isStatic: true,
      },
      accessibleAnnouncementKo: '참 잘하셨어요, 따뜻한 빛으로 축하드려요',
    };
  }

  const requestedCount =
    typeof options.count === 'number' && Number.isFinite(options.count)
      ? Math.round(options.count)
      : DEFAULT_CELEBRATION_PETAL_COUNT;
  const clampedCount = Math.max(
    1,
    Math.min(MAX_CELEBRATION_PETALS, requestedCount),
  );

  const petals: CelebrationPetalSpec[] = PETAL_SEED_TEMPLATES.slice(
    0,
    clampedCount,
  ).map((seed, idx) => {
    const palette = resolvePetalKindAndColor(idx, theme);
    return {
      id: `gahwa-petal-${idx}`,
      kind: palette.kind,
      color: palette.color,
      startXRatio: seed.startXRatio,
      swayAmplitudePx: seed.swayAmplitudePx,
      swayDirection: seed.swayDirection,
      fallDistancePx: seed.fallDistancePx,
      maxRotationDeg: Math.min(
        PETAL_MAX_SWAY_ROTATION_DEG,
        seed.maxRotationDeg,
      ),
      sizePx: seed.sizePx,
      delayMs: seed.delayMs,
      durationMs: clampNumber(
        seed.durationMs,
        PETAL_FALL_DURATION_RANGE_MS.min,
        PETAL_FALL_DURATION_RANGE_MS.max,
      ),
      maxOpacity: Math.min(PETAL_MAX_OPACITY, seed.maxOpacity),
    };
  });

  return {
    mode: 'drifting_petals',
    feedbackKind,
    hasRedX: false,
    hasErrorShake: false,
    maxPetalCap: MAX_CELEBRATION_PETALS,
    petals,
    staticBorderGlow: {
      enabled: false,
      borderColor: PETAL_COLOR_WARM_GOLD,
      backgroundTint: SENIOR_BRAND_MOTION_COLORS.hanjiBg,
      borderWidthDp: 3,
      glowOpacity: 0,
      transitionDurationMs: SENIOR_REDUCE_MOTION_DISSOLVE_MS,
      isStatic: true,
    },
    accessibleAnnouncementKo: '참 잘하셨어요, 따뜻한 동백 꽃잎이 흩날려요',
  };
}

/**
 * 특정 경과 시간(ms)에서의 꽃잎 위치·기울기·투명도를 계산한다.
 * - 부드러운 사인 좌우 흔들림과 감속 낙하, 눈부심 없는 서서히 등장·소멸 곡선을 따른다.
 */
export function samplePetalPosition(
  spec: CelebrationPetalSpec,
  elapsedMs: number,
): PetalSamplePoint {
  const safeElapsed = Number.isFinite(elapsedMs) ? elapsedMs : 0;
  const localMs = safeElapsed - spec.delayMs;
  if (localMs <= 0) {
    return {
      progress: 0,
      xOffsetPx: 0,
      yOffsetPx: 0,
      rotationDeg: 0,
      opacity: 0,
      isActive: false,
    };
  }
  if (localMs >= spec.durationMs) {
    return {
      progress: 1,
      xOffsetPx: 0,
      yOffsetPx: spec.fallDistancePx,
      rotationDeg: 0,
      opacity: 0,
      isActive: false,
    };
  }

  const progress = clampNumber(localMs / spec.durationMs, 0, 1);
  const easedFall = easeGentleOut(progress);
  const swayWave = Math.sin(progress * Math.PI * 2) * spec.swayDirection;
  const xOffsetPx = Number((swayWave * spec.swayAmplitudePx).toFixed(2));
  const yOffsetPx = Number((easedFall * spec.fallDistancePx).toFixed(2));
  const rotationDeg = Number(
    clampNumber(
      swayWave * spec.maxRotationDeg,
      -PETAL_MAX_SWAY_ROTATION_DEG,
      PETAL_MAX_SWAY_ROTATION_DEG,
    ).toFixed(2),
  );

  let envelope = 1;
  if (progress < 0.18) {
    envelope = progress / 0.18;
  } else if (progress > 0.76) {
    envelope = (1 - progress) / 0.24;
  }
  const opacity = Number(
    clampNumber(envelope * spec.maxOpacity, 0, PETAL_MAX_OPACITY).toFixed(3),
  );

  return {
    progress: Number(progress.toFixed(4)),
    xOffsetPx,
    yOffsetPx,
    rotationDeg,
    opacity,
    isActive: true,
  };
}

/** 승인된 따뜻한 한지·동백·황금 팔레트 색상인지 확인한다 (원색 경고 적색 0%). */
export function isApprovedWarmCelebrationColor(hex: string): boolean {
  return APPROVED_CELEBRATION_COLOR_SET.has(hex.trim().toUpperCase());
}

/** 축하/격려 계획에 빨간 X, 오답 흔들림, 과다 꽃잎, 미승인 경고색이 0건인지 검증한다. */
export function isZeroRedXCelebrationPlan(plan: PetalCelebrationPlan): boolean {
  if (plan.hasRedX || plan.hasErrorShake) {
    return false;
  }
  if (plan.petals.length > MAX_CELEBRATION_PETALS) {
    return false;
  }
  if (!isApprovedWarmCelebrationColor(plan.staticBorderGlow.borderColor)) {
    return false;
  }
  for (const petal of plan.petals) {
    if (!isApprovedWarmCelebrationColor(petal.color)) {
      return false;
    }
    if (
      Math.abs(petal.maxRotationDeg) > PETAL_MAX_SWAY_ROTATION_DEG ||
      petal.maxOpacity > PETAL_MAX_OPACITY
    ) {
      return false;
    }
  }
  return true;
}
