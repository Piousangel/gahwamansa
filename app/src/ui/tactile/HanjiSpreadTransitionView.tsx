import React, {useEffect, useMemo} from 'react';
import {StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  GHDS_COLORS,
  GHDS_RADIUS,
  GHDS_SPACING,
  GHDS_SPRINGS,
  resolveGhdsEasing,
} from '../../design-system';
import {
  computeHanjiSpreadTransition,
  type HanjiTransitionDirection,
} from '../../shared/tactileStaging';
import {useResolvedReduceMotion} from '../motion';

export interface HanjiSpreadTransitionViewProps {
  readonly transitionKey: string | number;
  readonly direction?: HanjiTransitionDirection;
  readonly pageIndex?: number;
  readonly totalPages?: number;
  readonly reduceMotionOverride?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly contentStyle?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}

const PERSPECTIVE_DP = 1100;
const FLIP_MAX_DEG = 14;
const FLIP_OPEN_DEG = 6;
const SHADOW_SWEEP_START_X = 28;
const SHADOW_SWEEP_MID_OPACITY = 0.14;
const PAGE_FLIP_SPRING = {
  damping: GHDS_SPRINGS.pageTurn.damping,
  stiffness: GHDS_SPRINGS.pageTurn.stiffness,
  mass: GHDS_SPRINGS.pageTurn.mass,
} as const;

/**
 * 가화만사성 v4.2 — Reanimated 4.8 UI 스레드 60fps 스프링 3D 원근 한지 책장 플립 컨테이너.
 * - perspective: 1100, rotateY(±14deg → 0deg withSpring), 미세 translateX 스프링, opacity 세틀 및 책등 하이라이트 감쇠를 구동한다.
 * - 연타·빠른 스와이프 시 cancelAnimation으로 즉시 직전 프레임을 정리해 레이아웃 점프 0을 보장한다.
 * - 동작 줄이기(reduceMotion=true) 시 3D 회전 0deg, 160ms 부드러운 크로스페이드로 안전 폴백한다.
 */
