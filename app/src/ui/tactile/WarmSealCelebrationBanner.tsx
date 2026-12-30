import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Easing, StyleSheet, Text, View, type ViewStyle} from 'react-native';
import {
  computeFamilySealCelebration,
  type FamilySealCelebrationKind,
} from '../../shared/tactileStaging';
import {hybridRadii} from '../../theme/hybridTokens';
import {hybridFontStyle} from '../../theme/typography';
import {useResolvedReduceMotion} from '../motion';

export interface WarmSealCelebrationBannerProps {
  readonly kind: FamilySealCelebrationKind;
  readonly visible: boolean;
  readonly triggerKey?: string | number;
  readonly elder?: boolean;
  readonly reduceMotionOverride?: boolean;
  readonly onSettled?: () => void;
  readonly testID?: string;
}

/**
 * 초대·첫 연결·구술 저장 완료 따뜻한 매화 낙관 인장 여운 배너 (순수 비-상업 공용 UI).
 * - 매화 적갈(#762A18) 낙관 착지 + 솔잎(#56614E)·닥나무 한지(#78634B)·호박빛(#8C4718) 절제 종이꽃(최대 6조각).
 * - 모든 비텍스트 그래픽 요소가 배경(#FAF6F0) 대비 WCAG SC 1.4.11 >= 3.0:1 명암비를 충족한다.
 * - OS 동작 줄이기(reduceMotion) 판정 완료 전 첫 프레임 모션을 보류하며, 언마운트 시 애니메이션·타이머를 즉시 정리한다.
 */
