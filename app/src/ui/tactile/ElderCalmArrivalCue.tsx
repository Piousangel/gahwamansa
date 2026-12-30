import React, {useEffect, useMemo, useRef} from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  computeElderCalmArrivalSpec,
  type ElderCalmArrivalStage,
} from '../../shared/tactileStaging';
import {hybridColors, hybridRadii} from '../../theme/hybridTokens';
import {hybridFontStyle} from '../../theme/typography';
import {useResolvedReduceMotion} from '../motion';
import {AmberBreathRing} from './AmberBreathRing';

export interface ElderCalmArrivalFrameProps {
  readonly transitionKey: string | number;
  readonly reduceMotionOverride?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
  readonly children: React.ReactNode;
}

/**
 * 첫 10초 시니어 화면용 0-CLS 한지 안착 래퍼 (순수 비-상업 공용 UI).
 * - transform(translateY/scale)과 opacity만 GPU 합성(useNativeDriver: true)하여 레이아웃 점프 0을 보장한다.
 * - OS 동작 줄이기(reduceMotion) 판정 완료 전 첫 프레임 모션을 보류한다.
 */
export function ElderCalmArrivalFrame({
  transitionKey,
  reduceMotionOverride,
  style,
  testID = 'elder-calm-arrival-frame',
  children,
}: ElderCalmArrivalFrameProps) {
  const systemReduce = useResolvedReduceMotion();
  const isMotionResolved = reduceMotionOverride !== undefined || systemReduce !== null;
  const effectiveReduce = reduceMotionOverride ?? (systemReduce ?? true);
  const spec = useMemo(
    () => computeElderCalmArrivalSpec('arrived', effectiveReduce),
    [effectiveReduce],
  );

  const opacity = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const stopActive = () => {
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;
    };

    stopActive();

    if (!isMotionResolved) {
      opacity.setValue(1);
      translateY.setValue(0);
      scale.setValue(1);
      return stopActive;
    }

    if (spec.reduceMotion) {
      translateY.setValue(0);
      scale.setValue(1);
      opacity.setValue(0.65);
      const fade = Animated.timing(opacity, {
        toValue: 1,
        duration: spec.settleArc.glideMs,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      activeAnimRef.current = fade;
      fade.start();
      return stopActive;
    }

    const hanjiCurve = Easing.bezier(0.22, 1, 0.36, 1);
    opacity.setValue(0.8);
    translateY.setValue(8);
    scale.setValue(0.99);

    const sequence = Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: spec.settleArc.anticipationMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 9,
          duration: spec.settleArc.anticipationMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.994,
          duration: spec.settleArc.anticipationMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0.98,
          duration: spec.settleArc.glideMs,
          easing: hanjiCurve,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 1,
          duration: spec.settleArc.glideMs,
          easing: hanjiCurve,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.999,
          duration: spec.settleArc.glideMs,
          easing: hanjiCurve,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: spec.settleArc.settleMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: spec.settleArc.settleMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: spec.settleArc.settleMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]);

    activeAnimRef.current = sequence;
    sequence.start();
    return stopActive;
  }, [transitionKey, isMotionResolved, spec, opacity, translateY, scale]);

  const animStyle = {
    opacity,
    transform: [{translateY}, {scale}],
  };

  return (
    <View testID={testID} style={[styles.frameOuter, style]}>
      <Animated.View style={[styles.frameInner, animStyle]}>{children}</Animated.View>
    </View>
  );
}

export interface ElderCalmArrivalCueProps {
  readonly stage: ElderCalmArrivalStage;
  readonly compact?: boolean;
  readonly reduceMotionOverride?: boolean;
  readonly onAcknowledge?: () => void;
  readonly testID?: string;
}

/**
 * 첫 10초 시니어 연결·도착 호박빛 호흡 및 단계 안착 카드 (순수 비-상업 공용 UI).
 * - 큰 글씨(20pt+ / 2.0x), 넉넉한 버튼(52dp+ / >=12dp 간격), 느린 호박빛 호흡 링(2600ms)을 결합한다.
 * - OS 동작 줄이기(reduceMotion) 판정 완료 전 첫 프레임 모션을 보류해 플래시를 원천 차단한다.
 */
export function ElderCalmArrivalCue({
  stage,
  compact = false,
  reduceMotionOverride,
  onAcknowledge,
  testID = 'elder-calm-arrival',
}: ElderCalmArrivalCueProps) {
  const systemReduce = useResolvedReduceMotion();
  const effectiveReduce = reduceMotionOverride ?? (systemReduce ?? true);

  const spec = useMemo(
    () => computeElderCalmArrivalSpec(stage, effectiveReduce),
    [stage, effectiveReduce],
  );

  const cardSurfaceStyle = useMemo<ViewStyle>(
    () => ({backgroundColor: spec.colors.surface}),
    [spec.colors.surface],
  );
  const bodyColorStyle = useMemo(() => ({color: spec.colors.body}), [spec.colors.body]);

  const cardNode = (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={spec.accessibilityLabel}
      style={[styles.card, compact ? styles.cardCompact : null, cardSurfaceStyle]}>
      <AmberBreathRing
        testID={`${testID}-ring`}
        mode={spec.breathMode}
        intensity={spec.breathIntensity}
        reduceMotionOverride={effectiveReduce}
        statusLabelOverride={spec.headline}
        elder
        embedded
      />

      <Text
        testID={`${testID}-guidance`}
        maxFontSizeMultiplier={spec.typography.maxFontSizeMultiplier}
        style={[styles.guidance, bodyColorStyle]}>
        {spec.guidance}
      </Text>

      {onAcknowledge ? (
        <Pressable
          testID={`${testID}-ack`}
          accessibilityRole="button"
          accessibilityLabel={spec.acknowledgeLabel}
          onPress={onAcknowledge}
          style={({pressed}) => [styles.ackButton, pressed ? styles.ackButtonPressed : null]}>
          <Text
            maxFontSizeMultiplier={spec.typography.maxFontSizeMultiplier}
            style={styles.ackLabel}>
            {spec.acknowledgeLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );

  if (spec.stage === 'entry') {
    return cardNode;
  }

  return (
    <ElderCalmArrivalFrame
      testID={`${testID}-transition`}
      transitionKey={spec.stage}
      reduceMotionOverride={effectiveReduce}>
      {cardNode}
    </ElderCalmArrivalFrame>
  );
}

const styles = StyleSheet.create({
  frameOuter: {
    width: '100%',
    flexShrink: 1,
  },
  frameInner: {
    width: '100%',
    flexShrink: 1,
  },
  card: {
    borderRadius: hybridRadii.surface,
    borderWidth: 0,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  cardCompact: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  guidance: {
    fontSize: 20,
    lineHeight: 29,
    letterSpacing: -0.2,
    ...hybridFontStyle('sansRegular'),
  },
  ackButton: {
    minHeight: 52,
    borderRadius: 999,
    borderWidth: 0,
    backgroundColor: hybridColors.warmCream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  ackButtonPressed: {
    backgroundColor: hybridColors.cottonHanji,
  },
  ackLabel: {
    fontSize: 20,
    lineHeight: 26,
    color: hybridColors.espresso,
    ...hybridFontStyle('sansSemiBold'),
  },
});
