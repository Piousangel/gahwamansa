import React, {useEffect} from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {CameraInk, VoiceMic} from '../../components/icons/HybridEditorialIcons';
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
  readonly onPickPhoto: () => void;
  readonly testID?: string;
}

const COTTON_BG = '#FCF9F3';
const TERRACOTTA = '#762A18';
const LINEN = '#EBE2D5';
const CHARCOAL = '#1D1814';
const META = '#534940';
const LIGHT_RIM = 'rgba(29, 24, 20, 0.08)';
const DARK_RIM = 'rgba(255, 250, 244, 0.22)';
const SPRING_PRESS = {damping: 18, stiffness: 320} as const;

/**
 * 가화만사성 v4 — 자녀 홈 인라인 컴포저 카드 (#FCF9F3 스쿼클 radius 18, 1px 림).
 * - 기존 퀵 칩 사이에 섞여 있던 `10초 목소리`를 컴포저 내부 하단 인라인 툴바로 승격 분리.
 * - 좌측 `10초 목소리` 토글(Phosphor Microphone fill/regular + 켜짐/꺼짐) · `사진첩`(ImageSquare) · 우측 글자수 인디케이터.
 */
export function V4MemoComposer({
  value,
  onChangeText,
  voiceAttached,
  recordingMemo,
  onToggleVoice,
  onPickPhoto,
  testID = 'child-home-composer',
}: V4MemoComposerProps) {
  const reduceMotion = useReduceMotion();
  const voiceScale = useSharedValue(1);
  const photoScale = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      voiceScale.value = 1;
      photoScale.value = 1;
    }
  }, [photoScale, reduceMotion, voiceScale]);

  const voiceAnim = useAnimatedStyle(() => ({
    transform: [{scale: voiceScale.value}],
  }));
  const photoAnim = useAnimatedStyle(() => ({
    transform: [{scale: photoScale.value}],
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
              hitSlop={{top: 5, bottom: 5, left: 4, right: 4}}
              onPressIn={() => {
                hapticKeyTap();
                if (!reduceMotion) {
                  voiceScale.value = withSpring(0.96, SPRING_PRESS);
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
                size={16}
                color={voiceActive ? COTTON_BG : CHARCOAL}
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

          <Animated.View style={photoAnim}>
            <Pressable
              testID="child-home-toolbar-photo-btn"
              accessibilityRole="button"
              accessibilityLabel="사진첩에서 고르기"
              hitSlop={{top: 5, bottom: 5, left: 4, right: 4}}
              onPressIn={() => {
                hapticKeyTap();
                if (!reduceMotion) {
                  photoScale.value = withSpring(0.96, SPRING_PRESS);
                }
              }}
              onPressOut={() => {
                if (!reduceMotion) {
                  photoScale.value = withSpring(1, SPRING_PRESS);
                } else {
                  photoScale.value = 1;
                }
              }}
              onPress={onPickPhoto}
              style={({pressed}) => [styles.iconOnlyBtn, pressed ? styles.pressed : null]}>
              <CameraInk size={18} color={CHARCOAL} weight="duotone" />
            </Pressable>
          </Animated.View>
        </View>

        <Text
          {...koreanTextProps}
          testID="child-home-memo-count"
          maxFontSizeMultiplier={1.4}
          style={styles.countText}>
          {charCount > 0 ? `${charCount}자` : '준비됨'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COTTON_BG,
    borderRadius: 18,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
    ...(Platform.OS === 'web'
      ? ({boxShadow: '0px 3px 10px rgba(29, 24, 20, 0.06)'} as ViewStyle)
      : {
          shadowColor: CHARCOAL,
          shadowOpacity: 0.06,
          shadowRadius: 10,
          shadowOffset: {width: 0, height: 3},
          elevation: 2,
        }),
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
    backgroundColor: 'rgba(29, 24, 20, 0.08)',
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
    minHeight: 36,
    borderRadius: 11,
    borderCurve: 'continuous' as const,
    paddingHorizontal: 11,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  voiceBtnOn: {
    backgroundColor: TERRACOTTA,
    borderWidth: 1,
    borderColor: DARK_RIM,
  },
  voiceBtnOff: {
    backgroundColor: LINEN,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
  },
  iconOnlyBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderCurve: 'continuous' as const,
    backgroundColor: LINEN,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolLabel: {
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: -0.18,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansSemiBold'),
  },
  toolLabelOn: {
    color: COTTON_BG,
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
