import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, {Circle, Line, Path, Polyline, Rect} from 'react-native-svg';
import {stageAColors, stageAFonts, stageARadii, stageASpace} from './stageATokens';

export type StageATextRole =
  | 'elderBrand'
  | 'elderQuestion'
  | 'elderCaption'
  | 'elderSubtitle'
  | 'elderBody'
  | 'elderLabel'
  | 'elderButton'
  | 'elderCounter'
  | 'standbyClock'
  | 'childBrand'
  | 'childHeading'
  | 'childTitle'
  | 'childBody'
  | 'childMeta'
  | 'childButton'
  | 'childTab'
  | 'childPrice';

export type StageATextTone =
  | 'primary'
  | 'walnut'
  | 'muted'
  | 'pine'
  | 'heart'
  | 'onDark'
  | 'onDarkMuted'
  | 'nightAmber'
  | 'nightAmberMuted'
  | 'record';

// 노안·난시 친화 한글 자간 개방(+0.3~0.35px) · 넉넉한 행간(1.55~1.61x) 에디토리얼 타이포그래피
const ROLE_STYLES: Record<StageATextRole, TextStyle> = {
  elderBrand: {fontSize: 22, lineHeight: 33, fontWeight: '700', fontFamily: stageAFonts.serif, letterSpacing: 0.2},
  elderQuestion: {fontSize: 26, lineHeight: 41, fontWeight: '700', fontFamily: stageAFonts.serif, letterSpacing: 0.3},
  elderCaption: {fontSize: 22, lineHeight: 35, fontWeight: '600', fontFamily: stageAFonts.serif, letterSpacing: 0.35},
  elderSubtitle: {fontSize: 23, lineHeight: 37, fontWeight: '600', fontFamily: stageAFonts.serif, letterSpacing: 0.35},
  elderBody: {fontSize: 20, lineHeight: 32, fontWeight: '400', fontFamily: stageAFonts.sans, letterSpacing: 0.3},
  elderLabel: {fontSize: 20, lineHeight: 31, fontWeight: '600', fontFamily: stageAFonts.sans, letterSpacing: 0.3},
  elderButton: {fontSize: 21, lineHeight: 31, fontWeight: '700', fontFamily: stageAFonts.sans, letterSpacing: 0.25},
  elderCounter: {fontSize: 20, lineHeight: 28, fontWeight: '700', fontFamily: stageAFonts.sans, fontVariant: ['tabular-nums'], letterSpacing: 0.2},
  standbyClock: {fontSize: 58, lineHeight: 66, fontWeight: '700', fontFamily: stageAFonts.sans, fontVariant: ['tabular-nums'], letterSpacing: -0.4},
  childBrand: {fontSize: 22, lineHeight: 31, fontWeight: '700', fontFamily: stageAFonts.serif, letterSpacing: -0.2},
  childHeading: {fontSize: 20, lineHeight: 30, fontWeight: '700', fontFamily: stageAFonts.serif, letterSpacing: -0.2},
  childTitle: {fontSize: 17, lineHeight: 26, fontWeight: '700', fontFamily: stageAFonts.sans, letterSpacing: -0.1},
  childBody: {fontSize: 15, lineHeight: 24, fontWeight: '400', fontFamily: stageAFonts.sans, letterSpacing: 0.1},
  childMeta: {fontSize: 14, lineHeight: 21, fontWeight: '500', fontFamily: stageAFonts.sans, letterSpacing: 0.05},
  childButton: {fontSize: 16, lineHeight: 23, fontWeight: '700', fontFamily: stageAFonts.sans, letterSpacing: 0},
  childTab: {fontSize: 14, lineHeight: 20, fontWeight: '700', fontFamily: stageAFonts.sans, letterSpacing: 0},
  childPrice: {fontSize: 22, lineHeight: 29, fontWeight: '700', fontFamily: stageAFonts.sans, fontVariant: ['tabular-nums'], letterSpacing: -0.3},
};

const TONE_COLOR: Record<StageATextTone, string> = {
  primary: stageAColors.inkPrimary,
  walnut: stageAColors.inkWalnut,
  muted: stageAColors.inkMuted,
  pine: stageAColors.pineInkOnLight,
  heart: stageAColors.heart,
  onDark: stageAColors.onDark,
  onDarkMuted: stageAColors.onDarkMuted,
  nightAmber: stageAColors.standbyNightInk,
  nightAmberMuted: stageAColors.standbyNightMuted,
  record: stageAColors.record,
};

