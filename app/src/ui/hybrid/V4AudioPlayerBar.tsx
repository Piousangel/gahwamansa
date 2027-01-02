import React, {useEffect} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {PauseInk, PlayInk} from '../../components/icons/HybridEditorialIcons';
import {hybridFontStyle} from '../../theme/typography';
import {triggerTactileHaptic} from '../tactile/tactileHaptics';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useReduceMotion} from '../motion';
import {VoiceWaveformBars} from './VoiceWaveformBars';

export interface V4AudioPlayerBarProps {
  readonly playing: boolean;
  readonly durationSec: number;
  readonly elapsedSec?: number;
  readonly durationLabel: string;
  readonly elapsedLabel?: string;
  readonly slowClarity: boolean;
  readonly transcript?: string;
  readonly extraLargeFont?: boolean;
  readonly onTogglePlay: () => void;
  readonly onToggleClarity: () => void;
  readonly reduceMotionOverride?: boolean;
  readonly testID?: string;
}

const COTTON_SURFACE = '#FCF9F3';
const TERRACOTTA = '#762A18';
const TERRACOTTA_TINT = '#F3E6DF';
const LINEN_OFF = '#EFE7DC';
const CHARCOAL_INK = '#1D1814';
const META_INK = '#534940';
const BAR_RIM = '#E6DDD0';
const SPRING_PRESS = {damping: 20, stiffness: 340} as const;

/**
 * 가화만사성 v4.1 — 어르신 거실 액자 인라인 독립 오디오 플레이어 바 (P0-1 · P0-2 · P0-6).
 * - 재생 시 제자리에서 Play ↔ Pause 전환 (레이아웃 점프·일시정지 버튼 소멸·하단 액션 증발 0건).
 * - 중앙 전체 폭 24바 유기적 파형 스크러버 + `0:06 / 0:18` tabular-nums 타이머 + 하단 컴팩트 2줄 자막 슬롯.
 * - Android Material-2 회색 elevation 0 (플랫 #FCF9F3 + 1px #E6DDD0 림 + 플랫 테라코타 Play/Pause).
 */