export function WarmSealCelebrationBanner({
  kind,
  visible,
  triggerKey = 0,
  elder = false,
  reduceMotionOverride,
  onSettled,
  testID = 'warm-seal-celebration',
}: WarmSealCelebrationBannerProps) {
  const systemReduce = useResolvedReduceMotion();
  const isMotionResolved = reduceMotionOverride !== undefined || systemReduce !== null;
  const effectiveReduce = reduceMotionOverride ?? (systemReduce ?? true);

  const spec = useMemo(
    () => computeFamilySealCelebration(kind, effectiveReduce),
    [kind, effectiveReduce],
  );

  const [settled, setSettled] = useState(false);
  const sealScale = useRef(new Animated.Value(1)).current;
  const sealOpacity = useRef(new Animated.Value(1)).current;
  const petalProgressRef = useRef<Animated.Value[]>(
    Array.from({length: 6}, () => new Animated.Value(0)),
  );
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;

  useEffect(() => {
    const cleanup = () => {
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    cleanup();

    if (!visible) {
      setSettled(false);
      return cleanup;
    }

    setSettled(false);

    if (!isMotionResolved) {
      sealScale.setValue(1);
      sealOpacity.setValue(1);
      for (const v of petalProgressRef.current) {
        v.setValue(0);
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setSettled(true);
        onSettledRef.current?.();
      }, spec.arc.autoSettleAfterMs);
      return cleanup;
    }

    sealScale.setValue(spec.sealMotion.fromScale);
    sealOpacity.setValue(spec.sealMotion.fromOpacity);
    for (const v of petalProgressRef.current) {
      v.setValue(0);
    }

    const sealAnim = spec.reduceMotion
      ? Animated.timing(sealOpacity, {
          toValue: spec.sealMotion.toOpacity,
          duration: spec.arc.impactMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        })
      : Animated.sequence([
          Animated.delay(spec.arc.anticipationMs),
          Animated.parallel([
            Animated.timing(sealScale, {
              toValue: spec.sealMotion.toScale,
              duration: spec.arc.impactMs,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(sealOpacity, {
              toValue: spec.sealMotion.toOpacity,
              duration: spec.arc.impactMs,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
          Animated.delay(spec.arc.settleMs),
        ]);

    const petalAnims = spec.petals.map((petal, idx) => {
      const progress = petalProgressRef.current[idx] ?? new Animated.Value(0);
      return Animated.sequence([
        Animated.delay(petal.delayMs),
        Animated.timing(progress, {
          toValue: 1,
          duration: petal.durationMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
    });

    const composite =
      petalAnims.length > 0 ? Animated.parallel([sealAnim, ...petalAnims]) : sealAnim;
    activeAnimRef.current = composite;
    composite.start();

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setSettled(true);
      onSettledRef.current?.();
    }, spec.arc.autoSettleAfterMs);

    return cleanup;
  }, [visible, triggerKey, isMotionResolved, spec, sealScale, sealOpacity]);

  const containerBgStyle = useMemo<ViewStyle>(
    () => ({backgroundColor: spec.surfaceColor}),
    [spec.surfaceColor],
  );
  const sealBgStyle = useMemo<ViewStyle>(
    () => ({backgroundColor: spec.sealColor}),
    [spec.sealColor],
  );
  const sealGlyphColorStyle = useMemo(
    () => ({color: spec.sealInkColor}),
    [spec.sealInkColor],
  );
  const titleColorStyle = useMemo(() => ({color: spec.titleColor}), [spec.titleColor]);
  const bodyColorStyle = useMemo(() => ({color: spec.bodyColor}), [spec.bodyColor]);

  if (!visible) {
    return null;
  }

  const sealAnimatedStyle = {
    opacity: sealOpacity,
    transform: [{scale: sealScale}],
  };

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={spec.accessibilityLabel}
      style={[styles.banner, containerBgStyle]}>
      <View style={styles.sealCluster} accessible={false}>
        {!settled
          ? spec.petals.map((petal, idx) => {
              const progress = petalProgressRef.current[idx] ?? petalProgressRef.current[0];
              const tx = progress.interpolate({
                inputRange: [0, 1],
                outputRange: [petal.startX * 0.35, petal.startX * 0.6 + petal.driftX],
              });
              const ty = progress.interpolate({
                inputRange: [0, 1],
                outputRange: [4, petal.driftY],
              });
              const po = progress.interpolate({
                inputRange: [0, 0.35, 1],
                outputRange: [0, petal.maxOpacity, 0.25],
              });
              const petalStyle = {
                width: petal.sizeDp,
                height: petal.sizeDp,
                borderRadius: Math.round(petal.sizeDp / 3),
                backgroundColor: petal.color,
                opacity: po,
                transform: [{translateX: tx}, {translateY: ty}],
              };
              return (
                <Animated.View
                  key={petal.id}
                  testID={`${testID}-petal-${idx}`}
                  style={[styles.petal, petalStyle]}
                />
              );
            })
          : null}

        <Animated.View
          testID={`${testID}-seal`}
          style={[styles.sealStamp, sealBgStyle, sealAnimatedStyle]}>
          <Text
            maxFontSizeMultiplier={1.2}
            style={[styles.sealGlyph, sealGlyphColorStyle]}>
            {spec.sealGlyph}
          </Text>
        </Animated.View>
      </View>

      <View style={styles.copyCol}>
        <Text
          testID={`${testID}-title`}
          maxFontSizeMultiplier={elder ? 2.0 : 1.5}
          style={[elder ? styles.elderTitle : styles.childTitle, titleColorStyle]}>
          {spec.title}
        </Text>
        <Text
          testID={`${testID}-subtitle`}
          maxFontSizeMultiplier={elder ? 2.0 : 1.5}
          style={[elder ? styles.elderBody : styles.childBody, bodyColorStyle]}>
          {spec.subtitle}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
    borderRadius: hybridRadii.surface,
    borderWidth: 0,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  sealCluster: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  sealStamp: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealGlyph: {
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: 1.5,
    ...hybridFontStyle('serifBold'),
  },
  petal: {
    position: 'absolute',
  },
  copyCol: {
    flex: 1,
    minWidth: 170,
    gap: 4,
  },
  elderTitle: {
    fontSize: 20,
    lineHeight: 28,
    letterSpacing: -0.3,
    ...hybridFontStyle('serifBold'),
  },
  elderBody: {
    fontSize: 20,
    lineHeight: 29,
    letterSpacing: -0.2,
    ...hybridFontStyle('sansRegular'),
  },
  childTitle: {
    fontSize: 16,
    lineHeight: 23,
    letterSpacing: -0.25,
    ...hybridFontStyle('serifBold'),
  },
  childBody: {
    fontSize: 14,
    lineHeight: 21,
    letterSpacing: -0.1,
    ...hybridFontStyle('sansRegular'),
  },
});
