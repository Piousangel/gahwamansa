import React from 'react';
import {
  Image,
  Platform,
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
import {HybridIcon, type HybridIconName} from '../../components/icons/HybridEditorialIcons';
import {GHDS_COLORS} from '../../design-system';
import {hybridColors, hybridRadii, hybridShadows} from '../../theme/hybridTokens';
import {hybridFontStyle} from '../../theme/typography';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useSafeInsetsOptional} from '../safeInsets';
import {stageAColors, stageARadii, stageASpace} from './stageATokens';

export type StageATextRole =
  | 'elderBrand'
  | 'elderQuestion'
  | 'elderCaption'
  | 'elderSubtitle'
  | 'elderBody'
  | 'elderLabel'
  | 'elderButton'
  | 'elderCounter'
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
  | 'onDark'
  | 'onDarkMuted'
  | 'oledAmber'
  | 'oledCream'
  | 'oledMeta'
  | 'oledPill'
  | 'record';

const ROLE_STYLES: Record<StageATextRole, TextStyle> = {
  elderBrand: {fontSize: 20, lineHeight: 28, ...hybridFontStyle('serifSemiBold'), letterSpacing: -0.3},
  elderQuestion: {fontSize: 25, lineHeight: 36, ...hybridFontStyle('serifBold'), letterSpacing: -0.5},
  elderCaption: {fontSize: 21.5, lineHeight: 28, ...hybridFontStyle('serifSemiBold'), letterSpacing: -0.44},
  elderSubtitle: {fontSize: 20, lineHeight: 29, ...hybridFontStyle('serifBold'), letterSpacing: -0.4},
  elderBody: {fontSize: 20, lineHeight: 30, ...hybridFontStyle('sansRegular'), letterSpacing: -0.2},
  elderLabel: {fontSize: 20, lineHeight: 28, ...hybridFontStyle('sansSemiBold'), letterSpacing: -0.2},
  elderButton: {fontSize: 20, lineHeight: 27, ...hybridFontStyle('sansSemiBold'), letterSpacing: -0.3, fontVariant: ['tabular-nums']},
  elderCounter: {fontSize: 20, lineHeight: 26, ...hybridFontStyle('sansMedium'), fontVariant: ['tabular-nums']},
  childBrand: {fontSize: 22, lineHeight: 30, ...hybridFontStyle('serifBold'), letterSpacing: -0.44},
  childHeading: {fontSize: 22, lineHeight: 30, ...hybridFontStyle('serifSemiBold'), letterSpacing: -0.44},
  childTitle: {fontSize: 16.5, lineHeight: 24, ...hybridFontStyle('sansSemiBold'), letterSpacing: -0.3},
  childBody: {fontSize: 14.5, lineHeight: 22, ...hybridFontStyle('sansRegular'), letterSpacing: -0.15},
  childMeta: {fontSize: 13.5, lineHeight: 20, ...hybridFontStyle('sansMedium'), letterSpacing: -0.14},
  childButton: {fontSize: 16.5, lineHeight: 22, ...hybridFontStyle('sansSemiBold'), letterSpacing: -0.24},
  childTab: {fontSize: 13, lineHeight: 18, ...hybridFontStyle('sansSemiBold'), letterSpacing: -0.14},
  childPrice: {fontSize: 20, lineHeight: 27, ...hybridFontStyle('sansBold'), fontVariant: ['tabular-nums'], letterSpacing: -0.4},
};

const TONE_COLOR: Record<StageATextTone, string> = {
  primary: stageAColors.inkPrimary,
  walnut: stageAColors.inkWalnut,
  muted: stageAColors.inkMuted,
  pine: stageAColors.pineInkOnLight,
  onDark: stageAColors.onDark,
  onDarkMuted: stageAColors.onDarkMuted,
  oledAmber: hybridColors.oledAmber,
  oledCream: hybridColors.oledAmberCream,
  oledMeta: hybridColors.oledAmberMeta,
  oledPill: hybridColors.oledAmberPillText,
  record: stageAColors.record,
};

const ELDER_STAGE_A_ROLES = new Set<StageATextRole>([
  'elderBrand',
  'elderQuestion',
  'elderCaption',
  'elderSubtitle',
  'elderBody',
  'elderLabel',
  'elderButton',
  'elderCounter',
]);