export function StageAText({
  role,
  tone = 'primary',
  serif,
  align,
  style,
  testID,
  accessibilityRole,
  children,
}: {
  role: StageATextRole;
  tone?: StageATextTone;
  serif?: boolean;
  align?: 'left' | 'center' | 'right';
  style?: StyleProp<TextStyle>;
  testID?: string;
  accessibilityRole?: 'header' | 'text';
  children: React.ReactNode;
}) {
  return (
    <RNText
      testID={testID}
      accessibilityRole={accessibilityRole}
      style={[
        ROLE_STYLES[role],
        {color: TONE_COLOR[tone]},
        serif ? {fontFamily: stageAFonts.serif} : null,
        align ? {textAlign: align} : null,
        style,
      ]}>
      {children}
    </RNText>
  );
}

export type StageAIconName =
  | 'volume'
  | 'pause'
  | 'mic'
  | 'check'
  | 'chevronLeft'
  | 'chevronRight'
  | 'book'
  | 'frame'
  | 'clock'
  | 'home'
  | 'camera'
  | 'plus'
  | 'newspaper'
  | 'shield'
  | 'rotateCcw'
  | 'edit'
  | 'send'
  | 'users'
  | 'heart'
  | 'heartFilled'
  | 'moon'
  | 'sun';

