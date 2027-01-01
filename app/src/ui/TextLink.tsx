import React from 'react';
import {Pressable, StyleSheet, Text} from 'react-native';
import {color, FONT_SCALE_MAX, size} from './tokens';
import {Icon, IconName} from './assets/icons';
import {keepAllChildren, koreanTextProps} from './koreanText';

// 하단 고정 영역 안의 보조 링크(주 버튼 위). 글자 20, 터치 높이 48(자녀 화면 기준).
// 공용으로 올림(AU-04 N1 이 쓰려고, 계획 AU-10 'TextLink → ui'의 첫 단계). features/link/TextLink 는 이 파일을 다시 내보낸다.
export function TextLink({
  label,
  onPress,
  disabled,
  touch,
  icon,
  noUnderline = false,
  pressRef,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  touch?: number; // 터치 높이(기본 48, 어르신 화면 64)
  icon?: IconName;
  noUnderline?: boolean;
  pressRef?: React.Ref<React.ComponentRef<typeof Pressable>>; // 돌아왔을 때 포커스를 돌려줄 때(D-10)
}) {
  return (
    <Pressable
      ref={pressRef}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled: !!disabled}}
      disabled={disabled}
      onPress={onPress}
      style={[styles.link, touch ? {minHeight: touch} : null]}>
      {icon ? <Icon name={icon} size={28} color={color.ink} /> : null}
      <Text
        {...koreanTextProps}
        maxFontSizeMultiplier={FONT_SCALE_MAX}
        style={[styles.text, noUnderline ? styles.plain : null, disabled ? styles.off : null]}>
        {keepAllChildren(label)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {minHeight: size.childTouchMin, flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center'},
  text: {fontSize: 20, color: color.ink, textDecorationLine: 'underline', fontWeight: 'bold'},
  plain: {textDecorationLine: 'none'},
  off: {color: color.disabledInk, textDecorationLine: 'none'},
});
