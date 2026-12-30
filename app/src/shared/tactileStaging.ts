import {hybridColors} from '../theme/hybridTokens';

/**
 * 시니어 안전 감성 연출 순수 물리·이징 엔진.
 * - 3단계 연출 아크(Anticipation -> Impact/Breath -> Settle)를 순수 수치로 계산한다.
 * - 느린 호흡 주기(2200~2800ms), 최대 진폭 상한, 0-점멸(< 0.5Hz), 0도 과회전,
 *   동작 줄이기(reduceMotion) 정적 온기·크로스페이드 폴백을 보장한다.
 * - 순수 비-상업 공통 모션 모듈로 부모·자녀 화면 모두에서 안전하게 사용한다.
 */
export const SENIOR_MOTION_SAFETY = {
  minBreathPeriodMs: 2200,
  maxBreathPeriodMs: 2800,
  maxFlashFrequencyHz: 0.5,
  maxScaleAmplitude: 0.08,
  maxTranslateDp: 14,
  maxRotationDeg: 0,
  reduceMotionFadeMs: 160,
  maxConfettiPieces: 6,
} as const;

export const TACTILE_PALETTE = {
  amberCore: '#C77A42',
  amberGlow: '#E89872',
  plumSeal: '#762A18',
  pinePetal: '#56614E',
  hanjiPetal: '#EBE2D5',
  warmCream: hybridColors.warmCream,
  waxInk: hybridColors.waxInk,
  espresso: hybridColors.espresso,
  pressedPaper: hybridColors.pressedPaper,
  recordSoft: hybridColors.recordSoft,
} as const;

export type AmberBreathMode = 'idle' | 'recording' | 'playing';

export interface AmberBreathRingLayer {
  readonly index: number;
  readonly color: string;
  readonly strokeWidth: number;
  readonly phaseDelayMs: number;
  readonly baseScale: number;
  readonly peakScale: number;
  readonly baseOpacity: number;
  readonly peakOpacity: number;
  readonly staticOpacity: number;
}

export interface AmberBreathArc {
  readonly anticipationMs: number;
  readonly breathPeakMs: number;
  readonly settleMs: number;
}

export interface AmberBreathRingSpec {
  readonly mode: AmberBreathMode;
  readonly clampedIntensity: number;
  readonly reduceMotion: boolean;
  readonly animated: boolean;
  readonly periodMs: number;
  readonly maxFrequencyHz: number;
  readonly arc: AmberBreathArc;
  readonly rings: readonly AmberBreathRingLayer[];
  readonly statusLabel: string;
  readonly accessibilityLabel: string;
  readonly textColor: string;
  readonly surfaceColor: string;
}

export type HanjiTransitionDirection = 'next' | 'prev' | 'open';

export interface HanjiSpreadTransitionSpec {
  readonly direction: HanjiTransitionDirection;
  readonly safePageIndex: number;
  readonly safeTotalPages: number;
  readonly progressRatio: number;
  readonly reduceMotion: boolean;
  readonly fallbackKind: 'crossfade' | 'hanji_glide';
  readonly totalDurationMs: number;
  readonly preservesLayoutGeometry: true;
  readonly pageIndicatorLabel: string;
  readonly arc: {
    readonly anticipation: {
      readonly durationMs: number;
      readonly liftOpacity: number;
      readonly translateX: number;
      readonly scale: number;
    };
    readonly glide: {
      readonly durationMs: number;
      readonly fromTranslateX: number;
      readonly toTranslateX: number;
      readonly bezier: readonly [number, number, number, number];
      readonly shadowShiftDp: number;
      readonly fromOpacity: number;
      readonly toOpacity: number;
    };
    readonly settle: {
      readonly durationMs: number;
      readonly finalScale: number;
      readonly finalTranslateX: number;
      readonly finalOpacity: number;
    };
  };
}

export type FamilySealCelebrationKind =
  | 'invite_ready'
  | 'family_connected'
  | 'sunday_saved';

export interface HanjiPetalSpec {
  readonly id: string;
  readonly color: string;
  readonly sizeDp: number;
  readonly startX: number;
  readonly driftX: number;
  readonly driftY: number;
  readonly delayMs: number;
  readonly durationMs: number;
  readonly maxOpacity: number;
}

