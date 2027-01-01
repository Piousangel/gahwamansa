import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Easing, StyleSheet, Text, View, type ViewStyle} from 'react-native';
import {
  GHDS_ELEVATION,
  GHDS_RADIUS,
  GHDS_SENIOR_SAFETY_LIMITS,
  GHDS_SPACING,
  GHDS_TYPOGRAPHY,
  resolveGhdsEasing,
} from '../../design-system';
import {
  computeFamilySealCelebration,
  type FamilySealCelebrationKind,
} from '../../shared/tactileStaging';
import {hybridFontStyle} from '../../theme/typography';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useResolvedReduceMotion} from '../motion';

export interface WarmSealCelebrationBannerProps {
  readonly kind: FamilySealCelebrationKind;
  readonly visible: boolean;
  readonly triggerKey?: string | number;
  readonly elder?: boolean;
  readonly titleOverride?: string;
  readonly subtitleOverride?: string;
  readonly reduceMotionOverride?: boolean;
  readonly onSettled?: () => void;
  readonly testID?: string;
}

/**
 * 초대·첫 연결·구술 저장 완료 따뜻한 매화 낙관 인장 여운 배너 (GHDS v1.0 SSOT 적용, 순수 비-상업 공용 UI).
 * - 매화 적갈 낙관 착지 + 솔잎·닥나무 한지·호박빛 절제 종이꽃(최대 6조각).
 * - 모든 비텍스트 그래픽 요소가 크림 배경 대비 SC 1.4.11 >= 3.0:1 명암비를 충족한다.
 * - OS 동작 줄이기(reduceMotion) 판정 완료 전 첫 프레임 모션을 보류하며, 언마운트 시 애니메이션·타이머를 즉시 정리한다.
 */
export function WarmSealCelebrationBanner({
  kind,
  visible,
  triggerKey = 0,
  elder = false,
  titleOverride,
  subtitleOverride,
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
    Array.from({length: GHDS_SENIOR_SAFETY_LIMITS.maxPetalCount}, () => new Animated.Value(0)),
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

    const gentleOut = resolveGhdsEasing(Easing, 'gentleOut');
    const reduceFade = resolveGhdsEasing(Easing, 'reduceFade');
    const sealLanding = resolveGhdsEasing(Easing, 'sealLanding');

    const sealAnim = spec.reduceMotion
      ? Animated.timing(sealOpacity, {
          toValue: spec.sealMotion.toOpacity,
          duration: spec.arc.impactMs,
          easing: reduceFade,
          useNativeDriver: true,
        })
      : Animated.sequence([
          Animated.delay(spec.arc.anticipationMs),
          Animated.parallel([
            Animated.timing(sealScale, {
              toValue: spec.sealMotion.toScale,
              duration: spec.arc.impactMs,
              easing: sealLanding,
              useNativeDriver: true,
            }),
            Animated.timing(sealOpacity, {
              toValue: spec.sealMotion.toOpacity,
              duration: spec.arc.impactMs,
              easing: gentleOut,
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
          easing: sealLanding,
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

  const resolvedTitle = titleOverride ?? spec.title;
  const resolvedSubtitle = subtitleOverride ?? spec.subtitle;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={titleOverride ? resolvedTitle : spec.accessibilityLabel}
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
                outputRange: [0, petal.maxOpacity, 0],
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
            {...koreanTextProps}
            maxFontSizeMultiplier={GHDS_TYPOGRAPHY.invariants.sealGlyphMaxFontScale}
            style={[styles.sealGlyph, sealGlyphColorStyle]}>
            {keepAllChildren(spec.sealGlyph)}
          </Text>
        </Animated.View>
      </View>

      <View style={styles.copyCol}>
        <Text
          {...koreanTextProps}
          testID={`${testID}-title`}
          maxFontSizeMultiplier={
            elder
              ? GHDS_TYPOGRAPHY.invariants.elderMaxFontScale
              : GHDS_TYPOGRAPHY.invariants.childMaxFontScale
          }
          style={[elder ? styles.elderTitle : styles.childTitle, titleColorStyle]}>
          {keepAllChildren(resolvedTitle)}
        </Text>
        {resolvedSubtitle.length > 0 ? (
          <Text
            {...koreanTextProps}
            testID={`${testID}-subtitle`}
            maxFontSizeMultiplier={
              elder
                ? GHDS_TYPOGRAPHY.invariants.elderMaxFontScale
                : GHDS_TYPOGRAPHY.invariants.childMaxFontScale
            }
            style={[elder ? styles.elderBody : styles.childBody, bodyColorStyle]}>
            {keepAllChildren(resolvedSubtitle)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: GHDS_SPACING.s35,
    borderRadius: GHDS_RADIUS.surface,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s35,
  },
  sealCluster: {
    width: GHDS_SPACING.sealClusterSizeDp,
    height: GHDS_SPACING.sealClusterSizeDp,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  sealStamp: {
    width: GHDS_SPACING.sealStampSizeDp,
    height: GHDS_SPACING.sealStampSizeDp,
    borderRadius: GHDS_RADIUS.sealStamp,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealGlyph: {
    fontSize: GHDS_TYPOGRAPHY.roles.sealGlyph.fontSize,
    lineHeight: GHDS_TYPOGRAPHY.roles.sealGlyph.lineHeight,
    letterSpacing: GHDS_TYPOGRAPHY.roles.sealGlyph.letterSpacing,
    ...hybridFontStyle('serifBold'),
  },
  petal: {
    position: 'absolute',
  },
  copyCol: {
    flex: 1,
    minWidth: GHDS_SPACING.copyColMinWidthDp,
    gap: GHDS_SPACING.s1,
  },
  elderTitle: {
    fontSize: GHDS_TYPOGRAPHY.roles.elderHeading.fontSize,
    lineHeight: GHDS_TYPOGRAPHY.roles.elderHeading.lineHeight,
    letterSpacing: GHDS_TYPOGRAPHY.roles.elderHeading.letterSpacing,
    ...hybridFontStyle('serifBold'),
  },
  elderBody: {
    fontSize: GHDS_TYPOGRAPHY.roles.elderBody.fontSize,
    lineHeight: GHDS_TYPOGRAPHY.roles.elderBody.lineHeight,
    letterSpacing: GHDS_TYPOGRAPHY.roles.elderBody.letterSpacing,
    ...hybridFontStyle('sansRegular'),
  },
  childTitle: {
    fontSize: GHDS_TYPOGRAPHY.roles.childTitle.fontSize,
    lineHeight: GHDS_TYPOGRAPHY.roles.childTitle.lineHeight,
    letterSpacing: GHDS_TYPOGRAPHY.roles.childTitle.letterSpacing,
    ...hybridFontStyle('serifBold'),
  },
  childBody: {
    fontSize: GHDS_TYPOGRAPHY.roles.childBody.fontSize,
    lineHeight: GHDS_TYPOGRAPHY.roles.childBody.lineHeight,
    letterSpacing: GHDS_TYPOGRAPHY.roles.childBody.letterSpacing,
    ...hybridFontStyle('sansRegular'),
  },
});
