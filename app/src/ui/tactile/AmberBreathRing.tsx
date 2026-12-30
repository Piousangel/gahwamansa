import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, StyleSheet, Text, View, type ViewStyle} from 'react-native';
import {
  computeAmberBreathRings,
  type AmberBreathMode,
} from '../../shared/tactileStaging';
import {hybridRadii} from '../../theme/hybridTokens';
import {hybridFontStyle} from '../../theme/typography';
import {useReduceMotion} from '../motion';

export interface AmberBreathRingProps {
  readonly mode: AmberBreathMode;
  readonly intensity?: number;
  readonly reduceMotionOverride?: boolean;
  readonly statusLabelOverride?: string;
  readonly elder?: boolean;
  readonly testID?: string;
}

const RING_BASE_DIAMETERS = [48, 62, 76] as const;

/**
 * 어르신 음성 녹음·재생 호박빛 호흡 파동 링 (순수 비-상업 공용 UI).
 * - 느린 호흡 주기(2200~2800ms)로 흔들림이나 어지러움 없이 따뜻한 청취·발화 신호를 전달한다.
 * - 시스템 동작 줄이기(reduceMotion) 시 즉시 정적 호박빛 테두리와 선명한 큰글씨 상태로 전환한다.
 * - 언마운트 또는 정지 시 모든 Animated 루프를 즉시 stop() 하여 누수를 방지한다.
 */
export function AmberBreathRing({
  mode,
  intensity,
  reduceMotionOverride,
  statusLabelOverride,
  elder = true,
  testID = 'amber-breath-ring',
}: AmberBreathRingProps) {
  const systemReduce = useReduceMotion();
  const effectiveReduce = reduceMotionOverride ?? systemReduce;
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

  useEffect(() => {
    const stopAll = () => {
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

    const loops: Animated.CompositeAnimation[] = spec.rings.map((ring, idx) => {
      const progress = animValuesRef.current[idx] ?? new Animated.Value(0);
      const halfArc = Animated.sequence([
        Animated.delay(ring.phaseDelayMs),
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
      const loop = Animated.loop(halfArc);
      loop.start();
      return loop;
    });

    runningLoopsRef.current = loops;
    return stopAll;
  }, [spec]);

  const statusText = statusLabelOverride ?? spec.statusLabel;
  const containerSurfaceStyle = useMemo<ViewStyle>(
    () => ({backgroundColor: spec.surfaceColor}),
    [spec.surfaceColor],
  );
  const statusColorStyle = useMemo(() => ({color: spec.textColor}), [spec.textColor]);
  const coreColorStyle = useMemo(
    () => ({backgroundColor: spec.rings[0]?.color ?? '#C77A42'}),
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
          const diameter = RING_BASE_DIAMETERS[idx] ?? 76;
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
  orbSlot: {
    width: 84,
    height: 84,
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
