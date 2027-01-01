import React, {useEffect} from 'react';
import {Platform, Pressable, StyleSheet, Text, View, type ViewStyle} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {PauseInk, PlayInk} from '../../components/icons/HybridEditorialIcons';
import {GHDS_COLORS} from '../../design-system';
import {hybridFontStyle} from '../../theme/typography';
import {hapticKeyTap} from '../haptic';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useReduceMotion} from '../motion';
import {VoiceWaveformBars} from './VoiceWaveformBars';

export interface V4AudioPlayerBarProps {
  readonly playing: boolean;
  readonly durationLabel: string;
  readonly slowClarity: boolean;
  readonly extraLargeFont?: boolean;
  readonly onTogglePlay: () => void;
  readonly onToggleClarity: () => void;
  readonly reduceMotionOverride?: boolean;
  readonly testID?: string;
}

const COTTON_SURFACE = '#FCF9F3';
const TERRACOTTA = '#762A18';
const LINEN_OFF = '#EBE2D5';
const CHARCOAL_INK = '#1D1814';
const META_INK = '#534940';
const LIGHT_RIM = 'rgba(29, 24, 20, 0.08)';
const DARK_RIM = 'rgba(255, 250, 244, 0.22)';
const SPRING_PRESS = {damping: 18, stiffness: 320} as const;

/**
 * 가화만사성 v4 — 어르신 거실 액자 독립 오디오 플레이어 바.
 * - 기존 갈색 소시지 버튼 안에 하얀 0.85x 알약을 껴넣던 기형적 구조를 전면 철거.
 * - 코튼 한지(#FCF9F3) 스쿼클(radius 18, 1px 림, 소프트 그림자) 바 내부에
 *   좌측 테라코타(#762A18) 재생 스쿼클 버튼 + 중앙 60fps Reanimated 유기적 음성 파형·상태·tabular-nums 시간 +
 *   우측 독립 분리된 `0.85x 또렷` 토글 버튼(AAA >= 7.0:1, OLED 탁상 액자 양방향 동기화)을 배치한다.
 */
