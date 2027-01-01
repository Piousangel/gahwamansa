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

export interface VoiceWaveformBarsProps {
  /** 재생·녹음 활성 여부 */
  readonly active?: boolean;
  /** 0.85x 또렷 듣기 시 더 차분한 느린 호흡 주기로 자동 연동 */
  readonly slowClarity?: boolean;
  /** 바 개수 (기본 7개, 컴팩트 자녀 답장 카드 5개) */
  readonly barCount?: 5 | 7;
  /** 바 최대 높이(dp) */
  readonly maxHeight?: number;
  /** 톤: terracotta(기본) · record · dark */
  readonly tone?: 'terracotta' | 'record' | 'dark';
  /** 외부 동작 줄이기 강제 지정(테스트·화면 선해소 연동) */
  readonly reduceMotionOverride?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

const SEVEN_BAR_RATIOS = [0.42, 0.72, 0.96, 0.64, 1.0, 0.76, 0.46] as const;
const FIVE_BAR_RATIOS = [0.48, 0.82, 1.0, 0.74, 0.46] as const;
const PHASE_DELAYS_MS = [0, 110, 210, 70, 170, 260, 130] as const;

function AnimatedWaveBar({
  baseRatio,
  maxHeight,
  delayMs,
  active,
  slowClarity,
  reduceMotion,
  activeColor,
  idleColor,
  barWidth,
}: {
  readonly baseRatio: number;
  readonly maxHeight: number;
  readonly delayMs: number;
  readonly active: boolean;
  readonly slowClarity: boolean;
  readonly reduceMotion: boolean;
  readonly activeColor: string;
  readonly idleColor: string;
  readonly barWidth: number;
}) {
  const scaleY = useSharedValue(baseRatio);

  useEffect(() => {
    cancelAnimation(scaleY);
    if (!active || reduceMotion) {
      scaleY.value = baseRatio;
      return;
    }
    const halfCycleMs = slowClarity ? 620 : 420;
    const minRatio = Math.max(0.24, baseRatio * 0.46);
    const peakRatio = Math.min(1, Math.max(baseRatio, 0.78 + (1 - baseRatio) * 0.35));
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
  }, [active, baseRatio, delayMs, reduceMotion, scaleY, slowClarity]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{scaleY: scaleY.value}],
  }));

  return (
    <Animated.View
      style={[
        styles.bar,
        {
          width: barWidth,
          height: maxHeight,
          borderRadius: barWidth / 2,
          backgroundColor: active ? activeColor : idleColor,
        },
        animStyle,
      ]}
    />
  );
}

/**
 * 가화만사성 v4 — Reanimated 60fps UI 스레드 유기적 음성 파형 바.
 * - 재생 시 5~7개 슬림 둥근 바가 유기적 위상차로 출렁이며, 0.85x 또렷 듣기 시 더 차분한 호흡 주기로 자동 연동된다.
 * - reduceMotion=true 또는 정지 상태에서는 정적 균형 파형으로 즉각 안착한다.
 */
export function VoiceWaveformBars({
  active = false,
  slowClarity = false,
  barCount = 7,
  maxHeight = 22,
  tone = 'terracotta',
  reduceMotionOverride,
  testID,
  style,
}: VoiceWaveformBarsProps) {
  const systemReduce = useReduceMotion();
  const effectiveReduce = reduceMotionOverride ?? systemReduce;
  const ratios = barCount === 5 ? FIVE_BAR_RATIOS : SEVEN_BAR_RATIOS;
  const barWidth = barCount === 5 ? 3 : 3.5;

  const activeColor =
    tone === 'dark'
      ? GHDS_COLORS.nightOled.accentPrimary
      : tone === 'record'
        ? GHDS_COLORS.hanji.accentPrimary
        : GHDS_COLORS.hanji.accentPrimary;

  const idleColor =
    tone === 'dark'
      ? GHDS_COLORS.nightOled.inkTrack
      : 'rgba(118, 42, 24, 0.32)';

  return (
    <View
      testID={testID}
      accessible={false}
      style={[styles.row, {height: maxHeight}, style]}>
      {ratios.map((ratio, idx) => (
        <AnimatedWaveBar
          key={idx}
          baseRatio={ratio}
          maxHeight={maxHeight}
          delayMs={PHASE_DELAYS_MS[idx] ?? 0}
          active={active}
          slowClarity={slowClarity}
          reduceMotion={effectiveReduce}
          activeColor={activeColor}
          idleColor={idleColor}
          barWidth={barWidth}
        />
      ))}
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
  bar: {
    alignSelf: 'center',
  },
});
