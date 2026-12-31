import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';
import {
  GHDS_COLORS,
  GHDS_DURATIONS,
  GHDS_ELEVATION,
  GHDS_RADIUS,
  GHDS_SPACING,
  resolveGhdsEasing,
  resolveGhdsMotion,
} from '../../design-system';
import {GhdsText} from '../ghds/GhdsText';
import {useResolvedReduceMotion} from '../motion';

export interface WarmHeartEchoBannerProps {
  readonly visible: boolean;
  readonly senderLine: string;
  readonly triggerKey?: number;
  readonly reduceMotionOverride?: boolean;
  readonly testID?: string;
}

/**
 * 어르신 '마음 전하기' 3단계 촉각 여운 배너 (GHDS v1.2 SSOT · 순수 비-상업 시니어 UI).
 * - Phase 1 Anticipation(숨 고름) → Phase 2 Impact(매화·호박빛 낙관 울림) → Phase 3 Settle(한지 안착).
 * - useNativeDriver: true (opacity, transform 전용) · OS 동작 줄이기(reduceMotion) 시 160ms 정적 온기 페이드.
 */
export function WarmHeartEchoBanner({
  visible,
  senderLine,
  triggerKey = 0,
  reduceMotionOverride,
  testID = 'warm-heart-echo-banner',
}: WarmHeartEchoBannerProps) {
  const systemReduce = useResolvedReduceMotion();
  const isMotionResolved = reduceMotionOverride !== undefined || systemReduce !== null;
  const effectiveReduce = reduceMotionOverride ?? (systemReduce ?? true);

  const motion = useMemo(
    () => resolveGhdsMotion('waxSealStamp', {reduceMotion: effectiveReduce}),
    [effectiveReduce],
  );

  const cardOpacity = useRef(new Animated.Value(1)).current;
  const cardTranslateY = useRef(new Animated.Value(0)).current;
  const sealScale = useRef(new Animated.Value(1)).current;
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const stopActive = () => {
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;
    };

    stopActive();

    if (!visible) {
      return stopActive;
    }

    if (!isMotionResolved) {
      cardOpacity.setValue(1);
      cardTranslateY.setValue(0);
      sealScale.setValue(1);
      return stopActive;
    }

    const gentleOut = resolveGhdsEasing(Easing, 'gentleOut');
    const reduceFade = resolveGhdsEasing(Easing, 'reduceFade');
    const sealLanding = resolveGhdsEasing(Easing, 'sealLanding');

    if (motion.reduceMotion) {
      cardTranslateY.setValue(0);
      sealScale.setValue(1);
      cardOpacity.setValue(0.35);
      const fade = Animated.timing(cardOpacity, {
        toValue: 1,
        duration: GHDS_DURATIONS.reduceMotionFadeMs,
        easing: reduceFade,
        useNativeDriver: true,
      });
      activeAnimRef.current = fade;
      fade.start();
      return stopActive;
    }

    cardOpacity.setValue(0.65);
    cardTranslateY.setValue(6);
    sealScale.setValue(0.92);

    const sequence = Animated.sequence([
      // Phase 1: Anticipation (부드러운 숨 고름)
      Animated.parallel([
        Animated.timing(cardOpacity, {
          toValue: 0.85,
          duration: motion.anticipationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
        Animated.timing(cardTranslateY, {
          toValue: 7,
          duration: motion.anticipationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
        Animated.timing(sealScale, {
          toValue: 0.96,
          duration: motion.anticipationMs,
          easing: gentleOut,
          useNativeDriver: true,
        }),
      ]),
      // Phase 2: Impact (매화·호박빛 온기 착지)
      Animated.parallel([
        Animated.timing(cardOpacity, {
          toValue: 1,
          duration: motion.mainMs,
          easing: sealLanding,
          useNativeDriver: true,
        }),
        Animated.timing(cardTranslateY, {
          toValue: 0,
          duration: motion.mainMs,
          easing: sealLanding,
          useNativeDriver: true,
        }),
        Animated.timing(sealScale, {
          toValue: 1.04,
          duration: motion.mainMs,
          easing: sealLanding,
          useNativeDriver: true,
        }),
      ]),
      // Phase 3: Settle (고요한 한지 안착)
      Animated.timing(sealScale, {
        toValue: 1,
        duration: motion.settleMs,
        easing: gentleOut,
        useNativeDriver: true,
      }),
    ]);

    activeAnimRef.current = sequence;
    sequence.start();
    return stopActive;
  }, [visible, triggerKey, isMotionResolved, motion, cardOpacity, cardTranslateY, sealScale]);

  if (!visible) {
    return null;
  }

  const cardAnimStyle = {
    opacity: cardOpacity,
    transform: [{translateY: cardTranslateY}],
  };
  const sealAnimStyle = {
    transform: [{scale: sealScale}],
  };

  return (
    <Animated.View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={`따뜻한 마음을 전했어요. ${senderLine}에게 반가운 마음이 전해졌어요`}
      style={[styles.card, cardAnimStyle]}>
      <Animated.View
        testID={`${testID}-seal`}
        accessible={false}
        style={[styles.sealBadge, sealAnimStyle]}>
        <GhdsText role="sealGlyph" tone="onAccent" align="center">
          마음
        </GhdsText>
      </Animated.View>
      <View style={styles.copyCol}>
        <GhdsText testID={`${testID}-title`} role="elderHeading" tone="accent">
          따뜻한 마음을 전했어요
        </GhdsText>
        <GhdsText testID={`${testID}-body`} role="elderBody" tone="primary">
          {`${senderLine}에게 반가운 마음이 바로 전해졌어요`}
        </GhdsText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: GHDS_SPACING.s35,
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.surface,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s35,
  },
  sealBadge: {
    minWidth: GHDS_SPACING.touchMin,
    minHeight: GHDS_SPACING.touchMin,
    borderRadius: GHDS_RADIUS.sealStamp,
    backgroundColor: GHDS_COLORS.hanji.accentSurface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: GHDS_SPACING.s2,
  },
  copyCol: {
    flex: 1,
    minWidth: GHDS_SPACING.copyColMinWidthDp,
    gap: GHDS_SPACING.s1,
  },
});