export function V4AudioPlayerBar({
  playing,
  durationLabel,
  slowClarity,
  extraLargeFont = false,
  onTogglePlay,
  onToggleClarity,
  reduceMotionOverride,
  testID = 'audio-player-bar',
}: V4AudioPlayerBarProps) {
  const systemReduce = useReduceMotion();
  const effectiveReduce = reduceMotionOverride ?? systemReduce;
  const playScale = useSharedValue(1);
  const clarityScale = useSharedValue(1);

  useEffect(() => {
    if (effectiveReduce) {
      playScale.value = 1;
      clarityScale.value = 1;
    }
  }, [clarityScale, effectiveReduce, playScale]);

  const playAnimStyle = useAnimatedStyle(() => ({
    transform: [{scale: playScale.value}],
  }));
  const clarityAnimStyle = useAnimatedStyle(() => ({
    transform: [{scale: clarityScale.value}],
  }));

  const statusText = playing ? '재생 중' : '목소리 듣기';
  const playA11y = playing
    ? `잠시 멈추기 ${durationLabel}`
    : `목소리 듣기 ${durationLabel}`;

  return (
    <View
      testID={testID}
      style={[
        styles.bar,
        extraLargeFont ? styles.barExtraLarge : null,
      ]}>
      <Pressable
        testID="living-frame-listen-btn"
        accessibilityRole="button"
        accessibilityLabel={playA11y}
        accessibilityState={{selected: playing}}
        onPressIn={() => {
          hapticKeyTap();
          if (!effectiveReduce) {
            playScale.value = withSpring(0.96, SPRING_PRESS);
          }
        }}
        onPressOut={() => {
          if (!effectiveReduce) {
            playScale.value = withSpring(1, SPRING_PRESS);
          } else {
            playScale.value = 1;
          }
        }}
        onPress={onTogglePlay}
        style={({pressed}) => [styles.playArea, pressed ? styles.pressed : null]}>
        <Animated.View style={[styles.playTile, playAnimStyle]}>
          {playing ? (
            <PauseInk size={22} color={COTTON_SURFACE} weight="fill" />
          ) : (
            <PlayInk size={22} color={COTTON_SURFACE} weight="fill" />
          )}
        </Animated.View>

        <View style={styles.centerCol}>
          <View style={styles.topStatusRow}>
            <Text
              {...koreanTextProps}
              maxFontSizeMultiplier={2.0}
              style={styles.statusLabel}>
              {keepAllChildren(
                extraLargeFont ? `${statusText}\n${durationLabel}` : statusText,
              )}
            </Text>
            {!extraLargeFont ? (
              <Text
                {...koreanTextProps}
                testID="audio-player-duration"
                maxFontSizeMultiplier={1.5}
                style={styles.durationText}>
                {durationLabel}
              </Text>
            ) : null}
          </View>
          <View style={styles.waveRow}>
            <VoiceWaveformBars
              testID="audio-player-waveform"
              active={playing}
              slowClarity={slowClarity}
              barCount={7}
              maxHeight={18}
              tone="terracotta"
              reduceMotionOverride={reduceMotionOverride}
            />
            {slowClarity ? (
              <Text
                {...koreanTextProps}
                maxFontSizeMultiplier={1.5}
                style={styles.clarityHint}>
                {keepAllChildren('천천히 또렷하게')}
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>

      <View style={styles.divider} accessible={false} />

      <Animated.View style={clarityAnimStyle}>
        <Pressable
          testID="living-frame-clarity-toggle"
          accessibilityRole="button"
          accessibilityState={{selected: slowClarity}}
          accessibilityLabel={
            slowClarity ? '0.85x 또렷 듣기 켜짐' : '0.85x 또렷 듣기'
          }
          onPressIn={() => {
            hapticKeyTap();
            if (!effectiveReduce) {
              clarityScale.value = withSpring(0.96, SPRING_PRESS);
            }
          }}
          onPressOut={() => {
            if (!effectiveReduce) {
              clarityScale.value = withSpring(1, SPRING_PRESS);
            } else {
              clarityScale.value = 1;
            }
          }}
          onPress={onToggleClarity}
          style={({pressed}) => [
            styles.clarityBtn,
            slowClarity ? styles.clarityBtnOn : styles.clarityBtnOff,
            pressed ? styles.pressed : null,
          ]}>
          <Text
            {...koreanTextProps}
            maxFontSizeMultiplier={1.6}
            style={[
              styles.clarityRate,
              slowClarity ? styles.clarityTextOn : styles.clarityTextOff,
            ]}>
            0.85x
          </Text>
          <Text
            {...koreanTextProps}
            maxFontSizeMultiplier={1.5}
            style={[
              styles.claritySub,
              slowClarity ? styles.claritySubOn : styles.claritySubOff,
            ]}>
            {keepAllChildren('또렷')}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COTTON_SURFACE,
    borderRadius: 18,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 10,
    ...(Platform.OS === 'web'
      ? ({boxShadow: '0px 4px 14px rgba(29, 24, 20, 0.08)'} as ViewStyle)
      : {
          shadowColor: CHARCOAL_INK,
          shadowOpacity: 0.08,
          shadowRadius: 12,
          shadowOffset: {width: 0, height: 4},
          elevation: 2,
        }),
  },
  barExtraLarge: {
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    borderRadius: 16,
    paddingVertical: 12,
  },
  playArea: {
    flex: 1,
    minWidth: 170,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playTile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderCurve: 'continuous' as const,
    backgroundColor: TERRACOTTA,
    borderWidth: 1,
    borderColor: DARK_RIM,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...(Platform.OS === 'web'
      ? ({boxShadow: '0px 3px 10px rgba(118, 42, 24, 0.18)'} as ViewStyle)
      : {
          shadowColor: TERRACOTTA,
          shadowOpacity: 0.18,
          shadowRadius: 8,
          shadowOffset: {width: 0, height: 3},
          elevation: 2,
        }),
  },
  centerCol: {
    flex: 1,
    gap: 4,
    minWidth: 100,
  },
  topStatusRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusLabel: {
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.4,
    color: CHARCOAL_INK,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    ...hybridFontStyle('sansSemiBold'),
  },
  durationText: {
    fontSize: 14.5,
    lineHeight: 19,
    letterSpacing: -0.18,
    color: META_INK,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansSemiBold'),
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clarityHint: {
    fontSize: 12.5,
    lineHeight: 17,
    letterSpacing: -0.14,
    color: GHDS_COLORS.hanji.textAccent,
    ...hybridFontStyle('sansSemiBold'),
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 36,
    backgroundColor: 'rgba(29, 24, 20, 0.10)',
  },
  clarityBtn: {
    minWidth: 68,
    minHeight: 48,
    borderRadius: 12,
    borderCurve: 'continuous' as const,
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  clarityBtnOn: {
    backgroundColor: TERRACOTTA,
    borderWidth: 1,
    borderColor: DARK_RIM,
  },
  clarityBtnOff: {
    backgroundColor: LINEN_OFF,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
  },
  clarityRate: {
    fontSize: 14.5,
    lineHeight: 18,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansBold'),
  },
  claritySub: {
    fontSize: 11.5,
    lineHeight: 14,
    letterSpacing: -0.12,
    ...hybridFontStyle('sansSemiBold'),
  },
  clarityTextOn: {
    color: COTTON_SURFACE,
  },
  clarityTextOff: {
    color: CHARCOAL_INK,
  },
  claritySubOn: {
    color: COTTON_SURFACE,
  },
  claritySubOff: {
    color: META_INK,
  },
  pressed: {
    opacity: 0.88,
  },
});
