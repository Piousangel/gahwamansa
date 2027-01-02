/**
 * 가화만사성 v5.0 어르신 초대형 주 버튼 (SeniorPrimaryButton).
 * - ParentStack 전용 안전 컴포넌트(상업·자녀 모듈 의존성 0%).
 * - 56dp+ 초대형 터치 타깃(기본 64dp+), 눌림 촉각 피드백, OS Reduce Motion 100% 존중,
 *   font_scale 2.0 자동 줄바꿈(0px 클리핑), WCAG AAA(>= 7.0:1) 고대비를 보장한다.
 */
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {hybridTypography} from '../../theme/typography';
import {triggerTactileHaptic} from '../../ui/haptic';
import {KoText} from '../components/KoText';
import {
  computeSeniorScaledMetrics,
  MIN_SENIOR_BODY_SP,
  MIN_SENIOR_PRIMARY_CTA_DP,
  MIN_SENIOR_TOUCH_DP,
  SENIOR_PALETTE,
} from './seniorAccessibilityTokens';

export type SeniorPrimaryButtonTone = 'camellia' | 'pine' | 'ink' | 'hanji';

export interface SeniorPrimaryButtonProps {
  readonly label: string;
  readonly subtitle?: string;
  readonly onPress: () => void;
  readonly tone?: SeniorPrimaryButtonTone;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly leadingGlyph?: string;
  readonly minHeight?: number;
  readonly hapticEnabled?: boolean;
  readonly hapticStrength?: 'tap' | 'confirm';
  readonly onHaptic?: () => void;
  readonly fontScaleOverride?: number;
  readonly reduceMotionOverride?: boolean;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

interface ToneStyleSpec {
  readonly backgroundColor: string;
  readonly pressedBackgroundColor: string;
  readonly textColor: string;
  readonly subtitleColor: string;
  readonly accentBarColor: string;
  readonly borderColor: string;
  readonly borderWidth: number;
}

export const SENIOR_PRIMARY_BUTTON_TONES: Record<SeniorPrimaryButtonTone, ToneStyleSpec> = {
  camellia: {
    backgroundColor: SENIOR_PALETTE.camelliaDeepCta,
    pressedBackgroundColor: SENIOR_PALETTE.camelliaDeepInk,
    textColor: SENIOR_PALETTE.onDarkText,
    subtitleColor: SENIOR_PALETTE.onDarkText,
    accentBarColor: SENIOR_PALETTE.camelliaPoint,
    borderColor: SENIOR_PALETTE.camelliaPoint,
    borderWidth: 2,
  },
  pine: {
    backgroundColor: SENIOR_PALETTE.pineAccent,
    pressedBackgroundColor: SENIOR_PALETTE.inkPrimary,
    textColor: SENIOR_PALETTE.onDarkText,
    subtitleColor: SENIOR_PALETTE.onDarkText,
    accentBarColor: SENIOR_PALETTE.camelliaPoint,
    borderColor: SENIOR_PALETTE.pineAccent,
    borderWidth: 0,
  },
  ink: {
    backgroundColor: SENIOR_PALETTE.inkPrimary,
    pressedBackgroundColor: SENIOR_PALETTE.inkSecondary,
    textColor: SENIOR_PALETTE.onDarkText,
    subtitleColor: SENIOR_PALETTE.onDarkText,
    accentBarColor: SENIOR_PALETTE.camelliaPoint,
    borderColor: SENIOR_PALETTE.inkPrimary,
    borderWidth: 0,
  },
  hanji: {
    backgroundColor: SENIOR_PALETTE.hanjiSurface,
    pressedBackgroundColor: SENIOR_PALETTE.hanjiPressed,
    textColor: SENIOR_PALETTE.inkPrimary,
    subtitleColor: SENIOR_PALETTE.inkSecondary,
    accentBarColor: SENIOR_PALETTE.camelliaPoint,
    borderColor: SENIOR_PALETTE.camelliaPoint,
    borderWidth: 2,
  },
};

export function SeniorPrimaryButton({
  label,
  subtitle,
  onPress,
  tone = 'camellia',
  disabled = false,
  loading = false,
  leadingGlyph,
  minHeight = MIN_SENIOR_PRIMARY_CTA_DP,
  hapticEnabled = true,
  hapticStrength = 'tap',
  onHaptic,
  fontScaleOverride,
  reduceMotionOverride,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID = 'senior-primary-button',
}: SeniorPrimaryButtonProps) {
  const {fontScale: windowFontScale} = useWindowDimensions();
  const [systemReduceMotion, setSystemReduceMotion] = useState(false);

  useEffect(() => {
    if (typeof reduceMotionOverride === 'boolean') {
      return;
    }
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted) {
          setSystemReduceMotion(Boolean(enabled));
        }
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', enabled => {
      if (mounted) {
        setSystemReduceMotion(Boolean(enabled));
      }
    });
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, [reduceMotionOverride]);

  const reduceMotion = reduceMotionOverride ?? systemReduceMotion;
  const effectiveScale = fontScaleOverride ?? windowFontScale ?? 1.0;

  const metrics = useMemo(
    () =>
      computeSeniorScaledMetrics({
        baseFontSize: MIN_SENIOR_BODY_SP,
        fontScale: effectiveScale,
        minTouchHeight: Math.max(MIN_SENIOR_TOUCH_DP, minHeight),
        basePaddingVertical: 16,
        basePaddingHorizontal: 22,
      }),
    [effectiveScale, minHeight],
  );

  const palette = SENIOR_PRIMARY_BUTTON_TONES[tone];
  const isBlocked = disabled || loading;

  const fireHaptic = useCallback(() => {
    if (!hapticEnabled || isBlocked) {
      return;
    }
    if (onHaptic) {
      onHaptic();
      return;
    }
    triggerTactileHaptic(hapticStrength === 'confirm' ? 'recordSave' : 'tap');
  }, [hapticEnabled, hapticStrength, isBlocked, onHaptic]);

  const handlePress = useCallback(() => {
    if (isBlocked) {
      return;
    }
    fireHaptic();
    onPress();
  }, [fireHaptic, isBlocked, onPress]);

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${label}. ${subtitle}` : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{disabled: isBlocked, busy: loading}}
      disabled={isBlocked}
      hitSlop={metrics.hitSlop}
      onPress={handlePress}
      style={({pressed}) => [
        styles.buttonBase,
        {
          minHeight: metrics.minTouchHeight,
          paddingVertical: metrics.verticalPadding,
          paddingHorizontal: metrics.horizontalPadding,
          backgroundColor: isBlocked
            ? SENIOR_PALETTE.hanjiPressed
            : pressed
              ? palette.pressedBackgroundColor
              : palette.backgroundColor,
          borderColor: isBlocked ? SENIOR_PALETTE.hanjiDivider : palette.borderColor,
          borderWidth: palette.borderWidth,
          transform: pressed && !reduceMotion && !isBlocked ? [{scale: 0.985}] : undefined,
        },
        style,
      ]}>
      <View style={styles.contentColumn}>
        <View style={styles.titleRow}>
          {leadingGlyph ? (
            <KoText
              accessibilityElementsHidden
              importantForAccessibility="no"
              maxFontSizeMultiplier={metrics.maxFontSizeMultiplier}
              style={[
                styles.leadingGlyph,
                {
                  color: isBlocked ? SENIOR_PALETTE.inkSecondary : palette.textColor,
                  fontSize: metrics.baseFontSize + 2,
                  lineHeight: metrics.lineHeight,
                },
              ]}>
              {leadingGlyph}
            </KoText>
          ) : (
            <View
              style={[
                styles.camelliaDot,
                {
                  backgroundColor: isBlocked
                    ? SENIOR_PALETTE.inkSecondary
                    : palette.accentBarColor,
                },
              ]}
            />
          )}

          {loading ? (
            <ActivityIndicator
              testID={`${testID}-loading`}
              size="small"
              color={isBlocked ? SENIOR_PALETTE.inkPrimary : palette.textColor}
            />
          ) : null}

          <KoText
            testID={`${testID}-label`}
            maxFontSizeMultiplier={metrics.maxFontSizeMultiplier}
            style={[
              hybridTypography.sansBold(),
              styles.labelText,
              {
                color: isBlocked ? SENIOR_PALETTE.inkPrimary : palette.textColor,
                fontSize: metrics.baseFontSize,
                lineHeight: metrics.lineHeight,
              },
            ]}>
            {label}
          </KoText>
        </View>

        {subtitle ? (
          <KoText
            testID={`${testID}-subtitle`}
            maxFontSizeMultiplier={metrics.maxFontSizeMultiplier}
            style={[
              hybridTypography.sansRegular(),
              styles.subtitleText,
              {
                color: isBlocked ? SENIOR_PALETTE.inkSecondary : palette.subtitleColor,
                fontSize: MIN_SENIOR_BODY_SP,
                lineHeight: metrics.lineHeight,
              },
            ]}>
            {subtitle}
          </KoText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  buttonBase: {
    width: '100%',
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  contentColumn: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  titleRow: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  camelliaDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  leadingGlyph: {
    textAlign: 'center',
  },
  labelText: {
    flexShrink: 1,
    textAlign: 'center',
  },
  subtitleText: {
    width: '100%',
    textAlign: 'center',
  },
});
