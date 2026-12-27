import React, {useEffect} from 'react';
import {Pressable, StyleSheet, Text as RNText, View} from 'react-native';
import Animated, {useAnimatedStyle, useSharedValue, withSpring, withTiming} from 'react-native-reanimated';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {Icon, type IconName} from '../assets/icons';
import {hapticKeyTap} from '../haptic';
import {useReduceMotion} from '../motion';
import {ds, minTouch, roleMark, roleText, type Tone} from './roles';
import {pickLayout, useAudience, type LayoutOnlyStyle} from './audience';

export type ButtonKind = 'primary' | 'secondary' | 'text' | 'danger';
export type ButtonAccent = 'wood' | 'blue' | 'terracotta' | 'forest';
/** buttonRef 가 가리키는 것(화면이 RN Pressable 을 import 하지 않고 포커스 되돌림 ref 를 만들 때) */
export type ButtonHandle = React.ComponentRef<typeof Pressable>;
export type ButtonProps = {
  kind?: ButtonKind;
  /** primary 3D 촉각 색 변형(기본 wood — 전 조합 onAction #FFFFFF 대비 WCAG AAA 7:1+) */
  accent?: ButtonAccent;
  /** dock: 가로를 채움(Dock·본문 끝 행동). inline: 글자만큼(카드·행 안) */
  size?: 'dock' | 'inline';
  label: string;
  /** 읽기 이름이 보이는 글과 달라야 할 때만(예: '·' 같은 기호를 읽지 않게, C0a 출구 #163). 없으면 label */
  accessibilityLabel?: string;
  /** 글자 정렬. 기본 가운데, start = 왼쪽(본문 글과 같은 줄에 놓이는 글자 링크) */
  align?: 'center' | 'start';
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  /** 누르기 막고 loadingLabel 로 바꾼다(busy) */
  loading?: boolean;
  /** ui 는 문구를 모른다 — 호출부가 copy 에서 넘긴다 */
  loadingLabel?: string;
  /** 비활성 이유. 버튼 위 한 줄 + TalkBack 힌트 */
  disabledReason?: string;
  accessibilityHint?: string;
  /** 대등한 두 답(동의 보여 줄게요·안 보여 줄게요)일 때 보조도 주 버튼 높이·글자 크기 — 주·보조는 색·모양으로만 나눈다(전문가 리뷰 N-12·7:42: 높이가 다르면 한쪽으로 이끈다) */
  even?: boolean;
  /** 2열 가로 행에서 형제 버튼과 상·하단 높이를 0px 오차로 동일하게 채울 때 true */
  fillHeight?: boolean;
  /** 2열 자녀 빠른 행동 바 등 좁은 가로 칸에서 좌우 패딩을 12dp 로 축소 */
  compactPadding?: boolean;
  /** text 버튼에서 밑줄을 숨길 때(아이콘이 있거나 소프트 필로 감쌀 때) */
  noUnderline?: boolean;
  style?: LayoutOnlyStyle;
  testID?: string;
  buttonRef?: React.Ref<React.ComponentRef<typeof Pressable>>;
};

const c = ds.color;

const ACCENT_SURFACE: Record<ButtonAccent, {bg: string; pressedBg: string}> = {
  wood: {bg: c.action, pressedBg: c.actionPressed},
  blue: {bg: c.done, pressedBg: c.doneLip},
  terracotta: {bg: c.action, pressedBg: c.actionPressed},
  forest: {bg: c.done, pressedBg: c.doneLip},
};

/** 눌림 모양(tokens-v4 states.pressed). 면 색과 글자 tone — dsComponents 테스트가 어르신 7:1 을 계산한다(디자인 시스템 패널 r1) */
export const PRESSED_LOOK: Record<ButtonKind, {bg: string; ink: Tone}> = {
  primary: {bg: c.actionPressed, ink: 'onAction'},
  secondary: {bg: c.actionSoft, ink: 'actionPressed'}, // action 이면 6.03 → actionPressed 8.15
  text: {bg: c.actionSoft, ink: 'actionPressed'},
  danger: {bg: c.card, ink: 'danger'}, // dangerSoft 면이면 6.80 → card 8.31, 대신 테두리를 굵게
};

