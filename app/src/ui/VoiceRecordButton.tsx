// B안 Phase B3-2: 어르신 1탭 15초 음성 답장 정적 88dp 녹음/정지 버튼.
// - 토스 시니어 5대 오인지 ③ 준수: 손가락 누르기 가이드 모션 금지, 정적 88dp 면+테두리 버튼.
// - WCAG AAA 7:1+ (onAction on action / actionPressed).
// - ui/ 레이어 규칙 준수(copy·features·app import 금지).
import React from 'react';
import {Pressable, StyleSheet, Text as RNText, View} from 'react-native';
import {useAudience} from './ds';
import {ds, roleMark, roleText} from './ds/roles';
import {keepAllChildren, koreanTextProps} from './koreanText';

export type VoiceRecordButtonProps = {
  mode: 'ready' | 'recording';
  label: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
};

export function VoiceRecordButton({
  mode,
  label,
  accessibilityLabel,
  disabled = false,
  onPress,
  testID = 'voice-record-button',
}: VoiceRecordButtonProps) {
  const audience = useAudience();
  const recording = mode === 'recording';
  const text = roleText('buttonPrimary', audience, disabled ? 'disabled' : 'onAction');

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{disabled, selected: recording}}
      style={({pressed}) => [
        styles.base,
        recording ? styles.recording : styles.ready,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}>
      <View style={styles.inner}>
        <View
          style={[styles.dot, recording ? styles.dotSquare : styles.dotCircle, disabled ? styles.dotDisabled : null]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
        <RNText
          {...koreanTextProps}
          {...roleMark('buttonPrimary')}
          maxFontSizeMultiplier={text.maxFontSizeMultiplier}
          style={[text.style, styles.label]}>
          {keepAllChildren(label)}
        </RNText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'stretch',
    minHeight: 88,
    minWidth: 88,
    borderRadius: ds.radius.sheet,
    paddingHorizontal: 24,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ready: {
    backgroundColor: ds.color.action,
  },
  recording: {
    backgroundColor: ds.color.actionPressed,
    borderWidth: 4,
    borderColor: ds.color.actionSoft,
  },
  pressed: {
    backgroundColor: ds.color.actionPressed,
  },
  disabled: {
    backgroundColor: ds.color.disabledBg,
    borderWidth: 1.5,
    borderColor: ds.color.line,
  },
  inner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 12,
    rowGap: 6,
  },
  dot: {
    width: 18,
    height: 18,
    backgroundColor: ds.color.onAction,
  },
  dotCircle: {
    borderRadius: 9,
  },
  dotSquare: {
    borderRadius: 3,
  },
  dotDisabled: {
    backgroundColor: ds.color.disabledInk,
  },
  label: {
    textAlign: 'center',
    flexShrink: 1,
  },
});
