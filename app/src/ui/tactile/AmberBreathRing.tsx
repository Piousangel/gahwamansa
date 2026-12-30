import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, StyleSheet, Text, View, type ViewStyle} from 'react-native';
import {
  SENIOR_MOTION_SAFETY,
  computeAmberBreathRings,
  type AmberBreathMode,
} from '../../shared/tactileStaging';
import {hybridRadii} from '../../theme/hybridTokens';
import {hybridFontStyle} from '../../theme/typography';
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

/**
 * 어르신 음성 녹음·재생 호박빛 호흡 파동 링 (순수 비-상업 공용 UI).
 * - 초기 스태거 지연을 Animated.loop 바깥으로 분리해 모든 링이 정확히 동일한 호흡 주기(2200~2800ms)를 유지한다.
 * - 최대 팽창 직경(<= 79.92dp)을 84dp orbSlot 내부에 완전 수용하여 클리핑·오버플로우를 차단한다.
 * - OS 동작 줄이기(reduceMotion) 판정 완료 전 첫 프레임 모션을 보류하고, 언마운트 시 스태거 타이머와 루프를 즉시 정리한다.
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

  const animValuesRef = useRef<Animated.Value[]>([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]);
  const runningLoopsRef = useRef<Animated.CompositeAnimation[]>([]);
  const staggerTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const stopAll = () => {
      for (const timer of staggerTimersRef.current) {
        clearTimeout(timer);
      }
      staggerTimersRef.current = [];
      for (const loop of runningLoopsRef.current) {
        loop.stop();
      }
      runningLoopsRef.current = [];
      for (const val of animValuesRef.current) {
        val.stopAnimation();
        val.setValue(0);
      }
    };

    stopAll();

    if (!spec.animated) {
      return stopAll;
    }

    const loops: Animated.CompositeAnimation[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];

    spec.rings.forEach((ring, idx) => {
      const progress = animValuesRef.current[idx] ?? new Animated.Value(0);
      const breathCycle = Animated.sequence([
        Animated.timing(progress, {
          toValue: 0.25,
          duration: spec.arc.anticipationMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(progress, {
          toValue: 1,
          duration: spec.arc.breathPeakMs,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: spec.arc.settleMs,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]);
      const loop = Animated.loop(breathCycle);
      loops.push(loop);

      if (ring.phaseDelayMs > 0) {
        const timer = setTimeout(() => {
          loop.start();
        }, ring.phaseDelayMs);
        timers.push(timer);
      } else {
        loop.start();
      }
    });

    runningLoopsRef.current = loops;
    staggerTimersRef.current = timers;
    return stopAll;
  }, [spec]);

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
    () => ({backgroundColor: spec.rings[0]?.color ?? '#8C4718'}),
    [spec.rings],
  );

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
        {spec.rings.map((ring, idx) => {
          const diameter = ring.diameterDp;
          const radius = diameter / 2;
          const progress = animValuesRef.current[idx] ?? animValuesRef.current[0];

          const scale = spec.animated
            ? progress.interpolate({
                inputRange: [0, 1],
                outputRange: [ring.baseScale, ring.peakScale],
              })
            : ring.baseScale;

          const opacity = spec.animated
            ? progress.interpolate({
                inputRange: [0, 1],
                outputRange: [ring.baseOpacity, ring.peakOpacity],
              })
            : ring.staticOpacity;

          const ringDynamicStyle = {
            width: diameter,
            height: diameter,
            borderRadius: radius,
            borderWidth: ring.strokeWidth,
            borderColor: ring.color,
            opacity,
            transform: [{scale}],
          };

          return (
            <Animated.View
              key={`ring-${ring.index}`}
              testID={`${testID}-layer-${ring.index}`}
              style={[styles.ringCircle, ringDynamicStyle]}
            />
          );
        })}
        <View style={[styles.coreDot, coreColorStyle]} />
      </View>

      <View style={styles.textCol}>
        <Text
          testID={`${testID}-status`}
          accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={elder ? 2.0 : 1.5}
          style={[elder ? styles.elderStatus : styles.childStatus, statusColorStyle]}>
          {statusText}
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
    gap: 14,
    borderRadius: hybridRadii.surface,
    borderWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  embeddedSurface: {
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 4,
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
  coreDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  textCol: {
    flex: 1,
    minWidth: 160,
  },
  elderStatus: {
    fontSize: 20,
    lineHeight: 29,
    letterSpacing: -0.2,
    ...hybridFontStyle('sansSemiBold'),
  },
  childStatus: {
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: -0.15,
    ...hybridFontStyle('sansSemiBold'),
  },
});