export interface FamilySealCelebrationSpec {
  readonly kind: FamilySealCelebrationKind;
  readonly reduceMotion: boolean;
  readonly sealColor: string;
  readonly sealInkColor: string;
  readonly titleColor: string;
  readonly bodyColor: string;
  readonly surfaceColor: string;
  readonly sealGlyph: string;
  readonly title: string;
  readonly subtitle: string;
  readonly accessibilityLabel: string;
  readonly arc: {
    readonly anticipationMs: number;
    readonly impactMs: number;
    readonly settleMs: number;
    readonly autoSettleAfterMs: number;
  };
  readonly sealMotion: {
    readonly fromScale: number;
    readonly toScale: number;
    readonly fromOpacity: number;
    readonly toOpacity: number;
  };
  readonly petals: readonly HanjiPetalSpec[];
}

function clampUnit(value: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < 0) {
    return 0;
  }
  if (value > 1) {
    return 1;
  }
  return value;
}

function resolveBreathMode(mode: unknown): AmberBreathMode {
  if (mode === 'recording' || mode === 'playing' || mode === 'idle') {
    return mode;
  }
  return 'idle';
}

function resolveDirection(direction: unknown): HanjiTransitionDirection {
  if (direction === 'next' || direction === 'prev' || direction === 'open') {
    return direction;
  }
  return 'open';
}

function resolveCelebrationKind(kind: unknown): FamilySealCelebrationKind {
  if (kind === 'invite_ready' || kind === 'family_connected' || kind === 'sunday_saved') {
    return kind;
  }
  return 'family_connected';
}

/**
 * 1) 어르신 음성 녹음·재생 호박빛 호흡 파동 링 스펙 계산.
 */
export function computeAmberBreathRings(
  mode: AmberBreathMode,
  intensity: number,
  reduceMotion: boolean,
): AmberBreathRingSpec {
  const safeMode = resolveBreathMode(mode);
  const defaultIntensity = safeMode === 'recording' ? 0.85 : safeMode === 'playing' ? 0.72 : 0.25;
  const clampedIntensity = clampUnit(intensity, defaultIntensity);
  const safeReduce = Boolean(reduceMotion);

  const periodMs =
    safeMode === 'recording'
      ? 2200
      : safeMode === 'playing'
        ? 2600
        : SENIOR_MOTION_SAFETY.maxBreathPeriodMs;

  const anticipationMs = Math.round(periodMs * 0.18);
  const breathPeakMs = Math.round(periodMs * 0.44);
  const settleMs = periodMs - anticipationMs - breathPeakMs;
  const maxFrequencyHz = Number((1000 / periodMs).toFixed(3));
  const animated = !safeReduce && safeMode !== 'idle';

  const scaledAmp = Number(
    (SENIOR_MOTION_SAFETY.maxScaleAmplitude * (0.45 + 0.55 * clampedIntensity)).toFixed(4),
  );

  const ringCount = safeMode === 'idle' ? 2 : 3;
  const ringColors: readonly string[] =
    safeMode === 'recording'
      ? [TACTILE_PALETTE.plumSeal, TACTILE_PALETTE.amberCore, TACTILE_PALETTE.amberGlow]
      : safeMode === 'playing'
        ? [TACTILE_PALETTE.amberCore, TACTILE_PALETTE.amberGlow, TACTILE_PALETTE.plumSeal]
        : [TACTILE_PALETTE.amberCore, TACTILE_PALETTE.amberGlow];

  const rings: AmberBreathRingLayer[] = Array.from({length: ringCount}, (_, idx) => {
    const baseScale = Number((1 + idx * 0.12).toFixed(3));
    const layerAmp = Number((scaledAmp * (1 - idx * 0.15)).toFixed(4));
    const peakScale = animated ? Number((baseScale + layerAmp).toFixed(4)) : baseScale;
    const baseOpacity = Number(Math.max(0.22, 0.56 - idx * 0.14).toFixed(2));
    const peakOpacity = animated
      ? Number(Math.min(0.88, baseOpacity + 0.24 * clampedIntensity + 0.08).toFixed(2))
      : baseOpacity;
    const staticOpacity = Number(Math.max(0.32, 0.72 - idx * 0.16).toFixed(2));

    return {
      index: idx,
      color: ringColors[idx] ?? TACTILE_PALETTE.amberCore,
      strokeWidth: idx === 0 ? 3 : 2,
      phaseDelayMs: animated ? idx * 320 : 0,
      baseScale,
      peakScale,
      baseOpacity,
      peakOpacity,
      staticOpacity,
    };
  });

  const statusLabel =
    safeMode === 'recording'
      ? '따뜻한 호박빛이 이야기를 듣고 있어요'
      : safeMode === 'playing'
        ? '또렷한 목소리를 들려드리고 있어요'
        : '편안하게 말씀하실 준비가 되었어요';

  const accessibilityLabel =
    safeMode === 'recording'
      ? '이야기 녹음 중입니다. 호박빛 호흡 표시가 천천히 켜져 있어요'
      : safeMode === 'playing'
        ? '가족 목소리를 재생하고 있어요'
        : '말씀 시작을 기다리고 있어요';

  return {
    mode: safeMode,
    clampedIntensity,
    reduceMotion: safeReduce,
    animated,
    periodMs,
    maxFrequencyHz,
    arc: {
      anticipationMs,
      breathPeakMs,
      settleMs,
    },
    rings,
    statusLabel,
    accessibilityLabel,
    textColor: safeMode === 'recording' ? TACTILE_PALETTE.waxInk : TACTILE_PALETTE.espresso,
    surfaceColor:
      safeMode === 'recording' ? TACTILE_PALETTE.recordSoft : TACTILE_PALETTE.pressedPaper,
  };
}

