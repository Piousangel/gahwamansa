import React, {useEffect} from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {
  HybridIcon,
  type HybridIconName,
  type HybridIconWeight,
} from '../../components/icons/HybridEditorialIcons';
import {GHDS_COLORS} from '../../design-system';
import {hybridColors, hybridRadii, hybridTouch} from '../../theme/hybridTokens';
import {hybridFontStyle} from '../../theme/typography';
import {triggerTactileHaptic, type TactileHapticKind} from '../tactile/tactileHaptics';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useReduceMotion} from '../motion';

const HYBRID_FONT_SCALE_MAX = 1.5;
const HYBRID_FONT_SCALE_MAX_BODY = 2.0;

const VARIANT_FONT_SCALE_MAX: Partial<Record<HybridTextVariant, number>> = {
  a3Clock: 1.15,
  a3Meridiem: 1.35,
  b2FolioCompact: 1.2,
  b2CaptionCompact: 1.3,
};

const VARIANT_MAX_LINES: Partial<Record<HybridTextVariant, number>> = {
  b2FolioCompact: 1,
  b2CaptionCompact: 2,
};

const BODY_SCALING_VARIANTS = new Set<HybridTextVariant>([
  'b2Caption',
  'b2Body',
  'a3Subtitle',
  'sectionHeading',
]);

export type HybridTextVariant =
  | 'b1BrandName'
  | 'b1BrandSub'
  | 'b1Volume'
  | 'b1Headline'
  | 'b1Lead'
  | 'b1Trust'
  | 'b2Folio'
  | 'b2FolioCompact'
  | 'b2Caption'
  | 'b2CaptionCompact'
  | 'b2Body'
  | 'b2Meta'
  | 'a3BackLabel'
  | 'a3ModeTag'
  | 'a3Meridiem'
  | 'a3Clock'
  | 'a3Date'
  | 'a3Subtitle'
  | 'a3Bedside'
  | 'b3NavLabel'
  | 'b3Eyebrow'
  | 'b3Title'
  | 'b3ProgressLabel'
  | 'b3ProgressCount'
  | 'b3Note'
  | 'b3SpecKey'
  | 'b3SpecVal'
  | 'b3Notice'
  | 'sectionHeading'
  | 'cardTitle'
  | 'cardBody'
  | 'cardMeta'
  | 'eyebrow'
  | 'price'
  | 'tabOn'
  | 'tabOff';

