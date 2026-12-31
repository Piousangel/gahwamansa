import {
  GHDS_COLORS,
  GHDS_DURATIONS,
  GHDS_EASINGS,
  GHDS_PETAL_TIMINGS,
  GHDS_SENIOR_SAFETY_LIMITS,
  GHDS_SPACING,
  GHDS_TYPOGRAPHY,
  resolveGhdsMotion,
} from '../design-system';

/**
 * 시니어 안전 감성 연출 순수 물리·이징 엔진 (GHDS v1.0 SSOT 위임).
 * - 3단계 연출 아크(Anticipation -> Impact/Breath -> Settle)를 GHDS 정본 토큰·모션 규격으로 계산한다.
 * - 느린 호흡 주기(2200~2800ms), 최대 진폭 상한, 0-점멸(< 0.5Hz), 0도 과회전,
 *   동작 줄이기(reduceMotion) 정적 온기·크로스페이드 폴백, 비텍스트 명암비(>= 3.0:1)를 보장한다.
 * - 순수 비-상업 공통 모션 모듈로 부모·자녀 화면 모두에서 안전하게 사용한다.
 */
export const SENIOR_MOTION_SAFETY = {
  minBreathPeriodMs: GHDS_SENIOR_SAFETY_LIMITS.minBreathCycleMs,
  maxBreathPeriodMs: GHDS_SENIOR_SAFETY_LIMITS.maxBreathCycleMs,
  maxFlashFrequencyHz: GHDS_SENIOR_SAFETY_LIMITS.maxSafeCycleHz,
  maxScaleAmplitude: GHDS_SENIOR_SAFETY_LIMITS.maxScaleAmplitude,
  maxTranslateDp: GHDS_SENIOR_SAFETY_LIMITS.maxTranslateDp,
  maxRotationDeg: GHDS_SENIOR_SAFETY_LIMITS.maxRotationDeg,
  reduceMotionFadeMs: GHDS_DURATIONS.reduceMotionFadeMs,
  maxConfettiPieces: GHDS_SENIOR_SAFETY_LIMITS.maxPetalCount,
  orbSlotSizeDp: GHDS_SPACING.orbSlotSizeDp,
  maxSafeBookletPages: GHDS_SENIOR_SAFETY_LIMITS.maxSafeBookletPages,
} as const;

export const TACTILE_PALETTE = {
  amberCore: GHDS_COLORS.hanji.voiceAmberCore,
  amberGlow: GHDS_COLORS.hanji.voiceAmberGlow,
  plumSeal: GHDS_COLORS.hanji.accentPrimary,
  pinePetal: GHDS_COLORS.hanji.accentSecondary,
  hanjiPetal: GHDS_COLORS.hanji.hanjiPetal,
  hanjiSpine: GHDS_COLORS.hanji.hanjiSpine,
  warmCream: GHDS_COLORS.hanji.surfaceElevated,
  waxInk: GHDS_COLORS.hanji.textAccent,
  espresso: GHDS_COLORS.hanji.textPrimary,
  pressedPaper: GHDS_COLORS.hanji.bgSecondary,
  recordSoft: GHDS_COLORS.hanji.surfaceRecording,
} as const;

const CONCENTRIC_DIAMETERS_DP = [42, 58, 74] as const;

export type AmberBreathMode = 'idle' | 'recording' | 'playing';

