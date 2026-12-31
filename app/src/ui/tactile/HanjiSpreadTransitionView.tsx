import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import {GHDS_RADIUS, GHDS_SPACING, resolveGhdsEasing} from '../../design-system';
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

/**
 * 한지 책장 펼침·페이지 전개 이징 컨테이너 (GHDS v1.0 SSOT 적용, 순수 비-상업 공용 UI).
 * - Anticipation(60ms 미세 들림) -> Unfold(220ms cubic-bezier 0.22,1,0.36,1 본편 전개) -> Settle(100ms 안착).
 * - transform과 opacity만 사용하여 360dp 및 2.0x 큰글씨에서도 레이아웃 점프 0을 보장한다.
 * - OS 동작 줄이기(reduceMotion) 판정 완료 전 첫 프레임 모션을 보류하고, 켜짐 시 160ms 크로스페이드로 전환한다.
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

  const opacity = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const spineOpacity = useRef(new Animated.Value(0)).current;
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const stopActive = () => {
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;
    };

    stopActive();

    if (!isMotionResolved) {
      translateX.setValue(0);
      scale.setValue(1);
      spineOpacity.setValue(0);
      opacity.setValue(1);
      return stopActive;
    }

    const gentleOut = resolveGhdsEasing(Easing, 'gentleOut');
    const reduceFade = resolveGhdsEasing(Easing, 'reduceFade');

    if (spec.reduceMotion) {
      translateX.setValue(0);
      scale.setValue(1);
      spineOpacity.setValue(0);
      opacity.setValue(spec.arc.glide.fromOpacity);
      const fade = Animated.timing(opacity, {
        toValue: spec.arc.glide.toOpacity,
        duration: spec.totalDurationMs,
        easing: reduceFade,
        useNativeDriver: true,
      });
      activeAnimRef.current = fade;
      fade.start();
      return stopActive;
    }

    const hanjiCurve = resolveGhdsEasing(Easing, 'hanjiUnfold');

    opacity.setValue(spec.arc.startOpacity);
    translateX.setValue(spec.arc.startTranslateX);
    scale.setValue(spec.arc.startScale);
    spineOpacity.setValue(0.45);

    const sequence = Animated.sequence([
      // Phase 1: Anticipation (미세 종이 들림 · 책등 음영 심화)
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: spec.arc.anticipation.liftOpacity,
          duration: spec.arc.anticipation.durationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
        Animated.timing(translateX, {
          toValue: spec.arc.anticipation.toTranslateX,
          duration: spec.arc.anticipation.durationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: spec.arc.anticipation.scale,
          duration: spec.arc.anticipation.durationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
        Animated.timing(spineOpacity, {
          toValue: spec.spinePeakOpacity,
          duration: spec.arc.anticipation.durationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
      ]),
      // Phase 2: Unfold (본편 한지 전개 · 최고 속도 구간)
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: spec.arc.glide.toOpacity,
          duration: spec.arc.glide.durationMs,
          easing: hanjiCurve,
          useNativeDriver: true,
        }),
        Animated.timing(translateX, {
          toValue: spec.arc.glide.toTranslateX,
          duration: spec.arc.glide.durationMs,
          easing: hanjiCurve,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: spec.arc.glide.scale,
          duration: spec.arc.glide.durationMs,
          easing: hanjiCurve,
          useNativeDriver: true,
        }),
        Animated.timing(spineOpacity, {
          toValue: 0.2,
          duration: spec.arc.glide.durationMs,
          easing: hanjiCurve,
          useNativeDriver: true,
        }),
      ]),
      // Phase 3: Settle (여유로운 정갈한 안착)
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: spec.arc.settle.finalOpacity,
          duration: spec.arc.settle.durationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
        Animated.timing(translateX, {
          toValue: spec.arc.settle.finalTranslateX,
          duration: spec.arc.settle.durationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: spec.arc.settle.finalScale,
          duration: spec.arc.settle.durationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
        Animated.timing(spineOpacity, {
          toValue: 0,
          duration: spec.arc.settle.durationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
      ]),
    ]);

    activeAnimRef.current = sequence;
    sequence.start();
    return stopActive;
  }, [transitionKey, isMotionResolved, spec, opacity, translateX, scale, spineOpacity]);

  const animatedWrapStyle = {
    opacity,
    transform: [{translateX}, {scale}],
  };
  const spineStyle = {
    opacity: spineOpacity,
    backgroundColor: spec.spineColor,
  };

  return (
    <View testID={testID} style={[styles.outer, style]}>
      <Animated.View style={[styles.sheet, contentStyle, animatedWrapStyle]}>
        {children}
      </Animated.View>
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
  },
  sheet: {
    width: '100%',
    flexShrink: 1,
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
