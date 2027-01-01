import React, {useEffect, useMemo} from 'react';
import {StyleSheet, Text, View, type ViewStyle} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {VoiceMic, VoiceWave} from '../../components/icons/HybridEditorialIcons';
import {
  GHDS_COLORS,
  GHDS_DURATIONS,
  GHDS_ELEVATION,
  GHDS_RADIUS,
  GHDS_SPACING,
  GHDS_TYPOGRAPHY,
  resolveGhdsEasing,
} from '../../design-system';
import {
  SENIOR_MOTION_SAFETY,
  computeAmberBreathRings,
  type AmberBreathMode,
  type AmberBreathRingLayer,
} from '../../shared/tactileStaging';
import {hybridFontStyle} from '../../theme/typography';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useResolvedReduceMotion} from '../motion';

export interface AmberBreathRingProps {
  readonly mode: AmberBreathMode;
  readonly intensity?: number;
  readonly reduceMotionOverride?: boolean;
  readonly statusLabelOverride?: string;
  readonly textColorOverride?: string;
  readonly elder?: boolean;
  readonly embedded?: boolean;
  readonly testID?: string;
}

const STATIC_RING_STROKE = 1.5;
const CORE_ORB_SIZE = 30;
const CORE_ORB_RADIUS = 15;
const RIPPLE_ORIGIN_SCALE = 0.72;
const RIPPLE_DISSOLVE_OPACITY = 0.14;

function ConcentricRippleLayer({
  ring,
  animated,
  anticipationMs,
  peakMs,
  settleMs,
  testID,
}: {
  readonly ring: AmberBreathRingLayer;
  readonly animated: boolean;
  readonly anticipationMs: number;
  readonly peakMs: number;
  readonly settleMs: number;
  readonly testID: string;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(progress);
    progress.value = 0;

    if (!animated) {
      return;
    }

    const gentleOut = resolveGhdsEasing(Easing, 'gentleOut');
    const breathSine = resolveGhdsEasing(Easing, 'breathSine');

    const cycle = withSequence(
      withTiming(0.28, {duration: anticipationMs, easing: gentleOut}),
      withTiming(1, {duration: peakMs, easing: breathSine}),
      withTiming(0, {duration: settleMs, easing: breathSine}),
    );

    progress.value =
      ring.phaseDelayMs > 0
        ? withDelay(ring.phaseDelayMs, withRepeat(cycle, -1, false))
        : withRepeat(cycle, -1, false);

    return () => {
      cancelAnimation(progress);
    };
  }, [animated, anticipationMs, peakMs, progress, ring.phaseDelayMs, settleMs]);

  const animStyle = useAnimatedStyle(() => {
    if (!animated) {
      return {
        opacity: ring.staticOpacity,
        transform: [{scale: ring.baseScale}],
      };
    }
    const scale = interpolate(
      progress.value,
      [0, 0.28, 1],
      [RIPPLE_ORIGIN_SCALE, ring.baseScale, ring.peakScale],
    );
    const opacity = interpolate(
      progress.value,
      [0, 0.28, 0.75, 1],
      [ring.baseOpacity, ring.peakOpacity, ring.baseOpacity, RIPPLE_DISSOLVE_OPACITY],
    );
    return {
      opacity,
      transform: [{scale}],
    };
  });

  const diameter = ring.diameterDp;
  const radius = diameter / 2;

  return (
    <Animated.View
      testID={testID}
      style={[
        styles.ringCircle,
        {
          width: diameter,
          height: diameter,
          borderRadius: radius,
          borderWidth: animated ? ring.strokeWidth : STATIC_RING_STROKE,
          borderColor: ring.color,
        },
        animStyle,
      ]}
    />
  );
}

/**
 * 가화만사성 v4 — 어르신 음성 녹음·재생 Reanimated 60fps 3중 동심원 호박빛·테라코타 리플 호흡 링.
 * - 중앙 마이크·파형 코어에서 바깥으로 부드럽게 퍼지며 소멸하는 UI 스레드 60fps 리플(<= 0.45Hz 전정기관 안전).
 * - 최대 팽창 직경(<= 79.92dp)을 84dp orbSlot 내부에 완전 수용하여 클리핑·오버플로우를 차단한다.
 * - 동작 줄이기(reduceMotion=true) 시 정적 1.5px 링으로 즉각 폴백한다.
 */
