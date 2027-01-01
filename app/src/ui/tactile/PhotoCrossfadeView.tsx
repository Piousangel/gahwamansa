import React, {useEffect, useRef} from 'react';
import {StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {GHDS_DURATIONS, resolveGhdsEasing} from '../../design-system';
import {useResolvedReduceMotion} from '../motion';

export const PHOTO_CROSSFADE_SPEC = {
  durationMs: GHDS_DURATIONS.photoCrossfadeMs,
  driftDp: 4,
  startOpacity: 0.42,
} as const;

export interface PhotoCrossfadeViewProps {
  readonly transitionKey: string | number;
  readonly reduceMotionOverride?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}

/**
 * 가화만사성 v4.2 — Reanimated 60fps 소프트 크로스페이드 + 미세 4px 드리프트 세틀(320ms).
 * - 야간 OLED 15분 ±2dp 번인 드리프트 컨테이너 내부에서도 독립 transform/opacity만 구동해 무충돌.
 * - 연타·빠른 사진 전환 시 cancelAnimation으로 이전 프레임을 즉시 정리하고, reduceMotion=true 시 즉시 전환한다.
 */
export function PhotoCrossfadeView({
  transitionKey,
  reduceMotionOverride,
  testID = 'photo-crossfade-view',
  style,
  children,
}: PhotoCrossfadeViewProps) {
  const systemReduce = useResolvedReduceMotion();
  const isMotionResolved = reduceMotionOverride !== undefined || systemReduce !== null;
  const effectiveReduce = reduceMotionOverride ?? (systemReduce ?? true);

  const opacity = useSharedValue(1);
  const translateY = useSharedValue(0);
  const prevKeyRef = useRef<string | number>(transitionKey);

  useEffect(() => {
    const cancelAll = () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };

    if (prevKeyRef.current === transitionKey) {
      return cancelAll;
    }
    prevKeyRef.current = transitionKey;
    cancelAll();

    if (!isMotionResolved || effectiveReduce) {
      opacity.value = 1;
      translateY.value = 0;
      return cancelAll;
    }

    const settleCurve = resolveGhdsEasing(Easing, 'hanjiUnfold');
    opacity.value = PHOTO_CROSSFADE_SPEC.startOpacity;
    translateY.value = PHOTO_CROSSFADE_SPEC.driftDp;

    opacity.value = withTiming(1, {
      duration: PHOTO_CROSSFADE_SPEC.durationMs,
      easing: settleCurve,
    });
    translateY.value = withTiming(0, {
      duration: PHOTO_CROSSFADE_SPEC.durationMs,
      easing: settleCurve,
    });

    return cancelAll;
  }, [effectiveReduce, isMotionResolved, opacity, transitionKey, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{translateY: translateY.value}],
  }));

  return (
    <View testID={testID} style={[styles.outer, style]}>
      <Animated.View
        testID={effectiveReduce ? `${testID}-reduced` : `${testID}-animated`}
        style={[styles.inner, animStyle]}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
    flexShrink: 1,
    elevation: 0,
  },
  inner: {
    width: '100%',
    flexShrink: 1,
    elevation: 0,
  },
});