export function HanjiSpreadTransitionView({
  transitionKey,
  direction = 'open',
  pageIndex = 0,
  totalPages = 1,
  reduceMotionOverride,
  testID = 'hanji-spread-transition',
  style,
  contentStyle,
  children,
}: HanjiSpreadTransitionViewProps) {
  const systemReduce = useResolvedReduceMotion();
  const isMotionResolved = reduceMotionOverride !== undefined || systemReduce !== null;
  const effectiveReduce = reduceMotionOverride ?? (systemReduce ?? true);

  const spec = useMemo(
    () => computeHanjiSpreadTransition(direction, pageIndex, totalPages, effectiveReduce),
    [direction, pageIndex, totalPages, effectiveReduce],
  );

  const opacity = useSharedValue(1);
  const translateX = useSharedValue(0);
  const scale = useSharedValue(1);
  const rotateYDeg = useSharedValue(0);
  const spineOpacity = useSharedValue(0);
  const shadowSweepX = useSharedValue(0);
  const shadowSweepOpacity = useSharedValue(0);

  useEffect(() => {
    const cancelAll = () => {
      cancelAnimation(opacity);
      cancelAnimation(translateX);
      cancelAnimation(scale);
      cancelAnimation(rotateYDeg);
      cancelAnimation(spineOpacity);
      cancelAnimation(shadowSweepX);
      cancelAnimation(shadowSweepOpacity);
    };

    cancelAll();

    if (!isMotionResolved) {
      translateX.value = 0;
      scale.value = 1;
      rotateYDeg.value = 0;
      spineOpacity.value = 0;
      shadowSweepX.value = 0;
      shadowSweepOpacity.value = 0;
      opacity.value = 1;
      return cancelAll;
    }

    const gentleOut = resolveGhdsEasing(Easing, 'gentleOut');
    const reduceFade = resolveGhdsEasing(Easing, 'reduceFade');

    if (spec.reduceMotion) {
      translateX.value = 0;
      scale.value = 1;
      rotateYDeg.value = 0;
      spineOpacity.value = 0;
      shadowSweepX.value = 0;
      shadowSweepOpacity.value = 0;
      opacity.value = spec.arc.glide.fromOpacity;
      opacity.value = withTiming(spec.arc.glide.toOpacity, {
        duration: spec.totalDurationMs,
        easing: reduceFade,
      });
      return cancelAll;
    }

    const hanjiCurve = resolveGhdsEasing(Easing, 'hanjiUnfold');
    const dirSign = spec.direction === 'prev' ? 1 : -1;
    const startDeg =
      spec.direction === 'open' ? -FLIP_OPEN_DEG : dirSign * FLIP_MAX_DEG;

    opacity.value = spec.arc.startOpacity;
    translateX.value = spec.arc.startTranslateX;
    scale.value = spec.arc.startScale;
    rotateYDeg.value = startDeg;
    spineOpacity.value = spec.spinePeakOpacity;
    shadowSweepX.value = dirSign * SHADOW_SWEEP_START_X;
    shadowSweepOpacity.value = SHADOW_SWEEP_MID_OPACITY;

    const aMs = spec.arc.anticipation.durationMs;
    const gMs = spec.arc.glide.durationMs;
    const sMs = spec.arc.settle.durationMs;

    opacity.value = withSequence(
      withTiming(spec.arc.anticipation.liftOpacity, {duration: aMs, easing: gentleOut}),
      withTiming(spec.arc.glide.toOpacity, {duration: gMs, easing: hanjiCurve}),
      withTiming(spec.arc.settle.finalOpacity, {duration: sMs, easing: gentleOut}),
    );

    translateX.value = withSpring(spec.arc.settle.finalTranslateX, PAGE_FLIP_SPRING);
    scale.value = withSpring(spec.arc.settle.finalScale, PAGE_FLIP_SPRING);
    rotateYDeg.value = withSpring(0, PAGE_FLIP_SPRING);

    spineOpacity.value = withSequence(
      withTiming(spec.spinePeakOpacity, {duration: aMs, easing: gentleOut}),
      withTiming(0.22, {duration: gMs, easing: hanjiCurve}),
      withTiming(0, {duration: sMs, easing: gentleOut}),
    );

    shadowSweepX.value = withSpring(0, PAGE_FLIP_SPRING);

    shadowSweepOpacity.value = withSequence(
      withTiming(SHADOW_SWEEP_MID_OPACITY, {duration: aMs, easing: gentleOut}),
      withTiming(0, {duration: gMs + sMs, easing: gentleOut}),
    );

    return cancelAll;
  }, [
    transitionKey,
    isMotionResolved,
    spec,
    opacity,
    translateX,
    scale,
    rotateYDeg,
    spineOpacity,
    shadowSweepX,
    shadowSweepOpacity,
  ]);

  const animatedWrapStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      {perspective: PERSPECTIVE_DP},
      {translateX: translateX.value},
      {rotateY: `${rotateYDeg.value}deg`},
      {scale: scale.value},
    ],
  }));

  const spineStyle = useAnimatedStyle(() => ({
    opacity: spineOpacity.value,
    backgroundColor: spec.spineColor,
  }));

  const paperShadowStyle = useAnimatedStyle(() => ({
    opacity: shadowSweepOpacity.value,
    transform: [{translateX: shadowSweepX.value}],
  }));

  return (
    <View testID={testID} style={[styles.outer, style]}>
      <Animated.View
        testID={spec.reduceMotion ? `${testID}-reduced` : `${testID}-flip`}
        style={[styles.sheet, contentStyle, animatedWrapStyle]}>
        {children}
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        accessible={false}
        style={[styles.paperShadowSweep, paperShadowStyle]}
      />
      <Animated.View
        pointerEvents="none"
        accessible={false}
        style={[styles.hanjiEdgeCue, spineStyle]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
    flexShrink: 1,
    position: 'relative',
    overflow: 'hidden',
    elevation: 0,
  },
  sheet: {
    width: '100%',
    flexShrink: 1,
    elevation: 0,
  },
  paperShadowSweep: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: GHDS_SPACING.s8,
    backgroundColor: GHDS_COLORS.hanji.hanjiSpine,
  },
  hanjiEdgeCue: {
    position: 'absolute',
    top: GHDS_SPACING.edgeCueInsetDp,
    bottom: GHDS_SPACING.edgeCueInsetDp,
    left: 0,
    width: GHDS_SPACING.edgeCueWidthDp,
    borderRadius: GHDS_RADIUS.edgeCue,
  },
});
