// B안 Phase B3-2 + v5.1 3D 촉각 승격: 어르신 1탭 15초 음성 답장 88dp 3D 촉각 테라코타(#9B3215) 녹음 버튼 + 실시간 16바 파형.
// - 토스 시니어 5대 오인지 ③ 준수: 손가락 누르기 가이드 모션 금지, 정적 88dp 면+3D 립 버튼.
// - WCAG AAA 7:1+ (onAction on warmTerracotta 7.34:1 / warmTerracottaLip).
// - ui/ 레이어 규칙 준수(copy·features·app import 금지).
import React from 'react';
import {Pressable, StyleSheet, Text as RNText, View} from 'react-native';
import Svg, {Rect} from 'react-native-svg';
import {useAudience} from './ds';
import {ds, roleMark, roleText} from './ds/roles';
import {keepAllChildren, koreanTextProps} from './koreanText';
import {useReduceMotion} from './motion';

const LIVE_WAVE_BARS = [10, 18, 28, 22, 32, 16, 26, 34, 20, 30, 14, 28, 24, 32, 18, 12] as const;

export type VoiceRecordButtonProps = {
  mode: 'ready' | 'recording';
  label: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  /** 녹음 경과(ms) — 16바 파형 진행 강조에 사용 */
  elapsedMs?: number;
  onPress: () => void;
  testID?: string;
};

export function VoiceRecordButton({
  mode,
  label,
  accessibilityLabel,
  disabled = false,
  elapsedMs = 0,
  onPress,
  testID = 'voice-record-button',
}: VoiceRecordButtonProps) {
  const audience = useAudience();
  const reduceMotion = useReduceMotion();
  const recording = mode === 'recording';
  const text = roleText('buttonPrimary', audience, disabled ? 'disabled' : 'onAction');
  const activeStep = recording && !reduceMotion ? Math.floor(elapsedMs / 250) % LIVE_WAVE_BARS.length : 0;

  return (
    <View style={styles.outer}>
      {recording ? (
        <View style={styles.waveBox} testID={`${testID}-wave`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width="100%" height={38} viewBox="0 0 192 38" preserveAspectRatio="xMidYMid meet">
            {LIVE_WAVE_BARS.map((h, i) => {
              const pulse = reduceMotion ? h : Math.max(8, Math.min(34, h + (((i + activeStep) % 3) - 1) * 5));
              const y = (38 - pulse) / 2;
              return (
                <Rect
                  key={i}
                  x={i * 12 + 3}
                  y={y}
                  width={6}
                  height={pulse}
                  rx={3}
                  fill={i % 2 === 0 ? ds.color.warmTerracotta : ds.color.actionBlue}
                />
              );
            })}
          </Svg>
        </View>
      ) : null}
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
          pressed && !disabled ? [styles.pressed, !reduceMotion ? styles.sink : null] : null,
          disabled ? styles.disabled : null,
        ]}>
        {!disabled ? <View pointerEvents="none" style={styles.specular} /> : null}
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
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    alignSelf: 'stretch',
    gap: 10,
  },
  waveBox: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.warmTerracottaSoft,
    borderRadius: ds.radius.sheet,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  base: {
    alignSelf: 'stretch',
    minHeight: 88,
    minWidth: 88,
    borderRadius: 24,
    borderBottomWidth: ds.tactile.buttonLip.elder,
    paddingHorizontal: 24,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: ds.tactile.surfaceElevation.e2,
    overflow: 'hidden',
  },
  specular: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    borderTopWidth: 1,
    borderTopColor: ds.tactile.specularTop,
  },
  ready: {
    backgroundColor: ds.color.warmTerracotta,
    borderBottomColor: ds.color.warmTerracottaLip,
  },
  recording: {
    backgroundColor: ds.color.warmTerracottaLip,
    borderWidth: 3,
    borderBottomWidth: ds.tactile.buttonLip.elder,
    borderColor: ds.color.warmTerracottaSoft,
    borderBottomColor: ds.color.woodLip,
  },
  pressed: {
    backgroundColor: ds.color.warmTerracottaLip,
    borderBottomWidth: 2,
  },
  sink: {
    transform: [{translateY: 3}],
  },
  disabled: {
    backgroundColor: ds.color.disabledBg,
    borderWidth: 1.5,
    borderBottomWidth: 1.5,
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
    width: 20,
    height: 20,
    backgroundColor: ds.color.onAction,
  },
  dotCircle: {
    borderRadius: 10,
  },
  dotSquare: {
    borderRadius: 4,
  },
  dotDisabled: {
    backgroundColor: ds.color.disabledInk,
  },
  label: {
    textAlign: 'center',
    flexShrink: 1,
  },
});
