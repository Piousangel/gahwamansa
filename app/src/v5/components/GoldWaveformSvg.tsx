/**
 * 가화만사성 v5.0 황금·호박빛 실시간 SVG 음성 파형 (react-native-svg 15.16.1 + Reanimated 4.8).
 * - P1-3: 막대 최대 높이를 36dp로 격상하고 어절 호흡감 있는 높이 곡선을 적용해 생동감을 살린다.
 * - 기존 한지·호박·테라코타 팔레트(GHDS_COLORS)만 사용해 디자인 정합성을 100% 유지한다.
 */
import React, {useEffect} from 'react';
import {StyleSheet, View} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {Rect} from 'react-native-svg';
import {GHDS_COLORS} from '../../design-system';

export const GOLD_WAVEFORM_MAX_BAR_HEIGHT = 36 as const;

export interface GoldWaveformSvgProps {
  readonly active: boolean;
  readonly barCount?: number;
  readonly width?: number;
  readonly height?: number;
  readonly testID?: string;
}

const BREATHING_BAR_WEIGHTS = [0.42, 0.72, 0.96, 0.62, 1.0, 0.78, 0.94, 0.58, 0.88, 0.52, 0.76, 0.44];

export function GoldWaveformSvg({
  active,
  barCount = 12,
  width = 236,
  height = 44,
  testID = 'gold-waveform-svg',
}: GoldWaveformSvgProps) {
  const pulse = useSharedValue(active ? 1 : 0.92);

  useEffect(() => {
    if (active) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.06, {duration: 380, easing: Easing.inOut(Easing.ease)}),
          withTiming(0.88, {duration: 380, easing: Easing.inOut(Easing.ease)}),
        ),
        -1,
        true,
      );
    } else {
      pulse.value = withTiming(0.92, {duration: 240});
    }
  }, [active, pulse]);

  const animatedWrapStyle = useAnimatedStyle(() => ({
    transform: [{scaleY: pulse.value}],
    opacity: active ? 1 : 0.86,
  }));

  const count = Math.max(4, barCount);
  const gap = 6;
  const barWidth = Math.max(7, Math.floor((width - gap * (count - 1)) / count));
  const totalW = barWidth * count + gap * (count - 1);
  const maxBarH = Math.min(height - 4, GOLD_WAVEFORM_MAX_BAR_HEIGHT);

  return (
    <View style={styles.container} accessible accessibilityLabel={active ? '목소리가 재생되는 파형' : '음성 대기 파형'}>
      <Animated.View style={animatedWrapStyle}>
        <Svg testID={testID} width={totalW} height={height} viewBox={`0 0 ${totalW} ${height}`}>
          {Array.from({length: count}).map((_, idx) => {
            const weight = BREATHING_BAR_WEIGHTS[idx % BREATHING_BAR_WEIGHTS.length];
            const ratio = active ? weight : 0.52 + weight * 0.42;
            const barH = Math.max(14, Math.round(ratio * maxBarH));
            const x = idx * (barWidth + gap);
            const y = Math.round((height - barH) / 2);
            const fill =
              idx % 3 === 0
                ? GHDS_COLORS.hanji.accentPrimary
                : idx % 2 === 0
                  ? GHDS_COLORS.hanji.voiceAmberCore
                  : GHDS_COLORS.hanji.voiceAmberEmphasis;
            return (
              <Rect
                key={`bar-${idx}`}
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={barWidth / 2}
                ry={barWidth / 2}
                fill={fill}
              />
            );
          })}
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
});