/**
 * 2) 가족 엽서·일요 이야기·15쪽 면지 소책자 한지 펼침/페이지 전개 이징 스펙 계산.
 */
export function computeHanjiSpreadTransition(
  direction: HanjiTransitionDirection,
  pageIndex: number,
  totalPages: number,
  reduceMotion: boolean,
): HanjiSpreadTransitionSpec {
  const safeDirection = resolveDirection(direction);
  const safeTotalPages =
    typeof totalPages === 'number' && Number.isFinite(totalPages) && totalPages >= 1
      ? Math.trunc(totalPages)
      : 1;
  const rawPage =
    typeof pageIndex === 'number' && Number.isFinite(pageIndex) ? Math.trunc(pageIndex) : 0;
  const safePageIndex = Math.max(0, Math.min(safeTotalPages - 1, rawPage));
  const progressRatio = Number(((safePageIndex + 1) / safeTotalPages).toFixed(4));
  const safeReduce = Boolean(reduceMotion);
  const pageIndicatorLabel = `${safePageIndex + 1} / ${safeTotalPages}`;

  if (safeReduce) {
    return {
      direction: safeDirection,
      safePageIndex,
      safeTotalPages,
      progressRatio,
      reduceMotion: true,
      fallbackKind: 'crossfade',
      totalDurationMs: SENIOR_MOTION_SAFETY.reduceMotionFadeMs,
      preservesLayoutGeometry: true,
      pageIndicatorLabel,
      arc: {
        anticipation: {
          durationMs: 0,
          liftOpacity: 0.45,
          translateX: 0,
          scale: 1,
        },
        glide: {
          durationMs: SENIOR_MOTION_SAFETY.reduceMotionFadeMs,
          fromTranslateX: 0,
          toTranslateX: 0,
          bezier: [0.25, 0.1, 0.25, 1],
          shadowShiftDp: 0,
          fromOpacity: 0.45,
          toOpacity: 1,
        },
        settle: {
          durationMs: 0,
          finalScale: 1,
          finalTranslateX: 0,
          finalOpacity: 1,
        },
      },
    };
  }

  const anticipationMs = 55;
  const glideMs = safeDirection === 'open' ? 215 : 245;
  const settleMs = safeDirection === 'open' ? 70 : 80;
  const totalDurationMs = anticipationMs + glideMs + settleMs;
  const slideDp =
    safeDirection === 'next' ? 12 : safeDirection === 'prev' ? -12 : 0;
  const anticipationX =
    safeDirection === 'next' ? 4 : safeDirection === 'prev' ? -4 : 0;

  return {
    direction: safeDirection,
    safePageIndex,
    safeTotalPages,
    progressRatio,
    reduceMotion: false,
    fallbackKind: 'hanji_glide',
    totalDurationMs,
    preservesLayoutGeometry: true,
    pageIndicatorLabel,
    arc: {
      anticipation: {
        durationMs: anticipationMs,
        liftOpacity: 0.88,
        translateX: anticipationX,
        scale: 0.992,
      },
      glide: {
        durationMs: glideMs,
        fromTranslateX: slideDp,
        toTranslateX: 0,
        bezier: [0.22, 1, 0.36, 1],
        shadowShiftDp: safeDirection === 'open' ? 2 : 6,
        fromOpacity: 0.72,
        toOpacity: 1,
      },
      settle: {
        durationMs: settleMs,
        finalScale: 1,
        finalTranslateX: 0,
        finalOpacity: 1,
      },
    },
  };
}

