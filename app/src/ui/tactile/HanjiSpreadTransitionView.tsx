import React, {useEffect, useMemo} from 'react';
import {StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING, resolveGhdsEasing} from '../../design-system';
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

const PERSPECTIVE_DP = 1200;
const FLIP_MAX_DEG = 12;
const FLIP_OPEN_DEG = 6;
const SHADOW_SWEEP_START_X = 28;
const SHADOW_SWEEP_MID_OPACITY = 0.14;

/**
 * 가화만사성 v4 — Reanimated 60fps 3D 원근 한지 책장 플립 전환 컨테이너.
 * - 페이지 전환 시 UI 스레드에서 perspective: 1200, rotateY(±12deg → 0deg), opacity 및 미세 종이 섀도 이동을 구동한다.
 * - transform과 opacity만 사용하여 Android 저사양에서도 60fps 및 0-레이아웃 점프를 보장한다.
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
    const liftDeg = startDeg * 0.72;

    opacity.value = spec.arc.startOpacity;
    translateX.value = spec.arc.startTranslateX;
    scale.value = spec.arc.startScale;
    rotateYDeg.value = startDeg;
    spineOpacity.value = 0.45;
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

    translateX.value = withSequence(
      withTiming(spec.arc.anticipation.toTranslateX, {duration: aMs, easing: gentleOut}),
      withTiming(spec.arc.glide.toTranslateX, {duration: gMs, easing: hanjiCurve}),
      withTiming(spec.arc.settle.finalTranslateX, {duration: sMs, easing: gentleOut}),
    );

    scale.value = withSequence(
      withTiming(spec.arc.anticipation.scale, {duration: aMs, easing: gentleOut}),
      withTiming(spec.arc.glide.scale, {duration: gMs, easing: hanjiCurve}),
      withTiming(spec.arc.settle.finalScale, {duration: sMs, easing: gentleOut}),
    );

    rotateYDeg.value = withSequence(
      withTiming(liftDeg, {duration: aMs, easing: gentleOut}),
      withTiming(dirSign * 1.2, {duration: gMs, easing: hanjiCurve}),
      withTiming(0, {duration: sMs, easing: gentleOut}),
    );

    spineOpacity.value = withSequence(
      withTiming(spec.spinePeakOpacity, {duration: aMs, easing: gentleOut}),
      withTiming(0.2, {duration: gMs, easing: hanjiCurve}),
      withTiming(0, {duration: sMs, easing: gentleOut}),
    );

    shadowSweepX.value = withSequence(
      withTiming(dirSign * 14, {duration: aMs, easing: gentleOut}),
      withTiming(0, {duration: gMs + sMs, easing: hanjiCurve}),
    );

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
  },
  sheet: {
    width: '100%',
    flexShrink: 1,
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