// v4 Button — 단일 라운드 서피스 + 소프트 그림자 + Reanimated scale(0.975) 스프링(플라스틱 3D 립·이중 플린스 0%):
// - 어르신 72/64dp · 자녀 56/48dp minHeight 및 WCAG AAA 7:1+ 대비 유지, Reduce Motion 시 0ms 폴백.
export function Button({
  kind = 'primary',
  accent = 'wood',
  size = 'dock',
  label,
  accessibilityLabel,
  align = 'center',
  onPress,
  icon,
  disabled,
  loading,
  loadingLabel,
  disabledReason,
  accessibilityHint,
  even,
  fillHeight = false,
  compactPadding = false,
  noUnderline = false,
  style,
  testID,
  buttonRef,
}: ButtonProps) {
  const a = useAudience();
  const reduceMotion = useReduceMotion();
  const blocked = !!disabled || !!loading;
  const shown = loading && loadingLabel ? loadingLabel : label;
  const primary = kind === 'primary';
  // even(대등한 두 답): 보조도 주 버튼 글자 크기 — 높이·글자가 같고 색·모양(면/테두리)만 다르다(#175 리뷰 M1)
  const textRole = primary || (even && kind !== 'text') ? 'buttonPrimary' : kind === 'text' ? 'link' : 'buttonSecondary';
  const text = roleText(textRole, a);
  const minHeight = minTouch(primary || (even && kind !== 'text') ? 'primary' : kind === 'text' ? 'link' : 'secondary', a);
  const ink: Tone = disabled ? 'disabled' : primary ? 'onAction' : kind === 'danger' ? 'danger' : 'action';
  const primaryPalette = ACCENT_SURFACE[accent];
  const interactiveSurface = kind !== 'text' && !disabled;
  const faceRadius = a === 'elder' ? ds.radius.button + 10 : ds.radius.button + 6;

  const pressScale = useSharedValue(1);

  useEffect(() => {
    if (blocked || reduceMotion) {
      pressScale.value = 1;
    }
  }, [blocked, reduceMotion, pressScale]);

  const faceMotionStyle = useAnimatedStyle(() => ({
    transform: [{scale: pressScale.value}],
  }));

  const handlePressIn = () => {
    if (blocked) {
      return;
    }
    if (interactiveSurface && a === 'elder') {
      hapticKeyTap();
    }
    if (!reduceMotion && interactiveSurface) {
      pressScale.value = withTiming(0.975, {duration: 80});
    }
  };

  const handlePressOut = () => {
    if (!reduceMotion && interactiveSurface) {
      pressScale.value = withSpring(1, {mass: 0.75, stiffness: 360, damping: 24});
    } else {
      pressScale.value = 1;
    }
  };

  // 눌림 글자(tokens-v4 states.pressed, 디자인 시스템 패널 r1): 보조·text 는 actionSoft 면 위 action 이 6.03 이라 actionPressed(8.15).
  // 위험은 dangerSoft 면 위 dangerInk 가 6.80 이라 면을 card 로 두고(8.31) 테두리를 굵게 한다(안쪽 여백을 같이 줄여 크기는 그대로)
  const pressedInk = (pressed: boolean): Tone => (pressed && !disabled ? PRESSED_LOOK[kind].ink : ink);

  const pressableNode = (
    <Pressable
      ref={buttonRef}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={loading && loadingLabel ? shown : accessibilityLabel ?? shown}
      accessibilityHint={disabled && disabledReason ? disabledReason : accessibilityHint}
      accessibilityState={{disabled: blocked, busy: !!loading}}
      disabled={blocked}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
      style={({pressed}) => [
        styles.base,
        {minHeight, borderRadius: faceRadius},
        fillHeight ? styles.fill : null,
        compactPadding ? styles.compactPad : null,
        kind === 'text'
          ? styles.text
          : primary
            ? [styles.primary, {backgroundColor: primaryPalette.bg}]
            : kind === 'danger'
              ? styles.danger
              : styles.secondary,
        primary && (pressed || loading) ? {backgroundColor: primaryPalette.pressedBg} : null,
        !primary && kind !== 'text' && pressed
          ? kind === 'danger'
            ? styles.dangerPressed
            : styles.secondaryPressed
          : null,
        kind === 'text' && pressed ? styles.secondaryPressed : null,
        disabled ? styles.disabled : null,
        align === 'start' ? styles.baseStart : null,
      ]}>
      {({pressed}) => (
        <View style={[styles.inner, align === 'start' ? styles.innerStart : null]}>
          {icon ? <Icon name={icon} size={text.icon ?? (compactPadding ? 18 : a === 'child' ? 20 : 28)} color={roleText('link', a, pressedInk(pressed)).style.color as string} /> : null}
          <RNText
            {...koreanTextProps}
            {...roleMark(textRole)}
            maxFontSizeMultiplier={text.maxFontSizeMultiplier}
            style={[
              roleText(textRole, a, pressedInk(pressed)).style,
              styles.label,
              align === 'start' ? styles.labelStart : null,
              kind === 'text' && !disabled && !icon && !noUnderline ? styles.underline : null,
            ]}>
            {keepAllChildren(shown)}
          </RNText>
        </View>
      )}
    </Pressable>
  );

  return (
    <View
      style={[size === 'dock' ? styles.stretch : styles.inline, fillHeight ? styles.fill : null, pickLayout(style)]}
      testID={testID ? `${testID}-wrap` : undefined}>
      {disabled && disabledReason ? (
        // 이유는 버튼 힌트로도 읽으므로 이 줄은 화면 읽기에서 숨긴다(TalkBack R8)
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <RNText
            {...koreanTextProps}
            maxFontSizeMultiplier={roleText('sub', a).maxFontSizeMultiplier}
            style={[roleText('sub', a, 'muted').style, styles.reason]}>
            {keepAllChildren(disabledReason)}
          </RNText>
        </View>
      ) : null}
      {interactiveSurface ? (
        <Animated.View style={[faceMotionStyle, fillHeight ? styles.fill : null]}>{pressableNode}</Animated.View>
      ) : (
        pressableNode
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stretch: {alignSelf: 'stretch'},
  inline: {alignSelf: 'flex-start'},
  fill: {flex: 1},
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    overflow: 'hidden',
  },
  compactPad: {
    paddingHorizontal: 12,
  },
  primary: {
    backgroundColor: c.action,
    boxShadow: '0px 4px 12px rgba(45, 34, 24, 0.14)',
  },
  secondary: {
    backgroundColor: c.card,
    borderWidth: 1.5,
    borderColor: c.action,
    boxShadow: '0px 2px 6px rgba(45, 34, 24, 0.06)',
  },
  secondaryPressed: {backgroundColor: PRESSED_LOOK.secondary.bg},
  danger: {backgroundColor: c.card, borderWidth: 3, borderColor: c.dangerInk},
  dangerPressed: {backgroundColor: PRESSED_LOOK.danger.bg, borderWidth: 2, paddingHorizontal: 21, paddingVertical: 13},
  text: {backgroundColor: 'transparent', paddingHorizontal: 8},
  // 비활성 면은 바탕 대비 1.10이라 녹는다 → line 테두리 1.5(3:1)를 둔다(tokens-v4 colorRules)
  disabled: {backgroundColor: c.disabledBg, borderWidth: 1.5, borderColor: c.line, boxShadow: 'none'},
  inner: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, flexShrink: 1},
  label: {textAlign: 'center', flexShrink: 1},
  // align start: 본문 글과 왼쪽 끝을 맞춘다(글자 링크 좌우 여백 8 을 빼서 제목·안내 줄과 같은 선)
  baseStart: {alignItems: 'flex-start', paddingHorizontal: 0},
  innerStart: {justifyContent: 'flex-start'},
  labelStart: {textAlign: 'left'},
  underline: {textDecorationLine: 'underline'},
  reason: {textAlign: 'center', marginBottom: 8},
});