export interface AmberBreathRingLayer {
  readonly index: number;
  readonly color: string;
  readonly diameterDp: number;
  readonly maxPeakDiameterDp: number;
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
  readonly orbSlotSizeDp: number;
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
  readonly spineColor: string;
  readonly spinePeakOpacity: number;
  readonly phaseSpeedsDpPerSec: {
    readonly anticipation: number;
    readonly glide: number;
    readonly settle: number;
  };
  readonly arc: {
    readonly startTranslateX: number;
    readonly startScale: number;
    readonly startOpacity: number;
    readonly anticipation: {
      readonly durationMs: number;
      readonly liftOpacity: number;
      readonly translateX: number;
      readonly toTranslateX: number;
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
      readonly scale: number;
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
  | 'sunday_saved'
  | 'letter_sent';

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

function normalizeZero(n: number): number {
  return n === 0 ? 0 : n;
}

function clampUnit(value: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return normalizeZero(fallback);
  }
  if (value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return normalizeZero(value);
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
  if (
    kind === 'invite_ready' ||
    kind === 'family_connected' ||
    kind === 'sunday_saved' ||
    kind === 'letter_sent'
  ) {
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

  const requestedPeriodMs =
    safeMode === 'recording'
      ? GHDS_DURATIONS.breathRecordingMs
      : safeMode === 'playing'
        ? GHDS_DURATIONS.breathPlayingMs
        : GHDS_DURATIONS.breathIdleMs;

  const resolvedMotion = resolveGhdsMotion('voiceBreath', {
    reduceMotion: false,
    durationOverrideMs: requestedPeriodMs,
    intensity: clampedIntensity,
  });

  const periodMs = resolvedMotion.cyclePeriodMs ?? GHDS_DURATIONS.breathIdleMs;
  const anticipationMs = resolvedMotion.anticipationMs;
  const breathPeakMs = resolvedMotion.mainMs;
  const settleMs = resolvedMotion.settleMs;
  const maxFrequencyHz = resolvedMotion.maxFrequencyHz;
  const animated = !safeReduce && safeMode !== 'idle';

  const scaledAmp = Number(
    (SENIOR_MOTION_SAFETY.maxScaleAmplitude * (0.45 + 0.55 * clampedIntensity)).toFixed(4),
  );

  const ringCount = safeMode === 'idle' ? 2 : 3;
  const ringColors: readonly string[] =
    safeMode === 'recording'
      ? [TACTILE_PALETTE.plumSeal, TACTILE_PALETTE.amberCore, TACTILE_PALETTE.amberGlow]
      : safeMode === 'playing'
        ? [TACTILE_PALETTE.amberCore, TACTILE_PALETTE.plumSeal, TACTILE_PALETTE.amberGlow]
        : [TACTILE_PALETTE.amberCore, TACTILE_PALETTE.amberGlow];

  const baseOpacities = [0.78, 0.74, 0.72] as const;
  const peakOpacities = [0.98, 0.94, 0.9] as const;
  const staticOpacities = [0.92, 0.82, 0.74] as const;

  const rings: AmberBreathRingLayer[] = Array.from({length: ringCount}, (_, idx) => {
    const diameterDp = CONCENTRIC_DIAMETERS_DP[idx] ?? 74;
    const baseScale = 1;
    const layerAmp = Number((scaledAmp * (1 - idx * 0.12)).toFixed(4));
    const peakScale = animated ? Number((baseScale + layerAmp).toFixed(4)) : baseScale;
    const maxPeakDiameterDp = Number((diameterDp * peakScale).toFixed(2));

    return {
      index: idx,
      color: ringColors[idx] ?? TACTILE_PALETTE.amberCore,
      diameterDp,
      maxPeakDiameterDp,
      strokeWidth: idx === 0 ? 3 : 2,
      phaseDelayMs: animated ? idx * GHDS_DURATIONS.breathStaggerStepMs : 0,
      baseScale,
      peakScale,
      baseOpacity: baseOpacities[idx] ?? 0.72,
      peakOpacity: animated ? (peakOpacities[idx] ?? 0.9) : (baseOpacities[idx] ?? 0.72),
      staticOpacity: staticOpacities[idx] ?? 0.74,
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
    orbSlotSizeDp: SENIOR_MOTION_SAFETY.orbSlotSizeDp,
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
      ? Math.min(SENIOR_MOTION_SAFETY.maxSafeBookletPages, Math.trunc(totalPages))
      : 1;
  const rawPage =
    typeof pageIndex === 'number' && Number.isFinite(pageIndex) ? Math.trunc(pageIndex) : 0;
  const safePageIndex = normalizeZero(Math.max(0, Math.min(safeTotalPages - 1, rawPage)));
  const progressRatio = Math.max(
    0.0001,
    Number(((safePageIndex + 1) / safeTotalPages).toFixed(4)),
  );
  const safeReduce = Boolean(reduceMotion);
  const pageIndicatorLabel = `${safePageIndex + 1} / ${safeTotalPages}`;

  if (safeReduce) {
    const reducedMotion = resolveGhdsMotion('pageTurn', {reduceMotion: true});
    return {
      direction: safeDirection,
      safePageIndex,
      safeTotalPages,
      progressRatio,
      reduceMotion: true,
      fallbackKind: 'crossfade',
      totalDurationMs: reducedMotion.totalDurationMs,
      preservesLayoutGeometry: true,
      pageIndicatorLabel,
      spineColor: TACTILE_PALETTE.hanjiSpine,
      spinePeakOpacity: 0,
      phaseSpeedsDpPerSec: {
        anticipation: 0,
        glide: 0,
        settle: 0,
      },
      arc: {
        startTranslateX: 0,
        startScale: 1,
        startOpacity: 0.45,
        anticipation: {
          durationMs: 0,
          liftOpacity: 0.45,
          translateX: 0,
          toTranslateX: 0,
          scale: 1,
        },
        glide: {
          durationMs: reducedMotion.mainMs,
          fromTranslateX: 0,
          toTranslateX: 0,
          bezier: GHDS_EASINGS.reduceFade,
          shadowShiftDp: 0,
          fromOpacity: 0.45,
          toOpacity: 1,
          scale: 1,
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

  const anticipationMs = GHDS_DURATIONS.pageTurnAnticipationMs;
  const glideMs =
    safeDirection === 'open'
      ? GHDS_DURATIONS.pageTurnOpenGlideMs
      : GHDS_DURATIONS.pageTurnGlideMs;
  const settleMs =
    safeDirection === 'open'
      ? GHDS_DURATIONS.pageTurnOpenSettleMs
      : GHDS_DURATIONS.pageTurnSettleMs;
  const totalDurationMs = anticipationMs + glideMs + settleMs;

  const sign = safeDirection === 'next' ? 1 : safeDirection === 'prev' ? -1 : 0;
  const startTranslateX = normalizeZero(sign * 12);
  const anticipationToX = normalizeZero(sign * 13);
  const glideToX = normalizeZero(sign * 1);
  const finalTranslateX = 0;

  const anticipationDist = Math.abs(anticipationToX - startTranslateX);
  const glideDist = Math.abs(glideToX - anticipationToX);
  const settleDist = Math.abs(finalTranslateX - glideToX);

  const anticipationSpeed = Number(((anticipationDist / anticipationMs) * 1000).toFixed(1));
  const glideSpeed = Number(((glideDist / glideMs) * 1000).toFixed(1));
  const settleSpeed = Number(((settleDist / settleMs) * 1000).toFixed(1));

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
    spineColor: TACTILE_PALETTE.hanjiSpine,
    spinePeakOpacity: 0.82,
    phaseSpeedsDpPerSec: {
      anticipation: anticipationSpeed,
      glide: glideSpeed,
      settle: settleSpeed,
    },
    arc: {
      startTranslateX,
      startScale: safeDirection === 'open' ? 0.988 : 0.992,
      startOpacity: safeDirection === 'open' ? 0.74 : 0.78,
      anticipation: {
        durationMs: anticipationMs,
        liftOpacity: safeDirection === 'open' ? 0.84 : 0.86,
        translateX: anticipationToX,
        toTranslateX: anticipationToX,
        scale: safeDirection === 'open' ? 0.992 : 0.995,
      },
      glide: {
        durationMs: glideMs,
        fromTranslateX: anticipationToX,
        toTranslateX: glideToX,
        bezier: GHDS_EASINGS.hanjiUnfold,
        shadowShiftDp: safeDirection === 'open' ? 2 : 6,
        fromOpacity: safeDirection === 'open' ? 0.84 : 0.86,
        toOpacity: 0.98,
        scale: 0.999,
      },
      settle: {
        durationMs: settleMs,
        finalScale: 1,
        finalTranslateX,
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
  letter_sent: {
    title: '엄마 액자에 한지 인장을 찍어 올렸어요',
    subtitle: '사진과 마음이 부모님 거실 액자에 단정하게 놓였어요',
    accessibilityLabel: '엄마 액자에 사진과 마음을 올렸어요. 부모님 액자 화면에서 바로 확인하실 수 있어요',
  },
};

const RESTRAINED_PETAL_SEEDS: readonly Omit<HanjiPetalSpec, 'id'>[] = [
  {
    color: TACTILE_PALETTE.pinePetal,
    sizeDp: 8,
    startX: -36,
    driftX: -8,
    driftY: -12,
    delayMs: GHDS_PETAL_TIMINGS[0].delayMs,
    durationMs: GHDS_PETAL_TIMINGS[0].durationMs,
    maxOpacity: 0.9,
  },
  {
    color: TACTILE_PALETTE.hanjiPetal,
    sizeDp: 10,
    startX: 34,
    driftX: 9,
    driftY: -10,
    delayMs: GHDS_PETAL_TIMINGS[1].delayMs,
    durationMs: GHDS_PETAL_TIMINGS[1].durationMs,
    maxOpacity: 0.92,
  },
  {
    color: TACTILE_PALETTE.amberCore,
    sizeDp: 7,
    startX: -18,
    driftX: -6,
    driftY: -14,
    delayMs: GHDS_PETAL_TIMINGS[2].delayMs,
    durationMs: GHDS_PETAL_TIMINGS[2].durationMs,
    maxOpacity: 0.88,
  },
  {
    color: TACTILE_PALETTE.pinePetal,
    sizeDp: 9,
    startX: 20,
    driftX: 7,
    driftY: -11,
    delayMs: GHDS_PETAL_TIMINGS[3].delayMs,
    durationMs: GHDS_PETAL_TIMINGS[3].durationMs,
    maxOpacity: 0.88,
  },
  {
    color: TACTILE_PALETTE.hanjiPetal,
    sizeDp: 8,
    startX: -46,
    driftX: -5,
    driftY: -8,
    delayMs: GHDS_PETAL_TIMINGS[4].delayMs,
    durationMs: GHDS_PETAL_TIMINGS[4].durationMs,
    maxOpacity: 0.9,
  },
  {
    color: TACTILE_PALETTE.pinePetal,
    sizeDp: 7,
    startX: 46,
    driftX: 6,
    driftY: -9,
    delayMs: GHDS_PETAL_TIMINGS[5].delayMs,
    durationMs: GHDS_PETAL_TIMINGS[5].durationMs,
    maxOpacity: 0.86,
  },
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
  const resolvedMotion = resolveGhdsMotion('waxSealStamp', {reduceMotion: safeReduce});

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
    surfaceColor: TACTILE_PALETTE.warmCream,
    sealGlyph: '가화',
    title: text.title,
    subtitle: text.subtitle,
    accessibilityLabel: text.accessibilityLabel,
    arc: {
      anticipationMs: resolvedMotion.anticipationMs,
      impactMs: resolvedMotion.mainMs,
      settleMs: resolvedMotion.settleMs,
      autoSettleAfterMs: GHDS_DURATIONS.sealAutoSettleMs,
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

export type ElderCalmArrivalStage = 'entry' | 'confirming' | 'connecting' | 'arrived';

export interface ElderCalmArrivalSpec {
  readonly stage: ElderCalmArrivalStage;
  readonly reduceMotion: boolean;
  readonly preservesLayoutGeometry: true;
  readonly firstTenSecDurationMs: number;
  readonly breathMode: AmberBreathMode;
  readonly breathIntensity: number;
  readonly breathPeriodMs: number;
  readonly maxFrequencyHz: number;
  readonly headline: string;
  readonly guidance: string;
  readonly acknowledgeLabel: string;
  readonly accessibilityLabel: string;
  readonly settleArc: {
    readonly anticipationMs: number;
    readonly glideMs: number;
    readonly settleMs: number;
    readonly totalDurationMs: number;
  };
  readonly typography: {
    readonly minFontSizePt: number;
    readonly maxFontSizeMultiplier: number;
    readonly minButtonHeightDp: number;
    readonly minGapDp: number;
  };
  readonly colors: {
    readonly surface: string;
    readonly title: string;
    readonly body: string;
  };
}

function resolveArrivalStage(stage: unknown): ElderCalmArrivalStage {
  if (
    stage === 'entry' ||
    stage === 'confirming' ||
    stage === 'connecting' ||
    stage === 'arrived'
  ) {
    return stage;
  }
  return 'entry';
}

const ELDER_ARRIVAL_COPY: Record<
  ElderCalmArrivalStage,
  {
    readonly headline: string;
    readonly guidance: string;
    readonly intensity: number;
  }
> = {
  entry: {
    headline: '천천히 눌러도 괜찮아요',
    guidance: '가족이 알려 준 여섯 자리 번호를 천천히 써 주세요',
    intensity: 0.52,
  },
  confirming: {
    headline: '천천히 눌러도 괜찮아요',
    guidance: '가족이 보낸 번호를 확인하고 아래 버튼을 눌러 주세요',
    intensity: 0.58,
  },
  connecting: {
    headline: '가족과 연결하는 중이에요',
    guidance: '잠시만 편하게 기다려 주세요',
    intensity: 0.72,
  },
  arrived: {
    headline: '가족 액자가 편안하게 열렸어요',
    guidance: '큰 글씨와 목소리를 천천히 둘러보세요',
    intensity: 0.6,
  },
};

/**
 * 4) 첫 10초 시니어 연결·도착 호박빛 호흡 및 단계 안착 스펙 계산.
 */
export function computeElderCalmArrivalSpec(
  stage: ElderCalmArrivalStage,
  reduceMotion: boolean,
): ElderCalmArrivalSpec {
  const safeStage = resolveArrivalStage(stage);
  const safeReduce = Boolean(reduceMotion);
  const copyEntry = ELDER_ARRIVAL_COPY[safeStage];
  const breathMode: AmberBreathMode = safeStage === 'entry' ? 'idle' : 'playing';
  const breathSpec = computeAmberBreathRings(breathMode, copyEntry.intensity, safeReduce);
  const arrivalMotion = resolveGhdsMotion('calmArrival', {reduceMotion: safeReduce});
  const settleArc = {
    anticipationMs: arrivalMotion.anticipationMs,
    glideMs: arrivalMotion.mainMs,
    settleMs: arrivalMotion.settleMs,
    totalDurationMs: arrivalMotion.totalDurationMs,
  };

  return {
    stage: safeStage,
    reduceMotion: safeReduce,
    preservesLayoutGeometry: true,
    firstTenSecDurationMs: GHDS_DURATIONS.calmArrivalFirstTenSecMs,
    breathMode,
    breathIntensity: copyEntry.intensity,
    breathPeriodMs: breathSpec.periodMs,
    maxFrequencyHz: breathSpec.maxFrequencyHz,
    headline: copyEntry.headline,
    guidance: copyEntry.guidance,
    acknowledgeLabel: '편안히 둘러보기',
    accessibilityLabel: `${copyEntry.headline}. ${copyEntry.guidance}`,
    settleArc,
    typography: {
      minFontSizePt: GHDS_TYPOGRAPHY.invariants.elderRecommendedBodyPt,
      maxFontSizeMultiplier: GHDS_TYPOGRAPHY.invariants.elderMaxFontScale,
      minButtonHeightDp: GHDS_SPACING.touchElderSecondary,
      minGapDp: GHDS_SPACING.touchGapMin,
    },
    colors: {
      surface: TACTILE_PALETTE.pressedPaper,
      title: TACTILE_PALETTE.waxInk,
      body: TACTILE_PALETTE.espresso,
    },
  };
}