const SEAL_COPY: Record<
  FamilySealCelebrationKind,
  {
    readonly title: string;
    readonly subtitle: string;
    readonly accessibilityLabel: string;
  }
> = {
  invite_ready: {
    title: '가족 초대 인장을 준비했어요',
    subtitle: '복사된 초대 안내를 가족에게 건네면 같은 사진책으로 이어져요',
    accessibilityLabel: '가족 초대 인장이 준비되었어요. 초대 안내를 가족에게 전달해 보세요',
  },
  family_connected: {
    title: '우리 가족 액자가 하나로 이어졌어요',
    subtitle: '이제 가족이 보낸 사진과 목소리가 따뜻한 한지 액자에 담겨요',
    accessibilityLabel: '가족 연결이 완료되었어요. 이제 가족 사진과 목소리를 받아보실 수 있어요',
  },
  sunday_saved: {
    title: '일요일 이야기에 낙관을 찍어 두었어요',
    subtitle: '들려주신 목소리를 가족 모두가 오래 간직할 수 있게 보관했어요',
    accessibilityLabel: '일요일 이야기가 가족 책자에 소중히 보관되었어요',
  },
};

const RESTRAINED_PETAL_SEEDS: readonly Omit<HanjiPetalSpec, 'id'>[] = [
  {color: TACTILE_PALETTE.pinePetal, sizeDp: 8, startX: -36, driftX: -8, driftY: -12, delayMs: 80, durationMs: 620, maxOpacity: 0.78},
  {color: TACTILE_PALETTE.hanjiPetal, sizeDp: 10, startX: 34, driftX: 9, driftY: -10, delayMs: 140, durationMs: 660, maxOpacity: 0.85},
  {color: TACTILE_PALETTE.amberCore, sizeDp: 7, startX: -18, driftX: -6, driftY: -14, delayMs: 200, durationMs: 680, maxOpacity: 0.7},
  {color: TACTILE_PALETTE.pinePetal, sizeDp: 9, startX: 20, driftX: 7, driftY: -11, delayMs: 260, durationMs: 640, maxOpacity: 0.74},
  {color: TACTILE_PALETTE.hanjiPetal, sizeDp: 8, startX: -46, driftX: -5, driftY: -8, delayMs: 310, durationMs: 700, maxOpacity: 0.8},
  {color: TACTILE_PALETTE.pinePetal, sizeDp: 7, startX: 46, driftX: 6, driftY: -9, delayMs: 350, durationMs: 700, maxOpacity: 0.72},
];

/**
 * 3) 초대·첫 연결·구술 저장 완료 따뜻한 매화 낙관 + 절제된 솔잎·면지 종이꽃 여운 스펙 계산.
 */
export function computeFamilySealCelebration(
  kind: FamilySealCelebrationKind,
  reduceMotion: boolean,
): FamilySealCelebrationSpec {
  const safeKind = resolveCelebrationKind(kind);
  const safeReduce = Boolean(reduceMotion);
  const text = SEAL_COPY[safeKind];

  const petals: readonly HanjiPetalSpec[] = safeReduce
    ? []
    : RESTRAINED_PETAL_SEEDS.slice(0, SENIOR_MOTION_SAFETY.maxConfettiPieces).map((seed, idx) => ({
        id: `${safeKind}-petal-${idx}`,
        ...seed,
      }));

  return {
    kind: safeKind,
    reduceMotion: safeReduce,
    sealColor: TACTILE_PALETTE.plumSeal,
    sealInkColor: TACTILE_PALETTE.warmCream,
    titleColor: TACTILE_PALETTE.waxInk,
    bodyColor: TACTILE_PALETTE.espresso,
    surfaceColor: TACTILE_PALETTE.pressedPaper,
    sealGlyph: '가화',
    title: text.title,
    subtitle: text.subtitle,
    accessibilityLabel: text.accessibilityLabel,
    arc: {
      anticipationMs: safeReduce ? 0 : 120,
      impactMs: safeReduce ? SENIOR_MOTION_SAFETY.reduceMotionFadeMs : 280,
      settleMs: safeReduce ? 0 : 420,
      autoSettleAfterMs: 3600,
    },
    sealMotion: safeReduce
      ? {
          fromScale: 1,
          toScale: 1,
          fromOpacity: 0.25,
          toOpacity: 1,
        }
      : {
          fromScale: 1.06,
          toScale: 1,
          fromOpacity: 0.2,
          toOpacity: 1,
        },
    petals,
  };
}