// v4.1 에디토리얼 타이포 위계: Display -0.03em · lineHeight 1.22~1.28 · 숫자/시간/쪽수/가격 tabular-nums 강제
const TEXT_VARIANTS: Record<HybridTextVariant, TextStyle> = {
  b1BrandName: {fontSize: 18, lineHeight: 23, letterSpacing: -0.54, color: hybridColors.espresso, ...hybridFontStyle('serifBold')},
  b1BrandSub: {fontSize: 12, lineHeight: 16, letterSpacing: -0.18, color: hybridColors.espressoMeta, ...hybridFontStyle('sansMedium')},
  b1Volume: {fontSize: 12, lineHeight: 16, letterSpacing: 0.36, color: hybridColors.waxInk, fontVariant: ['tabular-nums'], ...hybridFontStyle('serifSemiBold')},
  b1Headline: {fontSize: 32, lineHeight: 40, letterSpacing: -0.96, color: hybridColors.espresso, ...hybridFontStyle('serifSemiBold')},
  b1Lead: {fontSize: 15, lineHeight: 22.5, letterSpacing: -0.22, color: hybridColors.espressoMeta, ...hybridFontStyle('sansMedium')},
  b1Trust: {fontSize: 12.5, lineHeight: 18, letterSpacing: -0.15, color: hybridColors.espressoMeta, textAlign: 'center', ...hybridFontStyle('sansMedium')},
  b2Folio: {fontSize: 21, lineHeight: 27, letterSpacing: -0.63, color: hybridColors.espresso, ...hybridFontStyle('serifBold')},
  b2FolioCompact: {fontSize: 19, lineHeight: 24, letterSpacing: -0.5, color: hybridColors.espresso, flexShrink: 1, ...hybridFontStyle('serifBold')},
  b2Caption: {fontSize: 22, lineHeight: 28, letterSpacing: -0.66, color: hybridColors.espresso, textAlign: 'center', ...hybridFontStyle('serifSemiBold')},
  b2CaptionCompact: {fontSize: 20, lineHeight: 24, letterSpacing: -0.45, color: hybridColors.espresso, textAlign: 'center', ...hybridFontStyle('serifSemiBold')},
  b2Body: {fontSize: 20, lineHeight: 29, letterSpacing: -0.3, color: hybridColors.espressoMetaSoft, ...hybridFontStyle('sansRegular')},
  b2Meta: {fontSize: 14, lineHeight: 19, letterSpacing: -0.18, color: hybridColors.espressoMeta, textAlign: 'center', fontVariant: ['tabular-nums'], ...hybridFontStyle('sansMedium')},
  a3BackLabel: {fontSize: 15.5, lineHeight: 21, letterSpacing: -0.31, color: hybridColors.oledAmber, ...hybridFontStyle('sansSemiBold')},
  a3ModeTag: {fontSize: 12.5, lineHeight: 17, color: hybridColors.oledAmberMeta, ...hybridFontStyle('sansMedium')},
  a3Meridiem: {fontSize: 22, lineHeight: 28, letterSpacing: -0.44, color: hybridColors.oledAmberMeta, ...hybridFontStyle('sansSemiBold')},
  a3Clock: {fontSize: 64, lineHeight: 68, letterSpacing: -1.92, color: hybridColors.oledAmber, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansSemiBold')},
  a3Date: {fontSize: 13.5, lineHeight: 19, color: hybridColors.oledAmberMeta, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansMedium')},
  a3Subtitle: {fontSize: 20, lineHeight: 29, letterSpacing: -0.5, color: GHDS_COLORS.nightOled.textWarm, textAlign: 'center', ...hybridFontStyle('serifBold')},
  a3Bedside: {fontSize: 12.5, lineHeight: 18, letterSpacing: -0.12, color: hybridColors.oledAmberMeta, textAlign: 'center', ...hybridFontStyle('sansMedium')},
  b3NavLabel: {fontSize: 14.5, lineHeight: 20, color: hybridColors.espressoMeta, ...hybridFontStyle('sansSemiBold')},
  b3Eyebrow: {fontSize: 13.5, lineHeight: 19, letterSpacing: 0.24, color: hybridColors.waxInk, fontVariant: ['tabular-nums'], ...hybridFontStyle('serifSemiBold')},
  b3Title: {fontSize: 28, lineHeight: 35, letterSpacing: -0.84, color: hybridColors.espresso, ...hybridFontStyle('serifSemiBold')},
  b3ProgressLabel: {fontSize: 14.5, lineHeight: 20, letterSpacing: -0.22, color: hybridColors.espresso, ...hybridFontStyle('sansSemiBold')},
  b3ProgressCount: {fontSize: 14.5, lineHeight: 20, letterSpacing: -0.22, color: hybridColors.waxInk, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansBold')},
  b3Note: {fontSize: 13.5, lineHeight: 19, letterSpacing: -0.15, color: hybridColors.espressoMeta, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansMedium')},
  b3SpecKey: {fontSize: 11.5, lineHeight: 16, color: hybridColors.espressoMetaSoft, ...hybridFontStyle('sansMedium')},
  b3SpecVal: {fontSize: 14, lineHeight: 20, color: hybridColors.espresso, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansBold')},
  b3Notice: {fontSize: 12.5, lineHeight: 18, color: hybridColors.espressoMeta, textAlign: 'center', ...hybridFontStyle('sansMedium')},
  sectionHeading: {fontSize: 21, lineHeight: 27, letterSpacing: -0.63, color: hybridColors.espresso, ...hybridFontStyle('serifSemiBold')},
  cardTitle: {fontSize: 17, lineHeight: 23, letterSpacing: -0.42, color: hybridColors.espresso, ...hybridFontStyle('serifSemiBold')},
  cardBody: {fontSize: 14.5, lineHeight: 22, letterSpacing: -0.18, color: hybridColors.espressoMetaSoft, ...hybridFontStyle('sansRegular')},
  cardMeta: {fontSize: 13, lineHeight: 19, letterSpacing: -0.14, color: hybridColors.espressoMeta, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansMedium')},
  eyebrow: {fontSize: 12.5, lineHeight: 18, letterSpacing: 0.2, color: hybridColors.waxInk, fontVariant: ['tabular-nums'], ...hybridFontStyle('serifSemiBold')},
  price: {fontSize: 18, lineHeight: 24, letterSpacing: -0.36, color: hybridColors.waxInk, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansBold')},
  tabOn: {fontSize: 12.5, lineHeight: 17, letterSpacing: -0.18, color: hybridColors.waxInk, ...hybridFontStyle('sansSemiBold')},
  tabOff: {fontSize: 12.5, lineHeight: 17, letterSpacing: -0.18, color: hybridColors.espressoMetaSoft, ...hybridFontStyle('sansMedium')},
};

export function HybridText({
  variant,
  colorOverride,
  align,
  numberOfLines,
  style,
  testID,
  accessibilityRole,
  accessibilityLabel,
  accessibilityLiveRegion,
  children,
}: {
  readonly variant: HybridTextVariant;
  readonly colorOverride?: string;
  readonly align?: 'left' | 'center' | 'right';
  readonly numberOfLines?: number;
  readonly style?: StyleProp<TextStyle>;
  readonly testID?: string;
  readonly accessibilityRole?: 'header' | 'text';
  readonly accessibilityLabel?: string;
  readonly accessibilityLiveRegion?: 'none' | 'polite' | 'assertive';
  readonly children: React.ReactNode;
}) {
  const resolvedA11yLabel =
    accessibilityLabel ??
    (Platform.OS === 'android' && typeof children === 'string' ? children : undefined);
  const resolvedMaxScale =
    VARIANT_FONT_SCALE_MAX[variant] ??
    (BODY_SCALING_VARIANTS.has(variant) ? HYBRID_FONT_SCALE_MAX_BODY : HYBRID_FONT_SCALE_MAX);
  const resolvedMaxLines = numberOfLines ?? VARIANT_MAX_LINES[variant];
  return (
    <Text
      {...koreanTextProps}
      testID={testID}
      numberOfLines={resolvedMaxLines}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={resolvedA11yLabel}
      accessibilityLiveRegion={accessibilityLiveRegion}
      maxFontSizeMultiplier={resolvedMaxScale}
      style={[
        TEXT_VARIANTS[variant],
        colorOverride ? {color: colorOverride} : null,
        align ? {textAlign: align} : null,
        style,
      ]}>
      {keepAllChildren(children)}
    </Text>
  );
}

export type HybridCapsuleVariant =
  | 'espresso'
  | 'wax'
  | 'pressed'
  | 'oled'
  | 'oledMuted'
  | 'ghost'
  | 'ghostWax'
  | 'elderGhost'
  | 'elderGhostWax'
  | 'elderLinen'
  | 'elderLinenWarm'
  | 'elderLinenCompact'
  | 'elderLinenWarmCompact'
  | 'elderHanji'
  | 'elderTopPill'
  | 'elderTopPillCompact'
  | 'childTopPill'
  | 'oledGhost'
  | 'waxMini'
  | 'pill'
  | 'pillActive'
  | 'pillTerracotta'
  | 'hanjiPill';

const DARK_RIM = 'rgba(255, 250, 244, 0.16)';
const LIGHT_RIM = 'rgba(29, 24, 20, 0.08)';
const WARM_RIM = 'rgba(118, 42, 24, 0.22)';
const SOFT_TINT_BG = '#EFE7DC';

interface CapsuleSpec {
  readonly bg: string;
  readonly fg: string;
  readonly accent: string;
  readonly minH: number;
  readonly fontSize: number;
  readonly radius: number;
  readonly padH: number;
  readonly padV?: number;
  readonly maxFontScale?: number;
  readonly borderWidth?: number;
  readonly borderColor?: string;
  readonly defaultWeight?: HybridIconWeight;
}

// v4.1 P0-6: 전 버튼·칩 Android elevation: 0 (탁한 회색 Material-2 그림자 완전 폐기 → 플랫 + 미세 1px 림 + scale(0.98) 스프링)
const CAPSULE_SPECS: Record<HybridCapsuleVariant, CapsuleSpec> = {
  espresso: {
    bg: hybridColors.espresso,
    fg: hybridColors.cottonHanji,
    accent: GHDS_COLORS.nightOled.textOnAccent,
    minH: 56,
    fontSize: 20,
    radius: 14,
    padH: 20,
    borderWidth: 1,
    borderColor: DARK_RIM,
    defaultWeight: 'duotone',
  },
  wax: {
    bg: hybridColors.waxCta,
    fg: hybridColors.warmCream,
    accent: hybridColors.cottonHanji,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    radius: 14,
    padH: 20,
    borderWidth: 1,
    borderColor: DARK_RIM,
    defaultWeight: 'duotone',
  },
  pressed: {
    bg: hybridColors.pressedPaper,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 56,
    fontSize: 20,
    radius: 14,
    padH: 20,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    defaultWeight: 'duotone',
  },
  oled: {
    bg: hybridColors.oledAmberPill,
    fg: hybridColors.oledAmberPillText,
    accent: hybridColors.oledAmber,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    radius: 16,
    padH: 20,
    borderWidth: 1,
    borderColor: 'rgba(232, 152, 114, 0.24)',
    defaultWeight: 'duotone',
  },
  oledMuted: {
    bg: hybridColors.oledSurface,
    fg: hybridColors.oledAmberMeta,
    accent: hybridColors.oledAmber,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    radius: 16,
    padH: 20,
    borderWidth: 1,
    borderColor: 'rgba(232, 152, 114, 0.16)',
    defaultWeight: 'regular',
  },
  ghost: {
    bg: 'transparent',
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: hybridTouch.gestureMin,
    fontSize: 14.5,
    radius: 12,
    padH: 8,
    defaultWeight: 'regular',
  },
  ghostWax: {
    bg: 'transparent',
    fg: hybridColors.waxInk,
    accent: hybridColors.waxAccent,
    minH: hybridTouch.gestureMin,
    fontSize: 14.5,
    radius: 12,
    padH: 8,
    defaultWeight: 'duotone',
  },
  elderGhost: {
    bg: 'transparent',
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 56,
    fontSize: 20,
    radius: 14,
    padH: 10,
    defaultWeight: 'duotone',
  },
  elderGhostWax: {
    bg: 'transparent',
    fg: hybridColors.waxInk,
    accent: hybridColors.waxAccent,
    minH: 56,
    fontSize: 20,
    radius: 14,
    padH: 10,
    defaultWeight: 'fill',
  },
  elderLinen: {
    bg: hybridColors.pressedPaper,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 56,
    fontSize: 20,
    radius: 14,
    padH: 16,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    defaultWeight: 'duotone',
  },
  elderLinenWarm: {
    bg: hybridColors.recordSoft,
    fg: hybridColors.waxInk,
    accent: hybridColors.waxCta,
    minH: 56,
    fontSize: 20,
    radius: 14,
    padH: 16,
    borderWidth: 1,
    borderColor: WARM_RIM,
    defaultWeight: 'fill',
  },
  elderLinenCompact: {
    bg: hybridColors.pressedPaper,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 56,
    fontSize: 20,
    radius: 14,
    padH: 14,
    padV: 6,
    maxFontScale: 1.4,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    defaultWeight: 'duotone',
  },
  elderLinenWarmCompact: {
    bg: hybridColors.recordSoft,
    fg: hybridColors.waxInk,
    accent: hybridColors.waxCta,
    minH: 56,
    fontSize: 20,
    radius: 14,
    padH: 14,
    padV: 6,
    maxFontScale: 1.4,
    borderWidth: 1,
    borderColor: WARM_RIM,
    defaultWeight: 'fill',
  },
  elderHanji: {
    bg: hybridColors.cottonHanji,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    radius: 14,
    padH: 20,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    defaultWeight: 'duotone',
  },
  // P1 축 3: 상단 탁상 액자/더보기 무테 경량 소프트 틴트 버튼 (8중 박스 다이어트)
  elderTopPill: {
    bg: SOFT_TINT_BG,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 48,
    fontSize: 15.5,
    radius: 12,
    padH: 13,
    borderWidth: 0,
    defaultWeight: 'regular',
  },
  elderTopPillCompact: {
    bg: SOFT_TINT_BG,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 44,
    fontSize: 14,
    radius: 12,
    padH: 10,
    borderWidth: 0,
    defaultWeight: 'regular',
  },
  // v4.1c: 자녀 3탭 상단 공용 무테두리 소프트 린넨 틴트 필 (초대 4/8 · 설정 100% 통일)
  childTopPill: {
    bg: SOFT_TINT_BG,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 40,
    fontSize: 13.5,
    radius: 12,
    padH: 12,
    borderWidth: 0,
    defaultWeight: 'regular',
  },
  oledGhost: {
    bg: 'transparent',
    fg: hybridColors.oledAmber,
    accent: hybridColors.oledAmberMeta,
    minH: hybridTouch.gestureMin,
    fontSize: 15,
    radius: 12,
    padH: 6,
    defaultWeight: 'regular',
  },
  waxMini: {
    bg: hybridColors.waxCta,
    fg: hybridColors.warmCream,
    accent: hybridColors.cottonHanji,
    minH: 48,
    fontSize: 14,
    radius: 12,
    padH: 14,
    borderWidth: 0,
    defaultWeight: 'fill',
  },
  pill: {
    bg: SOFT_TINT_BG,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 48,
    fontSize: 13.5,
    radius: 12,
    padH: 13,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    defaultWeight: 'regular',
  },
  pillActive: {
    bg: hybridColors.espresso,
    fg: hybridColors.cottonHanji,
    accent: GHDS_COLORS.nightOled.textOnAccent,
    minH: 48,
    fontSize: 13.5,
    radius: 12,
    padH: 13,
    borderWidth: 0,
    defaultWeight: 'fill',
  },
  // P0-5: 계절/월 단일 선택 문법 (플랫 테라코타 · 그림자 0)
  pillTerracotta: {
    bg: hybridColors.waxCta,
    fg: '#FCF9F3',
    accent: hybridColors.cottonHanji,
    minH: 48,
    fontSize: 13.5,
    radius: 12,
    padH: 13,
    borderWidth: 0,
    defaultWeight: 'fill',
  },
  hanjiPill: {
    bg: '#FCF9F3',
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 48,
    fontSize: 14,
    radius: 12,
    padH: 16,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    defaultWeight: 'regular',
  },
};

const SPRING_PRESS = {damping: 20, stiffness: 340} as const;

export function HybridCapsule({
  label,
  variant = 'espresso',
  icon,
  trailingIcon,
  iconWeight,
  iconSize,
  labelFontSize,
  stacked = false,
  singleLine = false,
  maxFontSizeMultiplier,
  hapticKind = 'tap',
  onPress,
  onLongPress,
  delayLongPress = 1200,
  selected,
  disabled,
  testID,
  accessibilityLabel,
  style,
}: {
  readonly label?: string;
  readonly variant?: HybridCapsuleVariant;
  readonly icon?: HybridIconName;
  readonly trailingIcon?: HybridIconName;
  readonly iconWeight?: HybridIconWeight;
  readonly iconSize?: number;
  readonly labelFontSize?: number;
  readonly stacked?: boolean;
  readonly singleLine?: boolean;
  readonly maxFontSizeMultiplier?: number;
  readonly hapticKind?: TactileHapticKind | 'none';
  readonly onPress?: () => void;
  readonly onLongPress?: () => void;
  readonly delayLongPress?: number;
  readonly selected?: boolean;
  readonly disabled?: boolean;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
  readonly style?: StyleProp<ViewStyle>;
}) {
  const spec = CAPSULE_SPECS[variant];
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (disabled || reduceMotion) {
      scale.value = 1;
    }
  }, [disabled, reduceMotion, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{scale: scale.value}],
  }));

  const resolvedFontSize = labelFontSize ?? spec.fontSize;
  const resolvedIconSize = iconSize ?? (spec.minH >= 56 ? 22 : 18);
  const resolvedWeight = iconWeight ?? (selected ? 'fill' : spec.defaultWeight);
  const resolvedFontScaleMax =
    maxFontSizeMultiplier ??
    spec.maxFontScale ??
    (variant === 'elderTopPillCompact'
      ? 1.15
      : resolvedFontSize >= 20
        ? HYBRID_FONT_SCALE_MAX_BODY
        : HYBRID_FONT_SCALE_MAX);

  const flatExternal = StyleSheet.flatten(style) as ViewStyle | undefined;
  const wrapperLayoutStyle: ViewStyle = flatExternal
    ? {
        ...(flatExternal.flex !== undefined ? {flex: flatExternal.flex} : {}),
        ...(flatExternal.flexGrow !== undefined ? {flexGrow: flatExternal.flexGrow} : {}),
        ...(flatExternal.flexShrink !== undefined ? {flexShrink: flatExternal.flexShrink} : {}),
        ...(flatExternal.width !== undefined ? {width: flatExternal.width} : {}),
        ...(flatExternal.minWidth !== undefined ? {minWidth: flatExternal.minWidth} : {}),
        ...(flatExternal.alignSelf !== undefined ? {alignSelf: flatExternal.alignSelf} : {}),
      }
    : {};

  const handlePressIn = () => {
    if (disabled) {
      return;
    }
    if (hapticKind !== 'none') {
      triggerTactileHaptic(hapticKind, {reduceMotion});
    }
    if (!reduceMotion) {
      scale.value = withSpring(0.98, SPRING_PRESS);
    }
  };

  const handlePressOut = () => {
    if (!reduceMotion) {
      scale.value = withSpring(1, SPRING_PRESS);
    } else {
      scale.value = 1;
    }
  };

  return (
    <Animated.View style={[wrapperLayoutStyle, animStyle]}>
      <Pressable
        testID={testID}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{selected, disabled}}
        hitSlop={spec.minH <= 48 ? {top: 4, bottom: 4, left: 4, right: 4} : undefined}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={delayLongPress}
        style={({pressed}) => [
          styles.capsuleBase,
          stacked ? styles.capsuleStacked : null,
          {
            backgroundColor: spec.bg,
            minHeight: spec.minH,
            minWidth: 48,
            paddingHorizontal: stacked ? 2 : spec.padH,
            ...(spec.padV !== undefined ? {paddingVertical: spec.padV} : {}),
            borderRadius: spec.radius,
            borderCurve: 'continuous' as const,
            borderWidth: spec.borderWidth ?? 0,
            ...(spec.borderColor ? {borderColor: spec.borderColor} : {}),
            elevation: 0,
          },
          pressed ? styles.pressed : null,
          disabled ? styles.disabled : null,
          style,
        ]}>
        {icon ? (
          <HybridIcon
            name={icon}
            size={resolvedIconSize}
            color={spec.fg}
            accentColor={spec.accent}
            weight={resolvedWeight}
          />
        ) : null}
        {label ? (
          <Text
            {...koreanTextProps}
            maxFontSizeMultiplier={resolvedFontScaleMax}
            numberOfLines={singleLine ? 1 : undefined}
            adjustsFontSizeToFit={singleLine || undefined}
            minimumFontScale={singleLine ? 0.85 : undefined}
            style={[
              styles.capsuleText,
              {
                color: spec.fg,
                fontSize: resolvedFontSize,
                lineHeight: Math.round(resolvedFontSize * 1.32),
              },
            ]}>
            {keepAllChildren(label)}
          </Text>
        ) : null}
        {trailingIcon ? (
          <HybridIcon
            name={trailingIcon}
            size={resolvedIconSize - 1}
            color={spec.fg}
            accentColor={spec.accent}
            weight={resolvedWeight}
          />
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

export function HybridPhotoMat({
  source,
  height,
  aspectRatio,
  radius = hybridRadii.photo,
  objectPosition,
  nightDim = false,
  accessibilityLabel,
  testID,
  style,
}: {
  readonly source: ImageSourcePropType;
  readonly height?: number;
  readonly aspectRatio?: number;
  readonly radius?: number;
  readonly objectPosition?: string;
  readonly nightDim?: boolean;
  readonly accessibilityLabel: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}) {
  const photoExtraStyle =
    Platform.OS === 'web'
      ? ({
          ...(objectPosition ? {objectPosition} : {}),
          ...(nightDim ? {filter: 'brightness(0.84) contrast(1.03) saturate(0.92)'} : {}),
        } as unknown as Record<string, string>)
      : nightDim
        ? {opacity: 0.84}
        : undefined;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.photoFrame,
        {
          ...(height !== undefined ? {height} : {aspectRatio: aspectRatio ?? 4 / 3}),
          borderRadius: radius,
          borderCurve: 'continuous' as const,
          backgroundColor: nightDim ? hybridColors.oledBlack : hybridColors.pressedPaper,
        },
        style,
      ]}>
      <Image source={source} resizeMode="cover" style={[styles.photoImg, photoExtraStyle as never]} />
      {!nightDim ? (
        <View
          pointerEvents="none"
          accessible={false}
          style={[styles.photoInnerRim, {borderRadius: radius}]}
        />
      ) : null}
    </View>
  );
}

export function HybridTextInput({
  value,
  onChangeText,
  accessibilityLabel,
  hintText,
  autoCorrect,
  spellCheck,
  testID,
  style,
}: {
  readonly value: string;
  readonly onChangeText: (next: string) => void;
  readonly accessibilityLabel: string;
  readonly hintText?: string;
  readonly autoCorrect?: boolean;
  readonly spellCheck?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<TextStyle>;
}) {
  return (
    <TextInput
      testID={testID}
      value={value}
      onChangeText={onChangeText}
      placeholder={hintText}
      placeholderTextColor={hybridColors.espressoMeta}
      autoCorrect={autoCorrect}
      spellCheck={spellCheck}
      maxFontSizeMultiplier={HYBRID_FONT_SCALE_MAX_BODY}
      accessibilityLabel={accessibilityLabel}
      style={[styles.seniorInput, style]}
    />
  );
}

export function HybridHairline({
  tone = 'default',
  testID,
  style,
}: {
  readonly tone?: 'default' | 'chrome';
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      testID={testID}
      accessible={false}
      style={[
        styles.hairlineRule,
        tone === 'chrome' ? styles.hairlineRuleChrome : null,
        style,
      ]}
    />
  );
}

export function HybridToneSurface({
  tone = 'pressed',
  padding = 18,
  gap = 12,
  radius = 16,
  testID,
  accessibilityLabel,
  style,
  children,
}: {
  readonly tone?: 'pressed' | 'hanji' | 'oled' | 'recordSoft';
  readonly padding?: number;
  readonly gap?: number;
  readonly radius?: number;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}) {
  const bg =
    tone === 'hanji'
      ? '#FCF9F3'
      : tone === 'oled'
        ? hybridColors.oledSurface
        : tone === 'recordSoft'
          ? hybridColors.recordSoft
          : hybridColors.pressedPaper;
  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.toneSurface,
        {
          backgroundColor: bg,
          borderRadius: radius,
          borderCurve: 'continuous' as const,
          padding,
          gap,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function HybridEmblemBox({
  style,
  children,
}: {
  readonly style?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}) {
  return <View style={[styles.emblemBox, style]}>{children}</View>;
}

export function HybridSpotFrame({
  source,
  accessibilityLabel,
  height,
  testID,
  photoTestID,
}: {
  readonly source: ImageSourcePropType;
  readonly accessibilityLabel: string;
  readonly height?: number;
  readonly testID?: string;
  readonly photoTestID?: string;
}) {
  return (
    <View testID={testID} style={[styles.spotFrame, height ? {height, maxHeight: height} : null]}>
      <Image
        testID={photoTestID}
        source={source}
        resizeMode="contain"
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={styles.spotImg}
      />
    </View>
  );
}

export function HybridTabPressable({
  label,
  icon,
  focused,
  onPress,
}: {
  readonly label: string;
  readonly icon: HybridIconName;
  readonly focused: boolean;
  readonly onPress: () => void;
}) {
  const iconColor = focused ? hybridColors.waxCta : '#695D53';
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{selected: focused}}
      onPress={onPress}
      style={({pressed}) => [styles.tabItem, pressed ? styles.pressed : null]}>
      <HybridIcon name={icon} size={22} color={iconColor} weight={focused ? 'fill' : 'regular'} />
      <HybridText variant={focused ? 'tabOn' : 'tabOff'}>{label}</HybridText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  capsuleBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    maxWidth: '100%',
  },
  capsuleStacked: {
    flexDirection: 'column',
    gap: 4,
    paddingVertical: 6,
  },
  capsuleText: {
    flexShrink: 1,
    textAlign: 'center',
    letterSpacing: -0.32,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansSemiBold'),
  },
  pressed: {opacity: 0.9},
  disabled: {opacity: 0.45},
  seniorInput: {
    minHeight: 56,
    fontSize: 20,
    lineHeight: 28,
    color: hybridColors.espresso,
    backgroundColor: '#FCF9F3',
    borderRadius: 14,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  hairlineRule: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
    backgroundColor: hybridColors.inkTrack,
  },
  hairlineRuleChrome: {
    backgroundColor: '#DED4C5',
  },
  photoFrame: {
    width: '100%',
    overflow: 'hidden',
    borderWidth: 0,
    position: 'relative',
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  photoInnerRim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(29, 24, 20, 0.08)',
  },
  emblemBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderCurve: 'continuous' as const,
    overflow: 'hidden',
    elevation: 0,
  },
  spotFrame: {
    width: '100%',
    height: 248,
    maxHeight: 260,
    borderWidth: 0,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotImg: {
    width: '100%',
    height: '100%',
  },
  toneSurface: {
    borderWidth: 0,
    elevation: 0,
  },
  tabItem: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderWidth: 0,
    paddingBottom: 2,
  },
});