export function StageAIcon({
  name,
  size = 22,
  color = stageAColors.inkPrimary,
}: {
  name: StageAIconName;
  size?: number;
  color?: string;
}) {
  const sw = 2;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {name === 'volume' ? (
        <>
          <Path d="M11 5L6 9H2v6h4l5 4V5z" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M15.5 8.5a5 5 0 0 1 0 7" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Path d="M18.8 5.8a9 9 0 0 1 0 12.4" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </>
      ) : null}
      {name === 'pause' ? (
        <>
          <Rect x="6" y="4" width="4" height="16" rx="1" stroke={color} strokeWidth={sw} />
          <Rect x="14" y="4" width="4" height="16" rx="1" stroke={color} strokeWidth={sw} />
        </>
      ) : null}
      {name === 'mic' ? (
        <>
          <Rect x="9" y="2" width="6" height="11" rx="3" stroke={color} strokeWidth={sw} />
          <Path d="M5 10v1a7 7 0 0 0 14 0v-1" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="12" y1="18" x2="12" y2="22" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="8" y1="22" x2="16" y2="22" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </>
      ) : null}
      {name === 'check' ? (
        <Polyline points="20 6 9 17 4 12" stroke={color} strokeWidth={sw + 0.3} strokeLinecap="round" strokeLinejoin="round" />
      ) : null}
      {name === 'chevronLeft' ? (
        <Polyline points="15 18 9 12 15 6" stroke={color} strokeWidth={sw + 0.2} strokeLinecap="round" strokeLinejoin="round" />
      ) : null}
      {name === 'chevronRight' ? (
        <Polyline points="9 18 15 12 9 6" stroke={color} strokeWidth={sw + 0.2} strokeLinecap="round" strokeLinejoin="round" />
      ) : null}
      {name === 'book' ? (
        <>
          <Path d="M2 5h7a3 3 0 0 1 3 3v12a2.5 2.5 0 0 0-2.5-2.5H2V5z" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M22 5h-7a3 3 0 0 0-3 3v12a2.5 2.5 0 0 1 2.5-2.5H22V5z" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : null}
      {name === 'frame' ? (
        <>
          <Rect x="3" y="4" width="18" height="15" rx="2" stroke={color} strokeWidth={sw} />
          <Path d="M7 15l3-3 3 3 4-4 2 2" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : null}
      {name === 'clock' ? (
        <>
          <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={sw} />
          <Polyline points="12 7 12 12 15 14" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : null}
      {name === 'home' ? (
        <>
          <Path d="M3 10.5L12 3l9 7.5" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M5 9.5V20h14V9.5" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : null}
      {name === 'camera' ? (
        <>
          <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
          <Circle cx="12" cy="13" r="4" stroke={color} strokeWidth={sw} />
        </>
      ) : null}
      {name === 'plus' ? (
        <>
          <Line x1="12" y1="5" x2="12" y2="19" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </>
      ) : null}
      {name === 'newspaper' ? (
        <>
          <Rect x="3" y="4" width="18" height="16" rx="2" stroke={color} strokeWidth={sw} />
          <Line x1="7" y1="9" x2="17" y2="9" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="7" y1="13" x2="13" y2="13" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="7" y1="17" x2="11" y2="17" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </>
      ) : null}
      {name === 'shield' ? (
        <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
      ) : null}
      {name === 'rotateCcw' ? (
        <>
          <Polyline points="1 4 1 10 7 10" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : null}
      {name === 'edit' ? (
        <>
          <Path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
        </>
      ) : null}
      {name === 'send' ? (
        <>
          <Line x1="22" y1="2" x2="11" y2="13" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Path d="M22 2l-7 20-4-9-9-4 20-7z" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
        </>
      ) : null}
      {name === 'users' ? (
        <>
          <Path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Circle cx="9" cy="7" r="4" stroke={color} strokeWidth={sw} />
          <Path d="M23 21v-2a4 4 0 0 0-3-3.87" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Path d="M16 3.13a4 4 0 0 1 0 7.75" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </>
      ) : null}
      {name === 'heart' ? (
        <Path
          d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {name === 'heartFilled' ? (
        <Path
          d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
          fill={color}
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {name === 'moon' ? (
        <Path
          d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {name === 'sun' ? (
        <>
          <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth={sw} />
          <Line x1="12" y1="2" x2="12" y2="5" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="12" y1="19" x2="12" y2="22" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="4.93" y1="4.93" x2="7.05" y2="7.05" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="16.95" y1="16.95" x2="19.07" y2="19.07" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="2" y1="12" x2="5" y2="12" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="19" y1="12" x2="22" y2="12" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </>
      ) : null}
    </Svg>
  );
}

export type StageAButtonVariant =
  | 'pine'
  | 'outline'
  | 'sage'
  | 'walnut'
  | 'heart'
  | 'heartActive'
  | 'record'
  | 'paper'
  | 'darkPine'
  | 'darkOutline'
  | 'nightOutline'
  | 'nightSolid';

export function StageAButton({
  label,
  onPress,
  variant = 'pine',
  minHeight = 60,
  elder = true,
  icon,
  trailingIcon,
  disabled = false,
  selected = false,
  testID,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: StageAButtonVariant;
  minHeight?: number;
  elder?: boolean;
  icon?: StageAIconName;
  trailingIcon?: StageAIconName;
  disabled?: boolean;
  selected?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const isDarkFill =
    variant === 'pine' ||
    variant === 'walnut' ||
    variant === 'heartActive' ||
    variant === 'record' ||
    variant === 'darkPine';
  const isDarkOutline = variant === 'darkOutline';
  const isNight = variant === 'nightOutline' || variant === 'nightSolid';
  const textTone: StageATextTone = isNight
    ? 'nightAmber'
    : isDarkFill || isDarkOutline
      ? 'onDark'
      : variant === 'heart'
        ? 'heart'
        : variant === 'sage' || variant === 'outline'
          ? 'pine'
          : 'primary';
  const iconColor = TONE_COLOR[textTone];

  const bgStyle: ViewStyle =
    variant === 'pine'
      ? {backgroundColor: stageAColors.pine, borderColor: stageAColors.pine, borderWidth: 1.5}
      : variant === 'walnut'
        ? {backgroundColor: stageAColors.walnut, borderColor: stageAColors.walnut, borderWidth: 1.5}
        : variant === 'heart'
          ? {backgroundColor: stageAColors.heartSoft, borderColor: stageAColors.heartBorder, borderWidth: 1.5}
          : variant === 'heartActive'
            ? {backgroundColor: stageAColors.heart, borderColor: stageAColors.heart, borderWidth: 2}
            : variant === 'record'
              ? {backgroundColor: stageAColors.record, borderColor: stageAColors.record, borderWidth: 1.5}
              : variant === 'sage'
                ? {backgroundColor: stageAColors.sage, borderColor: selected ? stageAColors.pine : stageAColors.sageBorder, borderWidth: selected ? 2 : 1.5}
                : variant === 'outline'
                  ? {backgroundColor: stageAColors.card, borderColor: stageAColors.pine, borderWidth: 2}
                  : variant === 'darkPine'
                    ? {backgroundColor: stageAColors.standbyActive, borderColor: stageAColors.standbyActive, borderWidth: 1.5}
                    : variant === 'darkOutline'
                      ? {backgroundColor: stageAColors.standbySurface, borderColor: selected ? stageAColors.onDark : stageAColors.standbyBorder, borderWidth: selected ? 2 : 1.5}
                      : variant === 'nightSolid'
                        ? {backgroundColor: stageAColors.standbyNightActiveBg, borderColor: stageAColors.standbyNightInk, borderWidth: 2}
                        : variant === 'nightOutline'
                          ? {backgroundColor: stageAColors.standbyNightSurface, borderColor: selected ? stageAColors.standbyNightInk : stageAColors.standbyNightBorder, borderWidth: selected ? 2 : 1.5}
                          : {backgroundColor: stageAColors.card, borderColor: selected ? stageAColors.pine : stageAColors.borderStrong, borderWidth: selected ? 2 : 1.5};

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{disabled, selected}}
      onPress={onPress}
      style={({pressed}) => [
        styles.buttonBase,
        bgStyle,
        {minHeight},
        pressed ? styles.buttonPressed : null,
        disabled ? styles.buttonDisabled : null,
        style,
      ]}>
      {icon ? <StageAIcon name={icon} size={elder ? 22 : 18} color={iconColor} /> : null}
      <StageAText role={elder ? 'elderButton' : 'childButton'} tone={textTone} align="center">
        {label}
      </StageAText>
      {trailingIcon ? <StageAIcon name={trailingIcon} size={elder ? 22 : 18} color={iconColor} /> : null}
    </Pressable>
  );
}

export function StageACard({
  tone = 'white',
  padding = 16,
  gap = 12,
  style,
  testID,
  children,
}: {
  tone?: 'white' | 'paper' | 'sage' | 'walnutSoft' | 'heartSoft' | 'dark' | 'night' | 'recordSoft';
  padding?: number;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: React.ReactNode;
}) {
  const surfaceStyle: ViewStyle =
    tone === 'paper'
      ? {backgroundColor: stageAColors.paperSoft, borderColor: stageAColors.border}
      : tone === 'sage'
        ? {backgroundColor: stageAColors.sage, borderColor: stageAColors.sageBorder}
        : tone === 'walnutSoft'
          ? {backgroundColor: stageAColors.walnutSoft, borderColor: stageAColors.border}
          : tone === 'heartSoft'
            ? {backgroundColor: stageAColors.heartSoft, borderColor: stageAColors.heartBorder}
            : tone === 'recordSoft'
              ? {backgroundColor: stageAColors.recordSoft, borderColor: '#E3C2BC'}
              : tone === 'night'
                ? {backgroundColor: stageAColors.standbyNightSurface, borderColor: stageAColors.standbyNightBorder}
                : tone === 'dark'
                  ? {backgroundColor: stageAColors.standbySurface, borderColor: stageAColors.standbyBorder}
                  : {backgroundColor: stageAColors.card, borderColor: stageAColors.border};

  return (
    <View testID={testID} style={[styles.cardBase, surfaceStyle, {padding, gap}, style]}>
      {children}
    </View>
  );
}

/** 사진 위 텍스트·배지 오버레이 0건 강제 프레임 */
export function StageAPhoto({
  source,
  aspectRatio = 4 / 3,
  radius = stageARadii.photo,
  accessibilityLabel,
  dark = false,
  night = false,
  testID,
  style,
}: {
  source: ImageSourcePropType;
  aspectRatio?: number;
  radius?: number;
  accessibilityLabel: string;
  dark?: boolean;
  night?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.photoFrame,
        {
          aspectRatio,
          borderRadius: radius,
          borderColor: night
            ? stageAColors.standbyNightBorder
            : dark
              ? stageAColors.standbyBorder
              : stageAColors.border,
          backgroundColor: night
            ? stageAColors.standbyNightSurface
            : dark
              ? stageAColors.standbySurface
              : stageAColors.paperSoft,
        },
        style,
      ]}>
      <Image
        source={source}
        resizeMode="cover"
        style={[styles.photoImage, night ? styles.photoNightDim : null]}
      />
    </View>
  );
}

const DEFAULT_WAVE_BARS = [14, 24, 34, 20, 42, 30, 18, 46, 36, 22, 40, 28, 16, 34, 26, 38, 22, 14];

export function StageAWaveform({
  active = false,
  bars = DEFAULT_WAVE_BARS,
  tone = 'pine',
  testID,
}: {
  active?: boolean;
  bars?: readonly number[];
  tone?: 'pine' | 'record' | 'dark' | 'night';
  testID?: string;
}) {
  const fillColor =
    tone === 'record'
      ? stageAColors.record
      : tone === 'night'
        ? stageAColors.standbyNightInk
        : tone === 'dark'
          ? stageAColors.onDark
          : stageAColors.pine;
  const mutedColor =
    tone === 'record'
      ? '#DFB3AA'
      : tone === 'night'
        ? '#5A2B18'
        : tone === 'dark'
          ? '#6D6257'
          : '#B9CEBF';

  return (
    <View testID={testID} style={styles.waveRow} accessible={false}>
      {bars.map((h, idx) => (
        <View
          key={idx}
          style={[
            styles.waveBar,
            {
              height: h,
              backgroundColor: active || idx < Math.floor(bars.length * 0.58) ? fillColor : mutedColor,
            },
          ]}
        />
      ))}
    </View>
  );
}

export function StageAInput({
  value,
  onChangeText,
  accessibilityLabel,
  multiline = false,
  testID,
}: {
  value: string;
  onChangeText: (text: string) => void;
  accessibilityLabel: string;
  multiline?: boolean;
  testID?: string;
}) {
  return (
    <RNTextInput
      testID={testID}
      value={value}
      onChangeText={onChangeText}
      accessibilityLabel={accessibilityLabel}
      multiline={multiline}
      style={[styles.inputBase, multiline ? styles.inputMulti : null]}
    />
  );
}

export function StageAScreen({
  dark = false,
  night = false,
  header,
  footer,
  contentPadding = 18,
  gap = 14,
  testID,
  children,
}: {
  dark?: boolean;
  night?: boolean;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  contentPadding?: number;
  gap?: number;
  testID?: string;
  children: React.ReactNode;
}) {
  const bgColor = night
    ? stageAColors.standbyNightBg
    : dark
      ? stageAColors.standbyBg
      : stageAColors.paper;
  return (
    <View testID={testID} style={[styles.screenRoot, {backgroundColor: bgColor}]}>
      {header ? <View style={[styles.screenHeader, {paddingHorizontal: contentPadding}]}>{header}</View> : null}
      <ScrollView
        style={styles.screenScroll}
        contentContainerStyle={[styles.screenContent, {paddingHorizontal: contentPadding, gap}]}
        showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
      {footer ? <View style={styles.screenFooter}>{footer}</View> : null}
    </View>
  );
}

export function StageADivider({dark = false, night = false}: {dark?: boolean; night?: boolean}) {
  return (
    <View
      style={[
        styles.divider,
        {
          backgroundColor: night
            ? stageAColors.standbyNightBorder
            : dark
              ? stageAColors.standbyBorder
              : stageAColors.border,
        },
      ]}
    />
  );
}

export function StageAChipRow({
  children,
  gap = 8,
  style,
}: {
  children: React.ReactNode;
  gap?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.chipRow, {gap}, style]}>{children}</View>;
}

export function StageATouchChip({
  label,
  selected = false,
  onPress,
  minHeight = 44,
  elder = false,
  dark = false,
  testID,
  style,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  minHeight?: number;
  elder?: boolean;
  dark?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = dark
    ? selected
      ? stageAColors.standbyActive
      : stageAColors.standbySurface
    : selected
      ? stageAColors.pine
      : stageAColors.card;
  const border = dark
    ? selected
      ? stageAColors.onDark
      : stageAColors.standbyBorder
    : selected
      ? stageAColors.pine
      : stageAColors.borderStrong;
  const tone: StageATextTone = dark || selected ? 'onDark' : 'primary';

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{selected}}
      accessibilityLabel={label}
      onPress={onPress}
      style={({pressed}) => [
        styles.chipBase,
        {minHeight, backgroundColor: bg, borderColor: border},
        pressed ? styles.buttonPressed : null,
        style,
      ]}>
      <StageAText role={elder ? 'elderLabel' : 'childMeta'} tone={tone}>
        {label}
      </StageAText>
    </Pressable>
  );
}

export function StageATabBar({
  tabs,
  activeKey,
  onSelect,
  testID,
}: {
  tabs: readonly {key: string; label: string; icon: StageAIconName}[];
  activeKey: string;
  onSelect: (key: string) => void;
  testID?: string;
}) {
  return (
    <View testID={testID} accessibilityRole="tablist" style={styles.tabBar}>
      {tabs.map(t => {
        const active = t.key === activeKey;
        return (
          <Pressable
            key={t.key}
            testID={`child-tab-${t.key}`}
            accessibilityRole="tab"
            accessibilityState={{selected: active}}
            accessibilityLabel={t.label}
            onPress={() => onSelect(t.key)}
            style={({pressed}) => [styles.tabItem, active ? styles.tabItemActive : null, pressed ? styles.buttonPressed : null]}>
            <StageAIcon name={t.icon} size={20} color={active ? stageAColors.pine : stageAColors.inkMuted} />
            <StageAText role="childTab" tone={active ? 'pine' : 'muted'}>
              {t.label}
            </StageAText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function StageAPhotoTile({
  source,
  accessibilityLabel,
  selected = false,
  caption,
  onPress,
  testID,
}: {
  source: ImageSourcePropType;
  accessibilityLabel: string;
  selected?: boolean;
  caption: string;
  onPress?: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{selected}}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[
        styles.photoTile,
        selected ? styles.photoTileActive : null,
      ]}>
      <StageAPhoto source={source} aspectRatio={4 / 3} radius={10} accessibilityLabel={accessibilityLabel} />
      <StageAText role="childMeta" tone={selected ? 'pine' : 'muted'} align="center">
        {caption}
      </StageAText>
    </Pressable>
  );
}

export function StageAProgressBar({
  current,
  total,
  testID,
}: {
  current: number;
  total: number;
  testID?: string;
}) {
  const ratio = Math.max(0, Math.min(1, total > 0 ? current / total : 0));
  return (
    <View testID={testID} style={styles.progressTrack}>
      <View style={[styles.progressFill, {width: `${Math.round(ratio * 100)}%`}]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {flex: 1},
  screenHeader: {paddingTop: 18, paddingBottom: 10},
  screenScroll: {flex: 1},
  screenContent: {paddingTop: 8, paddingBottom: 32},
  screenFooter: {borderTopWidth: 1, borderTopColor: stageAColors.border, backgroundColor: stageAColors.card},
  buttonBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: stageARadii.button,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  buttonPressed: {opacity: 0.85},
  buttonDisabled: {opacity: 0.5},
  cardBase: {
    borderRadius: stageARadii.card,
    borderWidth: 1,
  },
  photoFrame: {
    width: '100%',
    overflow: 'hidden',
    borderWidth: 1,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  photoNightDim: {
    opacity: 0.72,
  },
  waveRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 6,
    gap: 4,
  },
  waveBar: {
    flex: 1,
    minWidth: 4,
    maxWidth: 6,
    borderRadius: 3,
  },
  inputBase: {
    minHeight: 48,
    borderWidth: 1.2,
    borderColor: stageAColors.borderStrong,
    borderRadius: stageARadii.pill,
    backgroundColor: stageAColors.card,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    lineHeight: 22,
    color: stageAColors.inkPrimary,
    fontFamily: stageAFonts.sans,
  },
  inputMulti: {
    minHeight: 124,
    textAlignVertical: 'top',
  },
  divider: {height: 1, width: '100%'},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'},
  chipBase: {
    borderRadius: stageARadii.pill,
    borderWidth: 1.2,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: stageAColors.card,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  tabItem: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderTopWidth: 3,
    borderTopColor: 'transparent',
    paddingVertical: 4,
  },
  tabItemActive: {
    borderTopColor: stageAColors.pine,
  },
  progressTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: stageAColors.paperSoft,
    overflow: 'hidden',
    width: '100%',
  },
  progressFill: {
    height: '100%',
    borderRadius: 5,
    backgroundColor: stageAColors.pine,
  },
  photoTile: {
    flex: 1,
    gap: 6,
    padding: 4,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: stageAColors.border,
    backgroundColor: stageAColors.card,
  },
  photoTileActive: {
    borderColor: stageAColors.pine,
    backgroundColor: stageAColors.sage,
  },
});

export {stageASpace};
