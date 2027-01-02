/**
 * 가화만사성 v5.0 실시간 재생 싱크 12바 따뜻한 먹/황토 보이스 파형 (VoiceWaveform12Bar).
 * - 재생 상태(isPlaying)와 진행률(progress: 0..1)에 맞춰 12개 막대가 숨 쉬듯 부드럽게 일렁인다.
 * - 정지 시 잔잔한 휴식 높이(8..14dp)로 자연스럽게 복귀해 어르신 눈에 편안한 여운을 남긴다.
 * - GHDS 한지·먹빛·황토·매화적갈 토큰만 사용(외부 라이브러리 0건).
 */
import React, {useEffect, useMemo, useState} from 'react';
import {AccessibilityInfo, StyleSheet, View} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {GHDS_COLORS} from '../../design-system';
import {
  WAVEFORM_BAR_COUNT,
  computeIdleBreathingBars,
  computeTargetWaveformBars,
  quantizeToCalmStep,
} from '../motion/voiceWaveformPhysics';

export const VOICE_WAVEFORM_BAR_COUNT = WAVEFORM_BAR_COUNT;
export const VOICE_WAVEFORM_MAX_BAR_HEIGHT = 36 as const;

const RESTING_WEIGHTS = [0.24, 0.3, 0.36, 0.28, 0.38, 0.34, 0.36, 0.3, 0.34, 0.28, 0.3, 0.24] as const;
const ENVELOPE_WEIGHTS = [0.46, 0.7, 0.88, 0.76, 1.0, 0.92, 0.96, 0.82, 0.86, 0.68, 0.72, 0.48] as const;

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
}

/**
 * 12바 파형 막대 높이(dp) 결정적 계산기 (`voiceWaveformPhysics` 실연동).
 * - 정지(isPlaying=false): 8..14dp 잔잔한 휴식 곡선
 * - 재생(isPlaying=true): progress(0..1) 위상에 따라 12개 바가 호흡하듯 실시간 변화 (최대 36dp)
 * - reduceMotion=true 시 잔잔한 단계형 스텝 게이지로 양자화해 어르신 눈부심/깜빡임 0% 보장.
 */
export function computeWaveform12BarHeights(
  isPlaying: boolean,
  progress: number = 0,
  maxBarHeight: number = VOICE_WAVEFORM_MAX_BAR_HEIGHT,
  reduceMotion: boolean = false,
): number[] {
  const safeMax = Math.max(16, Math.round(maxBarHeight));
  const clampedProgress = clampUnit(progress);

  if (reduceMotion) {
    const unitBars = isPlaying
      ? computeTargetWaveformBars(
          Math.max(0.25, 0.4 + clampedProgress * 0.5),
          clampedProgress * 3600,
          true,
        )
      : computeIdleBreathingBars(0, true);
    return unitBars.map(unit => {
      const stepped = quantizeToCalmStep(unit);
      return Math.max(8, Math.min(safeMax, Math.round(stepped * safeMax)));
    });
  }

  return Array.from({length: VOICE_WAVEFORM_BAR_COUNT}, (_, idx) => {
    if (!isPlaying) {
      const restWeight = RESTING_WEIGHTS[idx] ?? 0.28;
      return Math.max(8, Math.round(restWeight * safeMax));
    }
    const envelope = ENVELOPE_WEIGHTS[idx] ?? 0.7;
    const primaryWave = Math.sin(idx * 0.85 + clampedProgress * Math.PI * 6);
    const overtone = Math.cos(idx * 1.4 - clampedProgress * Math.PI * 4) * 0.35;
    const energy = 0.56 + 0.44 * ((primaryWave + overtone + 1.35) / 2.7);
    const computed = Math.round(envelope * energy * safeMax);
    return Math.max(12, Math.min(safeMax, computed));
  });
}

interface WaveformBarProps {
  readonly index: number;
  readonly targetHeight: number;
  readonly barWidth: number;
  readonly color: string;
  readonly isPlaying: boolean;
  readonly reduceMotion: boolean;
}