export function V4AudioPlayerBar({
  playing,
  durationSec,
  elapsedSec = 0,
  durationLabel,
  elapsedLabel,
  slowClarity,
  transcript,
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
  const timerText =
    playing && elapsedLabel ? `${elapsedLabel} / ${durationLabel}` : durationLabel;
  const progressRatio =
    playing && durationSec > 0
      ? Math.max(0.22, Math.min(1, elapsedSec / durationSec))
      : 0;
  const playA11y = playing
    ? slowClarity
      ? `0.85x 또렷 목소리 멈추기 ${timerText}`
      : `목소리 멈추기 ${timerText}`
    : `목소리 듣기 ${durationLabel}`;

  const clarityNode = (
    <Animated.View style={clarityAnimStyle}>
      <Pressable
        testID="living-frame-clarity-toggle"
        accessibilityRole="button"
        accessibilityState={{selected: slowClarity}}
        accessibilityLabel={
          slowClarity ? '0.85x 또렷 듣기 켜짐' : '0.85x 또렷 듣기'
        }
        onPressIn={() => {
          triggerTactileHaptic('tap', {reduceMotion: effectiveReduce});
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
          extraLargeFont ? styles.clarityBtnWide : null,
          slowClarity ? styles.clarityBtnOn : styles.clarityBtnOff,
          pressed ? styles.pressed : null,
        ]}>
        <Text
          {...koreanTextProps}
          maxFontSizeMultiplier={1.5}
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
  );

  const playTriggerNode = (
    <Pressable
      testID="living-frame-listen-btn"
      accessibilityRole="button"
      accessibilityLabel={playA11y}
      accessibilityState={{selected: playing}}
      onPressIn={() => {
        triggerTactileHaptic('tap', {reduceMotion: effectiveReduce});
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
      style={({pressed}) => [
        styles.playArea,
        extraLargeFont ? styles.playAreaCompact : null,
        pressed ? styles.pressed : null,
      ]}>
      <Animated.View style={[styles.playTile, extraLargeFont ? styles.playTileCompact : null, playAnimStyle]}>
        {playing ? (
          <PauseInk size={22} color={COTTON_SURFACE} weight="fill" />
        ) : (
          <PlayInk size={22} color={COTTON_SURFACE} weight="fill" />
        )}
      </Animated.View>

      <View testID="audio-player-center-col" style={styles.centerCol}>
        <View testID="audio-player-status-row" style={styles.topStatusRow}>
          <Text
            {...koreanTextProps}
            testID="audio-player-status"
            numberOfLines={1}
            maxFontSizeMultiplier={extraLargeFont ? 1.35 : 2.0}
            style={[styles.statusLabel, extraLargeFont ? styles.statusLabelCompact : null]}>
            {keepAllChildren(statusText)}
          </Text>
          <Text
            {...koreanTextProps}
            testID="audio-player-duration"
            numberOfLines={1}
            maxFontSizeMultiplier={extraLargeFont ? 1.35 : 1.5}
            style={styles.durationText}>
            {timerText}
          </Text>
        </View>
        {!extraLargeFont ? (
          <VoiceWaveformBars
            testID="audio-player-waveform"
            active={playing}
            slowClarity={slowClarity}
            barCount={24}
            progressRatio={progressRatio}
            maxHeight={18}
            tone="terracotta"
            reduceMotionOverride={reduceMotionOverride}
          />
        ) : null}
      </View>
    </Pressable>
  );

  return (
    <View
      testID={testID}
      style={[styles.barOuter, extraLargeFont ? styles.barExtraLarge : null]}>
      {extraLargeFont ? (
        <View style={styles.xlStack}>
          {playTriggerNode}
          <View style={styles.xlSecondRow}>
            <View style={styles.xlWaveFlex}>
              <VoiceWaveformBars
                testID="audio-player-waveform"
                active={playing}
                slowClarity={slowClarity}
                barCount={24}
                progressRatio={progressRatio}
                maxHeight={18}
                tone="terracotta"
                reduceMotionOverride={reduceMotionOverride}
              />
            </View>
            {clarityNode}
          </View>
        </View>
      ) : (
        <View style={styles.mainRow}>
          {playTriggerNode}
          {clarityNode}
        </View>
      )}

      {playing && transcript ? (
        <View testID="living-frame-playing" style={styles.inlineTranscriptWrap}>
          <View style={styles.inlineHairline} accessible={false} />
          <Text
            {...koreanTextProps}
            testID="audio-player-transcript"
            numberOfLines={2}
            maxFontSizeMultiplier={1.6}
            style={styles.inlineTranscriptText}>
            {keepAllChildren(transcript)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  barOuter: {
    backgroundColor: COTTON_SURFACE,
    borderRadius: 16,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: BAR_RIM,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
    elevation: 0,
  },
  barExtraLarge: {
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  xlStack: {
    gap: 6,
  },
  xlSecondRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  xlWaveFlex: {
    flex: 1,
  },
  playArea: {
    flex: 1,
    minWidth: 170,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playAreaCompact: {
    minHeight: 44,
    gap: 10,
  },
  playTile: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderCurve: 'continuous' as const,
    backgroundColor: TERRACOTTA,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    elevation: 0,
  },
  playTileCompact: {
    width: 44,
    height: 44,
  },
  centerCol: {
    flex: 1,
    gap: 8,
    minWidth: 110,
  },
  topStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  statusLabelCompact: {
    fontSize: 19,
    lineHeight: 24,
  },
  durationText: {
    fontSize: 13.5,
    lineHeight: 18,
    letterSpacing: -0.16,
    color: META_INK,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
    ...hybridFontStyle('sansSemiBold'),
  },
  clarityBtn: {
    minWidth: 62,
    minHeight: 48,
    borderRadius: 12,
    borderCurve: 'continuous' as const,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    elevation: 0,
  },
  clarityBtnWide: {
    minWidth: 84,
    minHeight: 44,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  clarityBtnOn: {
    backgroundColor: TERRACOTTA,
    borderWidth: 0,
  },
  clarityBtnOff: {
    backgroundColor: LINEN_OFF,
    borderWidth: 0,
  },
  clarityRate: {
    fontSize: 14,
    lineHeight: 18,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansBold'),
  },
  claritySub: {
    fontSize: 11,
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
    color: TERRACOTTA_TINT,
  },
  claritySubOff: {
    color: META_INK,
  },
  inlineTranscriptWrap: {
    gap: 8,
  },
  inlineHairline: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
    backgroundColor: BAR_RIM,
  },
  inlineTranscriptText: {
    fontSize: 16,
    lineHeight: 23,
    letterSpacing: -0.22,
    color: '#682312',
    ...hybridFontStyle('sansMedium'),
  },
  pressed: {
    opacity: 0.88,
  },
});
