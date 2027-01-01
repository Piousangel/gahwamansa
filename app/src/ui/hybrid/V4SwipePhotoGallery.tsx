import React, {useEffect, useMemo, useRef} from 'react';
import {
  PanResponder,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {GHDS_DURATIONS} from '../../design-system';
import {useReduceMotion} from '../motion';
import {triggerTactileHaptic} from '../tactile/tactileHaptics';
import {HybridPhotoMat} from './HybridPrimitives';

export const PHOTO_CROSSFADE_DURATION_MS = GHDS_DURATIONS.photoCrossfadeMs;
export const PHOTO_SETTLE_DRIFT_DP = 4;

export interface V4SwipePhotoGalleryProps {
  readonly source: ImageSourcePropType;
  readonly accessibilityLabel: string;
  readonly height: number;
  readonly radius?: number;
  readonly objectPosition?: string;
  readonly transitionKey: number | string;
  readonly onPrev: () => void;
  readonly onNext: () => void;
  readonly reduceMotionOverride?: boolean;
  readonly photoTestID?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

const SWIPE_THRESHOLD_DX = 36;
const PARALLAX_FACTOR = 0.35;
const SETTLE_SPRING = {damping: 22, stiffness: 260, mass: 0.9} as const;
const CROSSFADE_START_OPACITY = 0.45;

/**
 * 가화만사성 v4.2 — 사진 위 오버레이 화살표 0건 · 60fps Reanimated 소프트 크로스페이드 + 4px 드리프트 세틀(320ms) 갤러리.
 * - 사진 전환 시 320ms 부드러운 투명도 크로스페이드(0.45→1)와 미세 4px 드리프트 세틀을 UI 스레드에서 구동한다.
 * - 연타·빠른 스와이프 시 cancelAnimation으로 직전 프레임을 정리하고, reduceMotion=true 시 즉시 전환한다.
 */
export function V4SwipePhotoGallery({
  source,
  accessibilityLabel,
  height,
  radius = 22,
  objectPosition = 'center 22%',
  transitionKey,
  onPrev,
  onNext,
  reduceMotionOverride,
  photoTestID = 'living-frame-photo',
  testID = 'living-frame-photo-swipe',
  style,
}: V4SwipePhotoGalleryProps) {
  const systemReduce = useReduceMotion();
  const effectiveReduce = reduceMotionOverride ?? systemReduce;
  const dragX = useSharedValue(0);
  const fadeOpacity = useSharedValue(1);
  const driftX = useSharedValue(0);
  const lastDirRef = useRef<-1 | 0 | 1>(0);
  const prevKeyRef = useRef<number | string>(transitionKey);

  useEffect(() => {
    const cancelAll = () => {
      cancelAnimation(dragX);
      cancelAnimation(fadeOpacity);
      cancelAnimation(driftX);
    };

    if (prevKeyRef.current === transitionKey) {
      return cancelAll;
    }
    prevKeyRef.current = transitionKey;
    cancelAll();
    dragX.value = 0;

    if (effectiveReduce) {
      fadeOpacity.value = 1;
      driftX.value = 0;
      return cancelAll;
    }

    const dir = lastDirRef.current === 0 ? 1 : lastDirRef.current;
    const settleEasing = Easing.out(Easing.cubic);
    fadeOpacity.value = CROSSFADE_START_OPACITY;
    driftX.value = dir * PHOTO_SETTLE_DRIFT_DP;

    fadeOpacity.value = withTiming(1, {
      duration: PHOTO_CROSSFADE_DURATION_MS,
      easing: settleEasing,
    });
    driftX.value = withTiming(0, {
      duration: PHOTO_CROSSFADE_DURATION_MS,
      easing: settleEasing,
    });

    return cancelAll;
  }, [dragX, driftX, effectiveReduce, fadeOpacity, transitionKey]);

  const swipeResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_evt, gesture) => {
          if (!effectiveReduce) {
            const clamped = Math.max(-140, Math.min(140, gesture.dx));
            dragX.value = clamped;
          }
        },
        onPanResponderRelease: (_evt, gesture) => {
          if (gesture.dx <= -SWIPE_THRESHOLD_DX) {
            lastDirRef.current = 1;
            triggerTactileHaptic('pageTurn', {reduceMotion: effectiveReduce});
            onNext();
          } else if (gesture.dx >= SWIPE_THRESHOLD_DX) {
            lastDirRef.current = -1;
            triggerTactileHaptic('pageTurn', {reduceMotion: effectiveReduce});
            onPrev();
          } else {
            dragX.value = effectiveReduce ? 0 : withSpring(0, SETTLE_SPRING);
          }
        },
        onPanResponderTerminate: () => {
          dragX.value = effectiveReduce ? 0 : withSpring(0, SETTLE_SPRING);
        },
      }),
    [dragX, effectiveReduce, onNext, onPrev],
  );

  const animatedStyle = useAnimatedStyle(() => {
    if (effectiveReduce) {
      return {
        opacity: fadeOpacity.value,
      };
    }
    const dragAbs = Math.abs(dragX.value);
    const dragScale = interpolate(dragAbs, [0, 140], [1, 0.988], Extrapolation.CLAMP);
    const dragOpacity = interpolate(dragAbs, [0, 140], [1, 0.88], Extrapolation.CLAMP);

    return {
      opacity: fadeOpacity.value * dragOpacity,
      transform: [
        {translateX: dragX.value * PARALLAX_FACTOR + driftX.value},
        {scale: dragScale},
      ],
    };
  });

  return (
    <View
      testID={testID}
      style={[styles.wrap, style]}
      accessibilityActions={[
        {name: 'increment', label: '다음 장'},
        {name: 'decrement', label: '이전 장'},
      ]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'increment') {
          lastDirRef.current = 1;
          triggerTactileHaptic('pageTurn', {reduceMotion: effectiveReduce});
          onNext();
        } else if (event.nativeEvent.actionName === 'decrement') {
          lastDirRef.current = -1;
          triggerTactileHaptic('pageTurn', {reduceMotion: effectiveReduce});
          onPrev();
        }
      }}
      {...swipeResponder.panHandlers}>
      <Animated.View style={[styles.animWrap, animatedStyle]}>
        <HybridPhotoMat
          testID={photoTestID}
          source={source}
          height={height}
          radius={radius}
          objectPosition={objectPosition}
          accessibilityLabel={accessibilityLabel}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  animWrap: {
    width: '100%',
  },
});
