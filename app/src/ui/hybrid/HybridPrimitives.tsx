import React from 'react';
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
import {HybridIcon, type HybridIconName} from '../../components/icons/HybridEditorialIcons';
import {GHDS_COLORS} from '../../design-system';
import {hybridColors, hybridRadii, hybridShadows, hybridTouch} from '../../theme/hybridTokens';
import {hybridFontStyle} from '../../theme/typography';
import {keepAllChildren, koreanTextProps} from '../koreanText';

const HYBRID_FONT_SCALE_MAX = 1.5;
const HYBRID_FONT_SCALE_MAX_BODY = 2.0;

const VARIANT_FONT_SCALE_MAX: Partial<Record<HybridTextVariant, number>> = {
  a3Clock: 1.15,
  a3Meridiem: 1.35,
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
  | 'b2Caption'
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

const TEXT_VARIANTS: Record<HybridTextVariant, TextStyle> = {
  b1BrandName: {fontSize: 17, lineHeight: 22, letterSpacing: -0.34, color: hybridColors.espresso, ...hybridFontStyle('serifBold')},
  b1BrandSub: {fontSize: 11.5, lineHeight: 16, color: hybridColors.espressoMeta, ...hybridFontStyle('sansMedium')},
  b1Volume: {fontSize: 12, lineHeight: 16, letterSpacing: 0.48, color: hybridColors.waxInk, ...hybridFontStyle('serifSemiBold')},
  b1Headline: {fontSize: 29, lineHeight: 37.7, letterSpacing: -0.87, color: hybridColors.espresso, ...hybridFontStyle('serifSemiBold')},
  b1Lead: {fontSize: 14.5, lineHeight: 21.8, color: hybridColors.espressoMeta, ...hybridFontStyle('sansMedium')},
  b1Trust: {fontSize: 12, lineHeight: 17, letterSpacing: -0.12, color: hybridColors.espressoMeta, textAlign: 'center', ...hybridFontStyle('sansMedium')},
  b2Folio: {fontSize: 19, lineHeight: 25, letterSpacing: -0.2, color: hybridColors.espresso, ...hybridFontStyle('serifBold')},
  b2Caption: {fontSize: 21.5, lineHeight: 28, letterSpacing: -0.64, color: hybridColors.espresso, textAlign: 'center', ...hybridFontStyle('serifSemiBold')},
  b2Body: {fontSize: 20, lineHeight: 29, letterSpacing: -0.3, color: hybridColors.espressoMetaSoft, ...hybridFontStyle('sansRegular')},
  b2Meta: {fontSize: 13.5, lineHeight: 19, color: hybridColors.espressoMeta, textAlign: 'center', fontVariant: ['tabular-nums'], ...hybridFontStyle('sansMedium')},
  a3BackLabel: {fontSize: 15.5, lineHeight: 21, letterSpacing: -0.31, color: hybridColors.oledAmber, ...hybridFontStyle('sansSemiBold')},
  a3ModeTag: {fontSize: 12.5, lineHeight: 17, color: hybridColors.oledAmberMeta, ...hybridFontStyle('sansMedium')},
  a3Meridiem: {fontSize: 22, lineHeight: 28, letterSpacing: -0.44, color: hybridColors.oledAmberMeta, ...hybridFontStyle('sansSemiBold')},
  a3Clock: {fontSize: 64, lineHeight: 68, letterSpacing: -2.24, color: hybridColors.oledAmber, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansSemiBold')},
  a3Date: {fontSize: 13.5, lineHeight: 19, color: hybridColors.oledAmberMeta, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansMedium')},
  a3Subtitle: {fontSize: 20, lineHeight: 29, letterSpacing: -0.5, color: GHDS_COLORS.nightOled.textWarm, textAlign: 'center', ...hybridFontStyle('serifBold')},
  a3Bedside: {fontSize: 12.5, lineHeight: 18, letterSpacing: -0.12, color: hybridColors.oledAmberMeta, textAlign: 'center', ...hybridFontStyle('sansMedium')},
  b3NavLabel: {fontSize: 14.5, lineHeight: 20, color: hybridColors.espressoMeta, ...hybridFontStyle('sansSemiBold')},
  b3Eyebrow: {fontSize: 13.5, lineHeight: 19, letterSpacing: 0.54, color: hybridColors.waxInk, ...hybridFontStyle('serifSemiBold')},
  b3Title: {fontSize: 28, lineHeight: 35, letterSpacing: -0.84, color: hybridColors.espresso, ...hybridFontStyle('serifSemiBold')},
  b3ProgressLabel: {fontSize: 14, lineHeight: 20, color: hybridColors.espresso, ...hybridFontStyle('sansSemiBold')},
  b3ProgressCount: {fontSize: 14, lineHeight: 20, color: hybridColors.waxInk, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansBold')},
  b3Note: {fontSize: 13, lineHeight: 18.5, color: hybridColors.espressoMeta, ...hybridFontStyle('sansMedium')},
  b3SpecKey: {fontSize: 11.5, lineHeight: 16, color: hybridColors.espressoMetaSoft, ...hybridFontStyle('sansMedium')},
  b3SpecVal: {fontSize: 14, lineHeight: 20, color: hybridColors.espresso, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansBold')},
  b3Notice: {fontSize: 12, lineHeight: 17.5, color: hybridColors.espressoMeta, textAlign: 'center', ...hybridFontStyle('sansMedium')},
  sectionHeading: {fontSize: 20, lineHeight: 28, letterSpacing: -0.4, color: hybridColors.espresso, ...hybridFontStyle('serifSemiBold')},
  cardTitle: {fontSize: 17, lineHeight: 24, letterSpacing: -0.34, color: hybridColors.espresso, ...hybridFontStyle('serifSemiBold')},
  cardBody: {fontSize: 14.5, lineHeight: 22, color: hybridColors.espressoMetaSoft, ...hybridFontStyle('sansRegular')},
  cardMeta: {fontSize: 13, lineHeight: 19, color: hybridColors.espressoMeta, ...hybridFontStyle('sansMedium')},
  eyebrow: {fontSize: 12.5, lineHeight: 18, letterSpacing: 0.4, color: hybridColors.waxInk, ...hybridFontStyle('serifSemiBold')},
  price: {fontSize: 18, lineHeight: 24, color: hybridColors.waxInk, fontVariant: ['tabular-nums'], ...hybridFontStyle('sansBold')},
  tabOn: {fontSize: 13, lineHeight: 18, color: hybridColors.waxInk, ...hybridFontStyle('sansBold')},
  tabOff: {fontSize: 13, lineHeight: 18, color: hybridColors.espressoMetaSoft, ...hybridFontStyle('sansMedium')},
};

export function HybridText({
  variant,
  colorOverride,
  align,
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
  return (
    <Text
      {...koreanTextProps}
      testID={testID}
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
  | 'elderHanji'
  | 'elderTopPill'
  | 'oledGhost'
  | 'waxMini'
  | 'pill'
  | 'pillActive'
  | 'hanjiPill';

const CAPSULE_SPECS: Record<
  HybridCapsuleVariant,
  {
    bg: string;
    fg: string;
    accent: string;
    minH: number;
    fontSize: number;
    shadow?: string;
    elevation?: number;
    padH: number;
    borderWidth?: number;
    borderColor?: string;
  }
> = {
  espresso: {
    bg: hybridColors.espresso,
    fg: hybridColors.cottonHanji,
    accent: GHDS_COLORS.nightOled.textOnAccent,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    shadow: hybridShadows.espressoCapsule,
    elevation: 1,
    padH: 20,
  },
  wax: {
    bg: hybridColors.waxCta,
    fg: hybridColors.warmCream,
    accent: hybridColors.cottonHanji,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    shadow: hybridShadows.waxCapsule,
    elevation: 2,
    padH: 20,
  },
  pressed: {
    bg: hybridColors.pressedPaper,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    padH: 20,
  },
  oled: {
    bg: hybridColors.oledAmberPill,
    fg: hybridColors.oledAmberPillText,
    accent: hybridColors.oledAmber,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    shadow: hybridShadows.oledCapsule,
    elevation: 1,
    padH: 20,
    borderWidth: 1.5,
    borderColor: '#735542',
  },
  oledMuted: {
    bg: hybridColors.oledSurface,
    fg: hybridColors.oledAmberMeta,
    accent: hybridColors.oledAmber,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    padH: 20,
    borderWidth: 1.5,
    borderColor: '#735542',
  },
  ghost: {
    bg: 'transparent',
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: hybridTouch.gestureMin,
    fontSize: 14.5,
    padH: 6,
  },
  ghostWax: {
    bg: 'transparent',
    fg: hybridColors.waxInk,
    accent: hybridColors.waxAccent,
    minH: hybridTouch.gestureMin,
    fontSize: 14.5,
    padH: 6,
  },
  elderGhost: {
    bg: 'transparent',
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 56,
    fontSize: 20,
    padH: 10,
  },
  elderGhostWax: {
    bg: 'transparent',
    fg: hybridColors.waxInk,
    accent: hybridColors.waxAccent,
    minH: 56,
    fontSize: 20,
    padH: 10,
  },
  elderHanji: {
    bg: hybridColors.cottonHanji,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: hybridTouch.primaryCapsule,
    fontSize: 20,
    padH: 20,
    borderWidth: 2,
    borderColor: GHDS_COLORS.hanji.inkTrack,
  },
  elderTopPill: {
    bg: hybridColors.pressedPaper,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 48,
    fontSize: 16.5,
    padH: 14,
  },
  oledGhost: {
    bg: 'transparent',
    fg: hybridColors.oledAmber,
    accent: hybridColors.oledAmberMeta,
    minH: hybridTouch.gestureMin,
    fontSize: 15,
    padH: 6,
  },
  waxMini: {
    bg: hybridColors.waxCta,
    fg: hybridColors.warmCream,
    accent: hybridColors.cottonHanji,
    minH: 48,
    fontSize: 14,
    padH: 16,
  },
  pill: {
    bg: hybridColors.pressedPaper,
    fg: hybridColors.waxInk,
    accent: hybridColors.waxAccent,
    minH: 48,
    fontSize: 13.5,
    padH: 14,
  },
  pillActive: {
    bg: hybridColors.espresso,
    fg: hybridColors.cottonHanji,
    accent: GHDS_COLORS.nightOled.textOnAccent,
    minH: 48,
    fontSize: 13.5,
    padH: 14,
  },
  hanjiPill: {
    bg: hybridColors.cottonHanji,
    fg: hybridColors.espresso,
    accent: hybridColors.waxAccent,
    minH: 48,
    fontSize: 14,
    padH: 16,
  },
};

export function HybridCapsule({
  label,
  variant = 'espresso',
  icon,
  trailingIcon,
  iconSize,
  labelFontSize,
  stacked = false,
  maxFontSizeMultiplier,
  onPress,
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
  readonly iconSize?: number;
  readonly labelFontSize?: number;
  readonly stacked?: boolean;
  readonly maxFontSizeMultiplier?: number;
  readonly onPress?: () => void;
  readonly selected?: boolean;
  readonly disabled?: boolean;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
  readonly style?: StyleProp<ViewStyle>;
}) {
  const spec = CAPSULE_SPECS[variant];
  const resolvedFontSize = labelFontSize ?? spec.fontSize;
  const resolvedIconSize = iconSize ?? (spec.minH >= 56 ? 24 : 21);
  const resolvedFontScaleMax =
    maxFontSizeMultiplier ?? (resolvedFontSize >= 20 ? HYBRID_FONT_SCALE_MAX_BODY : HYBRID_FONT_SCALE_MAX);
  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{selected, disabled}}
      hitSlop={spec.minH <= 48 ? {top: 4, bottom: 4, left: 4, right: 4} : undefined}
      onPress={onPress}
      style={({pressed}) => [
        styles.capsuleBase,
        stacked ? styles.capsuleStacked : null,
        {
          backgroundColor: spec.bg,
          minHeight: spec.minH,
          minWidth: 48,
          paddingHorizontal: stacked ? 2 : spec.padH,
          borderRadius: hybridRadii.capsule,
          borderWidth: spec.borderWidth ?? 0,
          ...(spec.borderColor ? {borderColor: spec.borderColor} : {}),
          ...(Platform.OS === 'web' && spec.shadow
            ? ({boxShadow: spec.shadow} as ViewStyle)
            : spec.elevation
              ? {elevation: spec.elevation}
              : {}),
        },
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style,
      ]}>
      {icon ? <HybridIcon name={icon} size={resolvedIconSize} color={spec.fg} accentColor={spec.accent} /> : null}
      {label ? (
        <Text
          {...koreanTextProps}
          maxFontSizeMultiplier={resolvedFontScaleMax}
          style={[
            styles.capsuleText,
            {
              color: spec.fg,
              fontSize: resolvedFontSize,
              lineHeight: Math.round(resolvedFontSize * 1.35),
            },
          ]}>
          {keepAllChildren(label)}
        </Text>
      ) : null}
      {trailingIcon ? (
        <HybridIcon name={trailingIcon} size={resolvedIconSize - 1} color={spec.fg} accentColor={spec.accent} />
      ) : null}
    </Pressable>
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
          backgroundColor: nightDim ? hybridColors.oledBlack : hybridColors.pressedPaper,
        },
        style,
      ]}>
      <Image source={source} resizeMode="cover" style={[styles.photoImg, photoExtraStyle as never]} />
    </View>
  );
}

export function HybridTextInput({
  value,
  onChangeText,
  accessibilityLabel,
  hintText,
  testID,
  style,
}: {
  readonly value: string;
  readonly onChangeText: (next: string) => void;
  readonly accessibilityLabel: string;
  readonly hintText?: string;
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
      maxFontSizeMultiplier={HYBRID_FONT_SCALE_MAX_BODY}
      accessibilityLabel={accessibilityLabel}
      style={[styles.seniorInput, style]}
    />
  );
}

export function HybridHairline({style}: {readonly style?: StyleProp<ViewStyle>}) {
  return <View style={[styles.hairlineRule, style]} />;
}

export function HybridToneSurface({
  tone = 'pressed',
  padding = 18,
  gap = 12,
  radius = hybridRadii.surface,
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
      ? hybridColors.cottonHanji
      : tone === 'oled'
        ? hybridColors.oledSurface
        : tone === 'recordSoft'
          ? hybridColors.recordSoft
          : hybridColors.pressedPaper;
  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={[styles.toneSurface, {backgroundColor: bg, borderRadius: radius, padding, gap}, style]}>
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
  const iconColor = focused ? hybridColors.waxInk : hybridColors.espressoMetaSoft;
  const accentColor = focused ? hybridColors.waxAccent : hybridColors.oliveSage;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{selected: focused}}
      onPress={onPress}
      style={({pressed}) => [
        styles.tabItem,
        focused ? styles.tabItemFocused : null,
        pressed ? styles.pressed : null,
      ]}>
      <View
        accessible={false}
        style={[styles.tabIndicator, focused ? styles.tabIndicatorActive : null]}
      />
      <HybridIcon name={icon} size={22} color={iconColor} accentColor={accentColor} />
      <HybridText variant={focused ? 'tabOn' : 'tabOff'}>{label}</HybridText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  capsuleBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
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
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansSemiBold'),
  },
  pressed: {opacity: 0.9, transform: [{scale: 0.985}]},
  disabled: {opacity: 0.45},
  seniorInput: {
    minHeight: 56,
    fontSize: 20,
    lineHeight: 28,
    color: hybridColors.espresso,
    backgroundColor: hybridColors.warmCream,
    borderRadius: hybridRadii.tile,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  hairlineRule: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
    backgroundColor: hybridColors.inkTrack,
  },
  photoFrame: {
    width: '100%',
    overflow: 'hidden',
    borderWidth: 0,
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  emblemBox: {
    width: 46,
    height: 46,
    borderRadius: 11,
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? ({boxShadow: hybridShadows.emblemSquircle} as ViewStyle)
      : {elevation: 3}),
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
  },
  tabItem: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderWidth: 0,
    borderRadius: 12,
    paddingBottom: 4,
  },
  tabItemFocused: {
    backgroundColor: hybridColors.cottonHanji,
  },
  tabIndicator: {
    width: 24,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'transparent',
    marginBottom: 2,
  },
  tabIndicatorActive: {
    backgroundColor: hybridColors.waxCta,
  },
});