function AnimatedWaveformBar({
  index,
  targetHeight,
  barWidth,
  color,
  isPlaying,
  reduceMotion,
}: WaveformBarProps) {
  const barHeight = useSharedValue(targetHeight);
  const breathScale = useSharedValue(1);

  useEffect(() => {
    barHeight.value = withTiming(targetHeight, {
      duration: reduceMotion ? 160 : isPlaying ? 180 : 280,
      easing: Easing.out(Easing.cubic),
    });
  }, [barHeight, isPlaying, reduceMotion, targetHeight]);

  useEffect(() => {
    if (isPlaying && !reduceMotion) {
      const staggerMs = (index % 4) * 70;
      const peak = index % 2 === 0 ? 1.14 : 1.09;
      const trough = index % 3 === 0 ? 0.82 : 0.88;
      breathScale.value = withDelay(
        staggerMs,
        withRepeat(
          withSequence(
            withTiming(peak, {duration: 340, easing: Easing.inOut(Easing.ease)}),
            withTiming(trough, {duration: 340, easing: Easing.inOut(Easing.ease)}),
          ),
          -1,
          true,
        ),
      );
    } else {
      breathScale.value = withTiming(1, {duration: 220, easing: Easing.out(Easing.ease)});
    }
  }, [breathScale, index, isPlaying, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    height: barHeight.value,
    transform: [{scaleY: breathScale.value}],
  }));

  return (
    <Animated.View
      testID={`voice-waveform-bar-${index}`}
      style={[
        styles.bar,
        {
          width: barWidth,
          borderRadius: barWidth / 2,
          backgroundColor: color,
        },
        animatedStyle,
      ]}
    />
  );
}

export interface VoiceWaveform12BarProps {
  readonly isPlaying: boolean;
  readonly progress?: number;
  readonly mode?: 'idle' | 'recording' | 'playing';
  readonly width?: number;
  readonly height?: number;
  readonly maxBarHeight?: number;
  readonly testID?: string;
}

export function VoiceWaveform12Bar({
  isPlaying,
  progress = 0,
  mode,
  width = 236,
  height = 44,
  maxBarHeight = VOICE_WAVEFORM_MAX_BAR_HEIGHT,
  testID = 'voice-waveform-12bar',
}: VoiceWaveform12BarProps) {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(enabled => {
        if (active) {
          setReduceMotion(Boolean(enabled));
        }
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', enabled => {
      if (active) {
        setReduceMotion(Boolean(enabled));
      }
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  const effectiveMode = mode ?? (isPlaying ? 'playing' : 'idle');
  const clampedProgress = clampUnit(progress);
  const effectiveMaxH = Math.min(height - 4, maxBarHeight);
  const heights = useMemo(
    () =>
      computeWaveform12BarHeights(
        isPlaying,
        clampedProgress,
        effectiveMaxH,
        reduceMotion,
      ),
    [clampedProgress, effectiveMaxH, isPlaying, reduceMotion],
  );

  const gap = 6;
  const barWidth = Math.max(
    7,
    Math.floor((width - gap * (VOICE_WAVEFORM_BAR_COUNT - 1)) / VOICE_WAVEFORM_BAR_COUNT),
  );
  const activeCursor = isPlaying
    ? Math.max(1, Math.ceil(clampedProgress * VOICE_WAVEFORM_BAR_COUNT))
    : 0;
  const accessibilityLabel =
    effectiveMode === 'recording'
      ? '목소리를 녹음하는 12바 파형'
      : isPlaying
        ? '목소리가 재생되는 12바 파형'
        : '음성 대기 12바 파형';

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityState={{busy: isPlaying}}
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(clampedProgress * 100),
      }}
      accessibilityLabel={accessibilityLabel}
      style={[styles.container, {height}]}>
      <View style={[styles.barRow, {gap}]}>
        {heights.map((h, idx) => {
          const isPassed = isPlaying && idx < activeCursor;
          const color = isPlaying
            ? effectiveMode === 'recording'
              ? isPassed
                ? idx % 2 === 0
                  ? GHDS_COLORS.hanji.accentPrimary
                  : GHDS_COLORS.hanji.voiceAmberCore
                : GHDS_COLORS.hanji.voiceAmberEmphasis
              : isPassed
                ? idx % 3 === 0
                  ? GHDS_COLORS.hanji.textPrimary
                  : idx % 2 === 0
                    ? GHDS_COLORS.hanji.accentPrimary
                    : GHDS_COLORS.hanji.voiceAmberCore
                : idx % 2 === 0
                  ? GHDS_COLORS.hanji.voiceAmberEmphasis
                  : GHDS_COLORS.hanji.inkTrack
            : idx % 2 === 0
              ? GHDS_COLORS.hanji.hanjiPetal
              : GHDS_COLORS.hanji.inkTrack;
          return (
            <AnimatedWaveformBar
              key={`wf-bar-${idx}`}
              index={idx}
              targetHeight={h}
              barWidth={barWidth}
              color={color}
              isPlaying={isPlaying}
              reduceMotion={reduceMotion}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    minHeight: 8,
  },
});
