import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import {
  computeHanjiSpreadTransition,
  type HanjiTransitionDirection,
} from '../../shared/tactileStaging';
import {hybridColors} from '../../theme/hybridTokens';
import {useReduceMotion} from '../motion';

export interface HanjiSpreadTransitionViewProps {
  readonly transitionKey: string | number;
  readonly direction?: HanjiTransitionDirection;
  readonly pageIndex?: number;
  readonly totalPages?: number;
  readonly reduceMotionOverride?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}

/**
 * 한지 책장 펼침·페이지 전개 이징 컨테이너 (순수 비-상업 공용 UI).
 * - Anticipation(미세 들림) -> Glide(cubic-bezier 0.22, 1, 0.36, 1) -> Settle 3단계 아크.
 * - transform과 opacity만 사용하여 360dp 및 2.0x 큰글씨에서도 레이아웃 점프 0을 보장한다.
 * - 동작 줄이기(reduceMotion) 시 160ms 부드러운 크로스페이드로 자동 전환한다.
 */
export function HanjiSpreadTransitionView({
  transitionKey,
  direction = 'open',
  pageIndex = 0,
  totalPages = 1,
  reduceMotionOverride,
  testID = 'hanji-spread-transition',
  style,
  children,
}: HanjiSpreadTransitionViewProps) {
  const systemReduce = useReduceMotion();
  const effectiveReduce = reduceMotionOverride ?? systemReduce;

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

    if (spec.reduceMotion) {
      translateX.setValue(0);
      scale.setValue(1);
      spineOpacity.setValue(0);
      opacity.setValue(spec.arc.glide.fromOpacity);
      const fade = Animated.timing(opacity, {
        toValue: spec.arc.glide.toOpacity,
        duration: spec.totalDurationMs,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      activeAnimRef.current = fade;
      fade.start();
      return stopActive;
    }

    const [x1, y1, x2, y2] = spec.arc.glide.bezier;
    const hanjiCurve = Easing.bezier(x1, y1, x2, y2);

    opacity.setValue(spec.arc.glide.fromOpacity);
    translateX.setValue(spec.arc.glide.fromTranslateX);
    scale.setValue(spec.arc.anticipation.scale);
    spineOpacity.setValue(0.32);

    const sequence = Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: spec.arc.anticipation.liftOpacity,
          duration: spec.arc.anticipation.durationMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(translateX, {
          toValue: spec.arc.anticipation.translateX,
          duration: spec.arc.anticipation.durationMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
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
        Animated.timing(spineOpacity, {
          toValue: 0,
          duration: spec.arc.glide.durationMs,
          easing: hanjiCurve,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(scale, {
        toValue: spec.arc.settle.finalScale,
        duration: spec.arc.settle.durationMs,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);

    activeAnimRef.current = sequence;
    sequence.start();
    return stopActive;
  }, [transitionKey, spec, opacity, translateX, scale, spineOpacity]);

  const animatedWrapStyle = {
    opacity,
    transform: [{translateX}, {scale}],
  };
  const spineStyle = {opacity: spineOpacity};

  return (
    <View testID={testID} style={[styles.outer, style]}>
      <Animated.View style={[styles.sheet, animatedWrapStyle]}>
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
    top: 8,
    bottom: 8,
    left: 0,
    width: 4,
    borderRadius: 2,
    backgroundColor: hybridColors.inkTrack,
  },
});
