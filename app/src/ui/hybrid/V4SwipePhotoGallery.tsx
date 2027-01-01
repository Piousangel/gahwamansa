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
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {GHDS_DURATIONS} from '../../design-system';
import {hapticKeyTap} from '../haptic';
import {useReduceMotion} from '../motion';
import {HybridPhotoMat} from './HybridPrimitives';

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

/**
 * 가화만사성 v4 — 사진 위 오버레이 화살표 0건 · 60fps Reanimated 스와이프 크로스페이드 + 미세 패럴랙스 갤러리.
 * - 가족 사진 위에 얹혀 얼굴·풍경을 가리던 검은 원형 화살표 버튼을 전면 제거.
 * - 가로 스와이프 시 UI 스레드에서 translateX(0.35배율) · scale(0.985→1) · opacity 크로스페이드를 구동한다.
 * - reduceMotion=true 시 이동/스케일 0, 160ms 부드러운 투명도 페이드로 안전 폴백한다.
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
  const enterProgress = useSharedValue(1);
  const lastDirRef = useRef<-1 | 0 | 1>(0);
  const prevKeyRef = useRef<number | string>(transitionKey);

  useEffect(() => {
    if (prevKeyRef.current === transitionKey) {
      return;
    }
    prevKeyRef.current = transitionKey;
    dragX.value = 0;

    if (effectiveReduce) {
      enterProgress.value = 0.68;
      enterProgress.value = withTiming(1, {
        duration: GHDS_DURATIONS.reduceMotionFadeMs,
        easing: Easing.out(Easing.quad),
      });
      return;
    }

    enterProgress.value = 0;
    enterProgress.value = withSpring(1, SETTLE_SPRING);
  }, [dragX, effectiveReduce, enterProgress, transitionKey]);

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
            hapticKeyTap();
            onNext();
          } else if (gesture.dx >= SWIPE_THRESHOLD_DX) {
            lastDirRef.current = -1;
            hapticKeyTap();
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
        opacity: enterProgress.value,
      };
    }
    const dir = lastDirRef.current;
    const enterTranslate = interpolate(enterProgress.value, [0, 1], [dir * 22, 0], Extrapolation.CLAMP);
    const enterScale = interpolate(enterProgress.value, [0, 1], [0.985, 1], Extrapolation.CLAMP);
    const enterOpacity = interpolate(enterProgress.value, [0, 1], [0.78, 1], Extrapolation.CLAMP);

    const dragAbs = Math.abs(dragX.value);
    const dragScale = interpolate(dragAbs, [0, 140], [1, 0.985], Extrapolation.CLAMP);
    const dragOpacity = interpolate(dragAbs, [0, 140], [1, 0.86], Extrapolation.CLAMP);

    return {
      opacity: enterOpacity * dragOpacity,
      transform: [
        {translateX: dragX.value * PARALLAX_FACTOR + enterTranslate},
        {scale: enterScale * dragScale},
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
          onNext();
        } else if (event.nativeEvent.actionName === 'decrement') {
          lastDirRef.current = -1;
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
