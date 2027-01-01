import React, {useEffect} from 'react';
import {StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {GHDS_COLORS} from '../../design-system';
import {useReduceMotion} from '../motion';

export const WAVE_BASE_HALF_CYCLE_MS = 420;
export const WAVE_SLOW_CLARITY_RATE = 0.85;
const WAVE_BASE_STAGGER_STEP_MS = 55;

/**
 * 0.85x 또렷 듣기 ON일 때 파형 호흡 주기를 정확히 0.85x 속도(1 / 0.85 배 느린 차분한 리듬)로 동기 감속한다.
 */
export function computeWaveBreathHalfCycleMs(slowClarity: boolean): number {
  return slowClarity
    ? Math.round(WAVE_BASE_HALF_CYCLE_MS / WAVE_SLOW_CLARITY_RATE)
    : WAVE_BASE_HALF_CYCLE_MS;
}

/**
 * 바 인덱스별 위상 시차도 0.85x 또렷 듣기 시 동일 비율로 동기 감속한다.
 */
export function computeWaveStaggerDelayMs(barIndex: number, slowClarity: boolean): number {
  const stepMs = slowClarity
    ? Math.round(WAVE_BASE_STAGGER_STEP_MS / WAVE_SLOW_CLARITY_RATE)
    : WAVE_BASE_STAGGER_STEP_MS;
  return (Math.max(0, barIndex) % 6) * stepMs;
}

export interface VoiceWaveformBarsProps {
  /** 재생·녹음 활성 여부 */
  readonly active?: boolean;
  /** 0.85x 또렷 듣기 시 더 차분한 0.85x 호흡 주기로 자동 연동 */
  readonly slowClarity?: boolean;
  /** 바 개수 (기본 24개 풀폭 스크러버, 7개 중간, 5개 컴팩트) */
  readonly barCount?: 5 | 7 | 24;
  /** 재생 진행률 (0..1) — 좌측 테라코타(#762A18) / 우측 샌드(#DDD3C5) 톤 구분 */
  readonly progressRatio?: number;
  /** 바 최대 높이(dp) */
  readonly maxHeight?: number;
  /** 톤: terracotta(코튼 카드 기본) · linen(린넨 #EBE2D5 카드 고대비) · record · dark */
  readonly tone?: 'terracotta' | 'linen' | 'record' | 'dark';
  /** 외부 동작 줄이기 강제 지정(테스트·화면 선해소 연동) */
  readonly reduceMotionOverride?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

const TWENTY_FOUR_RATIOS = [
  0.34, 0.56, 0.78, 0.48, 0.92, 0.66, 0.42, 0.86,
  1.0, 0.72, 0.52, 0.88, 0.62, 0.96, 0.74, 0.46,
  0.82, 0.58, 0.9, 0.68, 0.44, 0.76, 0.5, 0.32,
] as const;
const SEVEN_BAR_RATIOS = [0.42, 0.72, 0.96, 0.64, 1.0, 0.76, 0.46] as const;
const FIVE_BAR_RATIOS = [0.48, 0.82, 1.0, 0.74, 0.46] as const;

const AnimatedWaveBar = React.memo(function AnimatedWaveBarInner({
  baseRatio,
  maxHeight,
  delayMs,
  active,
  gentleTail,
  slowClarity,
  reduceMotion,
  fillColor,
  barWidth,
  stretch,
  testID,
}: {
  readonly baseRatio: number;
  readonly maxHeight: number;
  readonly delayMs: number;
  readonly active: boolean;
  readonly gentleTail: boolean;
  readonly slowClarity: boolean;
  readonly reduceMotion: boolean;
  readonly fillColor: string;
  readonly barWidth: number;
  readonly stretch: boolean;
  readonly testID?: string;
}) {
  const scaleY = useSharedValue(baseRatio);

  useEffect(() => {
    cancelAnimation(scaleY);
    if (!active || reduceMotion) {
      scaleY.value = baseRatio;
      return;
    }
    const halfCycleMs = computeWaveBreathHalfCycleMs(slowClarity);
    const minRatio = gentleTail
      ? Math.max(0.28, baseRatio * 0.78)
      : Math.max(0.24, baseRatio * 0.48);
    const peakRatio = gentleTail
      ? Math.min(1, baseRatio + (1 - baseRatio) * 0.18)
      : Math.min(1, Math.max(baseRatio, 0.78 + (1 - baseRatio) * 0.32));
    const easing = Easing.inOut(Easing.sin);

    scaleY.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(peakRatio, {duration: halfCycleMs, easing}),
          withTiming(minRatio, {duration: halfCycleMs, easing}),
        ),
        -1,
        true,
      ),
    );
    return () => {
      cancelAnimation(scaleY);
    };
  }, [active, baseRatio, delayMs, gentleTail, reduceMotion, scaleY, slowClarity]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{scaleY: scaleY.value}],
  }));

  return (
    <Animated.View
      testID={testID}
      style={[
        styles.bar,
        stretch ? styles.barFlex : null,
        {
          width: barWidth,
          height: maxHeight,
          borderRadius: barWidth / 2,
          backgroundColor: fillColor,
        },
        animStyle,
      ]}
    />
  );
});

