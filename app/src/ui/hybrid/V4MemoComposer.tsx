import React, {useEffect} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {VoiceMic} from '../../components/icons/HybridEditorialIcons';
import {hybridFontStyle} from '../../theme/typography';
import {hapticKeyTap} from '../haptic';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useReduceMotion} from '../motion';

export interface V4MemoComposerProps {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly voiceAttached: boolean;
  readonly recordingMemo: boolean;
  readonly onToggleVoice: () => void;
  readonly testID?: string;
}

const COTTON_BG = '#FCF9F3';
const TERRACOTTA = '#762A18';
const TERRACOTTA_SOFT_BG = '#F3E6DF';
const TERRACOTTA_SOFT_RIM = 'rgba(118, 42, 24, 0.26)';
const LINEN = '#EFE7DC';
const CHARCOAL = '#1D1814';
const META = '#534940';
const CARD_RIM = '#E6DDD0';
const LIGHT_RIM = 'rgba(29, 24, 20, 0.08)';
const MAX_MEMO_CHARS = 80;
const SPRING_PRESS = {damping: 18, stiffness: 320} as const;

/**
 * 가화만사성 v4.1 — 자녀 홈 인라인 컴포저 카드 (#FCF9F3 플랫 스쿼클 radius 16, 1px 림, elevation 0).
 * - 중복 사진첩 아이콘 제거 (상단 `사진첩 열기` 단일 진입점).
 * - 좌측 슬림 34dp 소프트 틴트 `10초 목소리` 토글 · 우측 `tabular-nums` 글자수 카운터(`N/80자`).
 */
export function V4MemoComposer({
  value,
  onChangeText,
  voiceAttached,
  recordingMemo,
  onToggleVoice,
  testID = 'child-home-composer',
}: V4MemoComposerProps) {
  const reduceMotion = useReduceMotion();
  const voiceScale = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      voiceScale.value = 1;
    }
  }, [reduceMotion, voiceScale]);

  const voiceAnim = useAnimatedStyle(() => ({
    transform: [{scale: voiceScale.value}],
  }));

  const voiceActive = voiceAttached || recordingMemo;
  const voiceLabel = recordingMemo
    ? '녹음 마침'
    : voiceAttached
      ? '10초 목소리 · 켜짐'
      : '10초 목소리 · 꺼짐';
  const charCount = value.trim().length;

  return (
    <View testID={testID} style={styles.card}>
      <TextInput
        testID="child-home-memo-input"
        value={value}
        onChangeText={onChangeText}
        multiline
        maxLength={MAX_MEMO_CHARS}
        maxFontSizeMultiplier={1.5}
        accessibilityLabel="엄마 액자 한 줄 메모"
        placeholder="어머니께 전할 한 줄 인사를 적어 보세요"
        placeholderTextColor="rgba(83, 73, 64, 0.56)"
        style={styles.input}
      />

      <View style={styles.toolbarDivider} accessible={false} />

      <View testID="child-home-composer-toolbar" style={styles.toolbar}>
        <View style={styles.toolbarLeft}>
          <Animated.View style={voiceAnim}>
            <Pressable
              testID="child-home-voice-toolbar-btn"
              accessibilityRole="button"
              accessibilityLabel={voiceLabel}
              accessibilityState={{selected: voiceActive}}
              hitSlop={{top: 7, bottom: 7, left: 4, right: 4}}
              onPressIn={() => {
                hapticKeyTap();
                if (!reduceMotion) {
                  voiceScale.value = withSpring(0.97, SPRING_PRESS);
                }
              }}
              onPressOut={() => {
                if (!reduceMotion) {
                  voiceScale.value = withSpring(1, SPRING_PRESS);
                } else {
                  voiceScale.value = 1;
                }
              }}
              onPress={onToggleVoice}
              style={({pressed}) => [
                styles.toolBtn,
                voiceActive ? styles.voiceBtnOn : styles.voiceBtnOff,
                pressed ? styles.pressed : null,
              ]}>
              <VoiceMic
                size={15}
                color={voiceActive ? TERRACOTTA : CHARCOAL}
                weight={voiceActive ? 'fill' : 'regular'}
              />
              <Text
                {...koreanTextProps}
                maxFontSizeMultiplier={1.4}
                style={[styles.toolLabel, voiceActive ? styles.toolLabelOn : styles.toolLabelOff]}>
                {keepAllChildren(voiceLabel)}
              </Text>
            </Pressable>
          </Animated.View>
        </View>

        <Text
          {...koreanTextProps}
          testID="child-home-memo-count"
          maxFontSizeMultiplier={1.4}
          style={styles.countText}>
          {`${charCount}/${MAX_MEMO_CHARS}자`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COTTON_BG,
    borderRadius: 16,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: CARD_RIM,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
    elevation: 0,
  },
  input: {
    minHeight: 44,
    fontSize: 15.5,
    lineHeight: 22.5,
    letterSpacing: -0.2,
    color: CHARCOAL,
    paddingVertical: 2,
    paddingHorizontal: 0,
    textAlignVertical: 'top',
    ...hybridFontStyle('sansMedium'),
  },
  toolbarDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
    backgroundColor: LIGHT_RIM,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  toolbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  toolBtn: {
    minHeight: 34,
    borderRadius: 10,
    borderCurve: 'continuous' as const,
    paddingHorizontal: 11,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    elevation: 0,
  },
  voiceBtnOn: {
    backgroundColor: TERRACOTTA_SOFT_BG,
    borderWidth: 1,
    borderColor: TERRACOTTA_SOFT_RIM,
  },
  voiceBtnOff: {
    backgroundColor: LINEN,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
  },
  toolLabel: {
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: -0.18,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansSemiBold'),
  },
  toolLabelOn: {
    color: TERRACOTTA,
  },
  toolLabelOff: {
    color: CHARCOAL,
  },
  countText: {
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: -0.1,
    color: META,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansMedium'),
  },
  pressed: {
    opacity: 0.85,
  },
});