export function StageAText({
  role,
  tone = 'primary',
  serif,
  align,
  numberOfLines,
  maxFontSizeMultiplier,
  style,
  testID,
  accessibilityRole,
  accessibilityLabel,
  children,
}: {
  role: StageATextRole;
  tone?: StageATextTone;
  serif?: boolean;
  align?: 'left' | 'center' | 'right';
  numberOfLines?: number;
  maxFontSizeMultiplier?: number;
  style?: StyleProp<TextStyle>;
  testID?: string;
  accessibilityRole?: 'header' | 'text';
  accessibilityLabel?: string;
  children: React.ReactNode;
}) {
  const resolvedA11yLabel =
    accessibilityLabel ??
    (Platform.OS === 'android' && typeof children === 'string' ? children : undefined);
  return (
    <RNText
      {...koreanTextProps}
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={resolvedA11yLabel}
      numberOfLines={numberOfLines}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (ELDER_STAGE_A_ROLES.has(role) ? 2.0 : 1.5)}
      style={[
        ROLE_STYLES[role],
        {color: TONE_COLOR[tone]},
        serif ? hybridFontStyle('serifSemiBold') : null,
        align ? {textAlign: align} : null,
        style,
      ]}>
      {keepAllChildren(children)}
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
  | 'ear'
  | 'moon'
  | 'settings';

function mapToHybridIcon(name: StageAIconName): HybridIconName {
  switch (name) {
    case 'volume':
      return 'wave';
    case 'pause':
      return 'pause';
    case 'mic':
      return 'mic';
    case 'check':
    case 'shield':
      return 'check';
    case 'chevronLeft':
    case 'rotateCcw':
      return 'back';
    case 'chevronRight':
      return 'next';
    case 'book':
    case 'home':
      return 'book';
    case 'frame':
    case 'clock':
    case 'moon':
      return 'moon';
    case 'camera':
      return 'camera';
    case 'newspaper':
      return 'magazine';
    case 'edit':
      return 'edit';
    case 'send':
    case 'plus':
      return 'send';
    case 'users':
      return 'family';
    case 'heart':
      return 'heart';
    case 'ear':
      return 'ear';
    case 'settings':
      return 'settings';
  }
}

export function StageAIcon({
  name,
  size = 22,
  color = hybridColors.espresso,
  accentColor,
}: {
  name: StageAIconName;
  size?: number;
  color?: string;
  accentColor?: string;
}) {
  const resolvedAccent =
    accentColor ??
    (color === hybridColors.warmCream || color === hybridColors.cottonHanji
      ? GHDS_COLORS.nightOled.textOnAccent
      : color === hybridColors.oledAmberPillText || color === hybridColors.oledAmber
        ? hybridColors.oledAmber
        : hybridColors.waxAccent);
  return <HybridIcon name={mapToHybridIcon(name)} size={size} color={color} accentColor={resolvedAccent} />;
}

export type StageAButtonVariant =
  | 'pine'
  | 'wax'
  | 'espresso'
  | 'outline'
  | 'sage'
  | 'walnut'
  | 'record'
  | 'paper'
  | 'ghost'
  | 'darkPine'
  | 'darkOutline'
  | 'oledCapsule'
  | 'oledGhost';

export function StageAButton({
  label,
  onPress,
  variant = 'espresso',
  minHeight = 58,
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
  const isWaxFill = variant === 'wax' || variant === 'record';
  const isEspressoFill = variant === 'espresso' || variant === 'walnut' || variant === 'pine';
  const isOledCapsule = variant === 'oledCapsule' || variant === 'darkPine';
  const isOledGhost = variant === 'oledGhost' || variant === 'darkOutline';
  const isGhost = variant === 'ghost';

  const textTone: StageATextTone = isWaxFill || isEspressoFill
    ? 'onDark'
    : isOledCapsule
      ? 'oledPill'
      : isOledGhost
        ? 'oledAmber'
        : variant === 'outline'
          ? 'pine'
          : 'primary';

  const iconColor = TONE_COLOR[textTone];
  const iconAccent =
    isWaxFill
      ? hybridColors.cottonHanji
      : isEspressoFill
        ? GHDS_COLORS.nightOled.textOnAccent
        : isOledCapsule || isOledGhost
          ? hybridColors.oledAmber
          : hybridColors.waxAccent;

  const bgStyle: ViewStyle = isWaxFill
    ? {
        backgroundColor: hybridColors.waxCta,
        borderWidth: 0,
        borderRadius: hybridRadii.capsule,
        ...(Platform.OS === 'web'
          ? ({boxShadow: hybridShadows.waxCapsule} as ViewStyle)
          : {elevation: 4}),
      }
    : isEspressoFill
      ? {
          backgroundColor: hybridColors.espresso,
          borderWidth: 0,
          borderRadius: hybridRadii.capsule,
          ...(Platform.OS === 'web'
            ? ({boxShadow: hybridShadows.espressoCapsule} as ViewStyle)
            : {elevation: 4}),
        }
      : isOledCapsule
        ? {
            backgroundColor: hybridColors.oledAmberPill,
            borderWidth: 0,
            borderRadius: hybridRadii.capsule,
            ...(Platform.OS === 'web'
              ? ({boxShadow: hybridShadows.oledCapsule} as ViewStyle)
              : {elevation: 2}),
          }
        : isOledGhost
          ? {
              backgroundColor: selected ? hybridColors.oledAmberPill : 'transparent',
              borderWidth: 0,
              borderRadius: hybridRadii.capsule,
            }
          : isGhost
            ? {
                backgroundColor: 'transparent',
                borderWidth: 0,
                borderRadius: hybridRadii.tile,
              }
            : {
                // 눌린 종이 톤 리프트 (1px 폼 보더 0건!)
                backgroundColor: selected
                  ? GHDS_COLORS.hanji.surfacePressed
                  : hybridColors.pressedPaper,
                borderWidth: 0,
                borderRadius: hybridRadii.capsule,
              };

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{disabled, selected}}
      hitSlop={minHeight < 52 ? {top: 4, bottom: 4, left: 4, right: 4} : undefined}
      onPress={onPress}
      style={({pressed}) => [
        styles.buttonBase,
        bgStyle,
        {minHeight: elder ? Math.max(48, minHeight) : minHeight, minWidth: 48},
        pressed ? styles.buttonPressed : null,
        disabled ? styles.buttonDisabled : null,
        style,
      ]}>
      {icon ? <StageAIcon name={icon} size={elder ? 23 : 20} color={iconColor} accentColor={iconAccent} /> : null}
      <StageAText
        role={elder ? 'elderButton' : 'childButton'}
        tone={textTone}
        align="center"
        style={styles.buttonLabel}>
        {label}
      </StageAText>
      {trailingIcon ? (
        <StageAIcon name={trailingIcon} size={elder ? 22 : 19} color={iconColor} accentColor={iconAccent} />
      ) : null}
    </Pressable>
  );
}