export function AmberBreathRing({
  mode,
  intensity,
  reduceMotionOverride,
  statusLabelOverride,
  textColorOverride,
  elder = true,
  embedded = false,
  testID = 'amber-breath-ring',
}: AmberBreathRingProps) {
  const systemReduce = useResolvedReduceMotion();
  const effectiveReduce = reduceMotionOverride ?? (systemReduce ?? true);
  const resolvedIntensity =
    intensity ?? (mode === 'recording' ? 0.85 : mode === 'playing' ? 0.72 : 0.25);

  const spec = useMemo(
    () => computeAmberBreathRings(mode, resolvedIntensity, effectiveReduce),
    [mode, resolvedIntensity, effectiveReduce],
  );

  // 전정기관 안전 <= 0.45Hz 보장을 위해 최소 2600ms 호흡 주기로 안정화
  const safeSettleMs = Math.max(
    spec.arc.settleMs,
    GHDS_DURATIONS.breathPlayingMs - spec.arc.anticipationMs - spec.arc.breathPeakMs,
  );

  const statusText = statusLabelOverride ?? spec.statusLabel;
  const containerSurfaceStyle = useMemo<ViewStyle>(
    () => (embedded ? styles.embeddedSurface : {backgroundColor: spec.surfaceColor}),
    [embedded, spec.surfaceColor],
  );
  const statusColorStyle = useMemo(
    () => ({color: textColorOverride ?? spec.textColor}),
    [textColorOverride, spec.textColor],
  );
  const coreColorStyle = useMemo(
    () => ({backgroundColor: spec.rings[0]?.color ?? GHDS_COLORS.hanji.voiceAmberCore}),
    [spec.rings],
  );

  const visibleRings = mode === 'idle' ? spec.rings.slice(0, 1) : spec.rings;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={statusLabelOverride ?? spec.accessibilityLabel}
      style={[styles.container, containerSurfaceStyle]}>
      <View
        style={styles.orbSlot}
        testID={spec.animated ? `${testID}-animated` : `${testID}-static`}
        accessible={false}>
        {visibleRings.map(ring => (
          <ConcentricRippleLayer
            key={`ring-${ring.index}`}
            ring={ring}
            animated={spec.animated}
            anticipationMs={spec.arc.anticipationMs}
            peakMs={spec.arc.breathPeakMs}
            settleMs={safeSettleMs}
            testID={`${testID}-layer-${ring.index}`}
          />
        ))}
        <View style={[styles.coreOrb, coreColorStyle]}>
          {mode === 'recording' ? (
            <VoiceMic size={16} color={GHDS_COLORS.hanji.textOnAccent} weight="fill" />
          ) : mode === 'playing' ? (
            <VoiceWave size={16} color={GHDS_COLORS.hanji.textOnAccent} weight="bold" />
          ) : (
            <View style={styles.idleCoreInner} />
          )}
        </View>
      </View>

      <View style={styles.textCol}>
        <Text
          {...koreanTextProps}
          testID={`${testID}-status`}
          accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={
            elder
              ? GHDS_TYPOGRAPHY.invariants.elderMaxFontScale
              : GHDS_TYPOGRAPHY.invariants.childMaxFontScale
          }
          style={[elder ? styles.elderStatus : styles.childStatus, statusColorStyle]}>
          {keepAllChildren(statusText)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: GHDS_SPACING.s35,
    borderRadius: GHDS_RADIUS.surface,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    paddingHorizontal: GHDS_SPACING.s35,
    paddingVertical: GHDS_SPACING.s3,
  },
  embeddedSurface: {
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: GHDS_SPACING.s1,
  },
  orbSlot: {
    width: SENIOR_MOTION_SAFETY.orbSlotSizeDp,
    height: SENIOR_MOTION_SAFETY.orbSlotSizeDp,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCircle: {
    position: 'absolute',
  },
  coreOrb: {
    width: CORE_ORB_SIZE,
    height: CORE_ORB_SIZE,
    borderRadius: CORE_ORB_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  idleCoreInner: {
    width: GHDS_SPACING.s2,
    height: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.edgeCue + GHDS_RADIUS.edgeCue,
    backgroundColor: GHDS_COLORS.hanji.textOnAccent,
  },
  textCol: {
    flex: 1,
    minWidth: GHDS_SPACING.textColMinWidthDp,
  },
  elderStatus: {
    fontSize: GHDS_TYPOGRAPHY.roles.elderStatus.fontSize,
    lineHeight: GHDS_TYPOGRAPHY.roles.elderStatus.lineHeight,
    letterSpacing: GHDS_TYPOGRAPHY.roles.elderStatus.letterSpacing,
    ...hybridFontStyle('sansSemiBold'),
  },
  childStatus: {
    fontSize: GHDS_TYPOGRAPHY.roles.childStatus.fontSize,
    lineHeight: GHDS_TYPOGRAPHY.roles.childStatus.lineHeight,
    letterSpacing: GHDS_TYPOGRAPHY.roles.childStatus.letterSpacing,
    ...hybridFontStyle('sansSemiBold'),
  },
});