/**
 * 가화만사성 v4.2 — Reanimated 60fps UI 스레드 풀폭 24바 따뜻한 숨결 오디오 파형 스크러버.
 * - 재생 진행분은 따뜻한 테라코타(#762A18), 잔여분은 샌드 톤(#DDD3C5)으로 매끄럽게 진행.
 * - 0.85x 또렷 듣기 ON 시 파형 호흡 주기와 위상 시차가 정확히 0.85x 속도로 동기 감속.
 * - reduceMotion=true 시 정적 진행 파형으로 즉시 폴백, 일시정지 시 cancelAnimation으로 즉시 정지.
 */
export function VoiceWaveformBars({
  active = false,
  slowClarity = false,
  barCount = 24,
  progressRatio = 0,
  maxHeight = 20,
  tone = 'terracotta',
  reduceMotionOverride,
  testID,
  style,
}: VoiceWaveformBarsProps) {
  const systemReduce = useReduceMotion();
  const effectiveReduce = reduceMotionOverride ?? systemReduce;
  const ratios =
    barCount === 5
      ? FIVE_BAR_RATIOS
      : barCount === 7
        ? SEVEN_BAR_RATIOS
        : TWENTY_FOUR_RATIOS;
  const isFullScrubber = barCount === 24;
  const barWidth = isFullScrubber ? 2.5 : barCount === 5 ? 3 : 3.5;
  const clampedProgress = Math.max(0, Math.min(1, progressRatio));

  const playedColor =
    tone === 'dark' ? GHDS_COLORS.nightOled.accentPrimary : '#762A18';
  const remainingColor =
    tone === 'dark'
      ? GHDS_COLORS.nightOled.inkTrack
      : tone === 'linen'
        ? '#BFA992'
        : '#DDD3C5';
  const idleTintColor =
    tone === 'dark'
      ? GHDS_COLORS.nightOled.inkTrack
      : tone === 'linen'
        ? '#BFA992'
        : 'rgba(118, 42, 24, 0.28)';

  return (
    <View
      testID={testID}
      accessible={false}
      style={[
        styles.row,
        isFullScrubber ? styles.rowFull : null,
        {height: maxHeight},
        style,
      ]}>
      {ratios.map((ratio, idx) => {
        const position = (idx + 1) / ratios.length;
        const effectiveThreshold = active ? Math.max(0.12, clampedProgress) : clampedProgress;
        const isPlayed = effectiveThreshold > 0 && position <= effectiveThreshold;
        const fillColor = isPlayed
          ? playedColor
          : active || isFullScrubber
            ? remainingColor
            : idleTintColor;

        return (
          <AnimatedWaveBar
            key={idx}
            testID={testID ? `${testID}-bar-${idx}` : undefined}
            baseRatio={ratio}
            maxHeight={maxHeight}
            delayMs={computeWaveStaggerDelayMs(idx, slowClarity)}
            active={active}
            gentleTail={isFullScrubber && !isPlayed}
            slowClarity={slowClarity}
            reduceMotion={effectiveReduce}
            fillColor={fillColor}
            barWidth={barWidth}
            stretch={false}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3.5,
  },
  rowFull: {
    width: '100%',
    justifyContent: 'space-between',
    gap: 2,
    overflow: 'hidden',
  },
  bar: {
    alignSelf: 'center',
  },
  barFlex: {
    flex: 1,
  },
});