/** 무테두리 톤 리프트 서피스 (1px solid 폼 박스 0건) */
export function StageACard({
  tone = 'paper',
  padding = 16,
  gap = 12,
  style,
  testID,
  children,
}: {
  tone?: 'white' | 'paper' | 'sage' | 'walnutSoft' | 'dark' | 'recordSoft';
  padding?: number;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: React.ReactNode;
}) {
  const surfaceStyle: ViewStyle =
    tone === 'recordSoft'
      ? {backgroundColor: hybridColors.recordSoft}
      : tone === 'dark'
        ? {backgroundColor: hybridColors.oledSurface}
        : tone === 'white'
          ? {backgroundColor: hybridColors.pressedPaper}
          : {backgroundColor: hybridColors.pressedPaper};

  return (
    <View testID={testID} style={[styles.cardBase, surfaceStyle, {padding, gap}, style]}>
      {children}
    </View>
  );
}

/** 사진 위 텍스트·배지 오버레이 0건 · 0px 보더 갤러리 매트 프레임 */
export function StageAPhoto({
  source,
  aspectRatio,
  height,
  radius = hybridRadii.photo,
  accessibilityLabel,
  dark = false,
  objectPosition,
  testID,
  style,
}: {
  source: ImageSourcePropType;
  aspectRatio?: number;
  height?: number;
  radius?: number;
  accessibilityLabel: string;
  dark?: boolean;
  objectPosition?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const imageExtraStyle =
    Platform.OS === 'web' && objectPosition
      ? ({objectPosition} as unknown as Record<string, string>)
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
          backgroundColor: dark ? hybridColors.oledSurface : hybridColors.pressedPaper,
        },
        style,
      ]}>
      <Image
        source={source}
        resizeMode="cover"
        style={[styles.photoImage, imageExtraStyle as never]}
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
  tone?: 'pine' | 'record' | 'dark';
  testID?: string;
}) {
  const fillColor =
    tone === 'record'
      ? hybridColors.waxCta
      : tone === 'dark'
        ? hybridColors.oledAmber
        : hybridColors.waxInk;
  const mutedColor =
    tone === 'record'
      ? '#D9B6A9'
      : tone === 'dark'
        ? '#5C3B28'
        : hybridColors.inkTrack;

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
  flat = false,
  testID,
}: {
  value: string;
  onChangeText: (text: string) => void;
  accessibilityLabel: string;
  multiline?: boolean;
  flat?: boolean;
  testID?: string;
}) {
  if (flat) {
    return (
      <View style={styles.inputFlatWrap}>
        <RNTextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          accessibilityLabel={accessibilityLabel}
          multiline={multiline}
          style={[styles.inputFlat, multiline ? styles.inputMulti : null]}
        />
        <View style={styles.inputInkLine} />
      </View>
    );
  }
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
  header,
  footer,
  hideBottomSafeGuard = false,
  contentPadding = 22,
  gap = 14,
  scrollEnabled = true,
  testID,
  children,
}: {
  dark?: boolean;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  hideBottomSafeGuard?: boolean;
  contentPadding?: number;
  gap?: number;
  scrollEnabled?: boolean;
  testID?: string;
  children: React.ReactNode;
}) {
  const insets = useSafeInsetsOptional();
  const topPad = Math.max(14, insets.top + 8);
  const bottomGuardHeight = Math.max(12, insets.bottom);
  const bottomScrollPad = hideBottomSafeGuard ? 28 : 24;
  const footerBottomPad = insets.bottom > 0 ? insets.bottom : 0;
  const scrollTopPad = header ? 10 : topPad;
  const staticTopPad = header ? 0 : topPad;
  const staticBottomPad = footer || hideBottomSafeGuard ? 0 : insets.bottom;
  const rootBg = dark ? hybridColors.oledBlack : hybridColors.cottonHanji;

  return (
    <View
      testID={testID}
      style={[
        styles.screenRoot,
        {backgroundColor: rootBg},
      ]}>
      {header ? (
        <View style={{backgroundColor: rootBg}}>
          <View
            style={[
              styles.screenHeader,
              {paddingTop: topPad, paddingHorizontal: contentPadding, backgroundColor: rootBg},
            ]}>
            {header}
          </View>
          <View
            testID="stage-a-header-divider"
            accessible={false}
            style={styles.screenHeaderDivider}
          />
        </View>
      ) : null}
      {scrollEnabled ? (
        <ScrollView
          style={styles.screenScroll}
          contentContainerStyle={[
            styles.screenContent,
            {
              paddingTop: scrollTopPad,
              paddingBottom: bottomScrollPad,
              paddingHorizontal: contentPadding,
              gap,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View
          style={[
            styles.screenStaticBody,
            {
              paddingTop: staticTopPad,
              paddingBottom: staticBottomPad,
              paddingHorizontal: contentPadding,
              gap,
            },
          ]}>
          {children}
        </View>
      )}
      {footer ? (
        <View style={[styles.screenFooter, {paddingBottom: footerBottomPad}]}>{footer}</View>
      ) : hideBottomSafeGuard ? null : (
        <View
          testID="stage-a-bottom-safe-guard"
          accessible={false}
          style={{height: bottomGuardHeight, backgroundColor: rootBg}}
        />
      )}
    </View>
  );
}

export function StageADivider({dark: _dark = false}: {dark?: boolean}) {
  return <View style={styles.divider} />;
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
  minHeight = 48,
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
      ? hybridColors.oledAmberPill
      : hybridColors.oledSurface
    : selected
      ? hybridColors.espresso
      : hybridColors.pressedPaper;
  const tone: StageATextTone = dark ? (selected ? 'oledPill' : 'oledAmber') : selected ? 'onDark' : 'primary';

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{selected}}
      accessibilityLabel={label}
      onPress={onPress}
      style={({pressed}) => [
        styles.chipBase,
        {minHeight, backgroundColor: bg, borderWidth: 0},
        pressed ? styles.buttonPressed : null,
        style,
      ]}>
      <StageAText
        role={elder ? 'elderLabel' : 'childMeta'}
        tone={tone}
        align="center"
        style={styles.chipLabel}>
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
            style={({pressed}) => [styles.tabItem, pressed ? styles.buttonPressed : null]}>
            <StageAIcon
              name={t.icon}
              size={22}
              color={active ? hybridColors.espresso : hybridColors.espressoMetaSoft}
              accentColor={active ? hybridColors.waxAccent : hybridColors.oliveSage}
            />
            <StageAText role="childTab" tone={active ? 'primary' : 'muted'}>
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
      style={styles.photoTile}>
      <View style={[styles.photoTileRing, selected ? styles.photoTileRingActive : null]}>
        <StageAPhoto source={source} aspectRatio={4 / 3} radius={10} accessibilityLabel={accessibilityLabel} />
      </View>
      <StageAText role="childMeta" tone={selected ? 'pine' : 'muted'} align="center">
        {caption}
      </StageAText>
    </Pressable>
  );
}

/** 2px 만년필 잉크 진행선 + 밀랍 방점 (Gate 0 B3 1:1) */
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
      <View style={[styles.progressFill, {width: `${Math.round(ratio * 1000) / 10}%`}]}>
        <View style={styles.progressWaxDot} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {flex: 1},
  screenHeader: {paddingTop: 14, paddingBottom: 10, zIndex: 2},
  screenHeaderDivider: {
    height: 1,
    width: '100%',
    backgroundColor: hybridColors.inkTrack,
    opacity: 0.45,
  },
  screenScroll: {flex: 1, minHeight: 0},
  screenStaticBody: {flex: 1, justifyContent: 'space-between'},
  screenContent: {paddingTop: 6, paddingBottom: 28},
  screenFooter: {backgroundColor: hybridColors.cottonHanji},
  buttonBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: hybridRadii.capsule,
    borderWidth: 0,
    paddingHorizontal: 18,
    paddingVertical: 10,
    maxWidth: '100%',
  },
  buttonLabel: {flexShrink: 1},
  buttonPressed: {opacity: 0.88},
  buttonDisabled: {opacity: 0.45},
  cardBase: {
    borderRadius: stageARadii.card,
    borderWidth: 0,
  },
  photoFrame: {
    width: '100%',
    overflow: 'hidden',
    borderWidth: 0,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  waveRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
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
    borderWidth: 0,
    borderRadius: hybridRadii.surface,
    backgroundColor: hybridColors.cottonHanji,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    lineHeight: 22,
    color: hybridColors.espresso,
    ...hybridFontStyle('sansRegular'),
  },
  inputFlatWrap: {
    width: '100%',
    gap: 2,
  },
  inputFlat: {
    minHeight: 48,
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 2,
    paddingVertical: 10,
    fontSize: 15,
    lineHeight: 22,
    color: hybridColors.espresso,
    ...hybridFontStyle('sansRegular'),
  },
  inputInkLine: {
    height: 1,
    width: '100%',
    backgroundColor: hybridColors.inkTrack,
  },
  inputMulti: {
    minHeight: 112,
    textAlignVertical: 'top',
  },
  divider: {height: 2, width: '100%', backgroundColor: 'transparent'},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'},
  chipBase: {
    minWidth: 48,
    maxWidth: '100%',
    borderRadius: hybridRadii.capsule,
    borderWidth: 0,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipLabel: {flexShrink: 1},
  tabBar: {
    flexDirection: 'row',
    backgroundColor: hybridColors.pressedPaper,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 10,
  },
  tabItem: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  progressTrack: {
    height: 2,
    borderRadius: 2,
    backgroundColor: hybridColors.inkTrack,
    width: '100%',
    position: 'relative',
  },
  progressFill: {
    height: 2,
    borderRadius: 2,
    backgroundColor: hybridColors.espresso,
    position: 'relative',
  },
  progressWaxDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: hybridColors.waxAccent,
    position: 'absolute',
    right: -3,
    top: -2.5,
  },
  photoTile: {
    flex: 1,
    gap: 6,
    padding: 0,
    backgroundColor: 'transparent',
  },
  photoTileRing: {
    padding: 2,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  photoTileRingActive: {
    borderColor: hybridColors.waxCta,
  },
});

export {stageASpace};
