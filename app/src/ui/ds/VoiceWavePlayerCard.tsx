// v5.1 + v7 실제 음성 파형 플레이어 카드 (어르신 24바 대형 + 맥박 Dot + 큰소리/천천히 토글 / 자녀 18바 인라인 76dp).
// - idle 정직한 0바 채색 + 재생 중 실시간 진행 + 테라코타 재생 헤드 바 + Reanimated 맥박 링.
// - ui/ 레이어 규칙 준수(copy·features·app import 0건, 문구는 props 주입).
// - useReduceMotion() 0ms 폴백, WCAG AAA 7:1+ (#174A8B 남청 / #9B3215 테라코타).
import React, {useEffect, useRef, useState} from 'react';
import {AppState, Pressable, StyleSheet, Text as RNText, useWindowDimensions, View} from 'react-native';
import Animated, {Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming} from 'react-native-reanimated';
import Svg, {Path, Rect} from 'react-native-svg';
import {formatVoiceTime, makeVoicePlayer, type VoicePlayer, type VoicePlayerState} from '../../audio/voicePlayer';
import {announce} from '../a11y';
import {Icon} from '../assets/icons';
import {hapticKeyTap} from '../haptic';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useReduceMotion} from '../motion';
import {useAudience} from './audience';
import {Button} from './Button';
import {ds, roleText, type Audience} from './roles';
import {Text} from './Text';

const ELDER_BARS = [10, 18, 28, 22, 34, 20, 30, 36, 24, 32, 16, 28, 34, 22, 30, 36, 26, 18, 28, 22, 32, 20, 14, 10] as const;
const CHILD_BARS = [8, 15, 22, 16, 26, 14, 24, 28, 18, 24, 12, 22, 26, 16, 22, 18, 12, 8] as const;

export type VoiceWavePlayerCardProps = {
  audience?: Audience;
  sourceUri: string | null;
  durationMs: number;
  /** 상단 라벨 (예: "새 목소리가 왔어요" 또는 "어머니 목소리 답장") */
  headingLabel: string;
  headingTestID?: string;
  playLabel: string;
  pauseLabel: string;
  loadingLabel?: string;
  errorLabel?: string;
  /** 어르신 전용 큰소리/천천히 2-토글 라벨 (주입 시 노출) */
  loudLabel?: string;
  slowLabel?: string;
  loudOnA11y?: string;
  loudOffA11y?: string;
  slowOnA11y?: string;
  slowOffA11y?: string;
  /** 새 음성 도착 맥박 도트 표시 여부 */
  isNew?: boolean;
  onFirstPlay?: () => void;
  /** 어르신 카드 내 1탭 테라코타 답장 CTA (선택) */
  replyLabel?: string;
  onReply?: () => void;
  /** 마운트·sourceUri 변경 시 즉시 재생 시작(예: 7일 타임라인 '바로 듣기') */
  autoPlay?: boolean;
  /** 인라인 닫기 버튼 (제공 시 정지 후 onClose 호출) */
  closeLabel?: string;
  onClose?: () => void;
  testID?: string;
};

function PulseDot({active, reduceMotion}: {active: boolean; reduceMotion: boolean}) {
  const ringScale = useSharedValue(0.8);
  const ringOpacity = useSharedValue(0);

  useEffect(() => {
    if (active && !reduceMotion) {
      ringScale.value = 0.8;
      ringOpacity.value = 0.35;
      ringScale.value = withRepeat(withTiming(1.7, {duration: 1400, easing: Easing.out(Easing.quad)}), -1, false);
      ringOpacity.value = withRepeat(withTiming(0, {duration: 1400, easing: Easing.out(Easing.quad)}), -1, false);
    } else {
      ringScale.value = 0.8;
      ringOpacity.value = 0;
    }
  }, [active, reduceMotion, ringScale, ringOpacity]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{scale: ringScale.value}],
    opacity: ringOpacity.value,
  }));

  return (
    <View style={styles.pulseWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {active && !reduceMotion ? <Animated.View style={[styles.pulseRing, ringStyle]} /> : null}
      <View style={styles.pulseDot} />
    </View>
  );
}

export function VoiceWavePlayerCard({
  audience: audienceProp,
  sourceUri,
  durationMs,
  headingLabel,
  headingTestID,
  playLabel,
  pauseLabel,
  loadingLabel,
  errorLabel,
  loudLabel,
  slowLabel,
  loudOnA11y,
  loudOffA11y,
  slowOnA11y,
  slowOffA11y,
  isNew = false,
  onFirstPlay,
  replyLabel,
  onReply,
  autoPlay = false,
  closeLabel,
  onClose,
  testID = 'voice-wave-card',
}: VoiceWavePlayerCardProps) {
  const ctxAudience = useAudience();
  const audience = audienceProp ?? ctxAudience;
  const reduceMotion = useReduceMotion();
  const {width, fontScale} = useWindowDimensions();
  const largeFont = fontScale >= 1.5;
  const compactNarrow = largeFont || width <= 340;
  const playerRef = useRef<VoicePlayer | null>(null);
  const firstPlayedRef = useRef<string | null>(null);
  const autoPlayedRef = useRef<string | null>(null);
  const demoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [state, setState] = useState<VoicePlayerState>({status: 'idle', positionMs: 0, durationMs});
  const [loudOn, setLoudOn] = useState(false);
  const [slowOn, setSlowOn] = useState(false);
  const [breathTick, setBreathTick] = useState(0);
  const isBundledDemo = !!sourceUri && sourceUri.startsWith('bundled://');

  useEffect(() => {
    if (isBundledDemo) {
      return () => {
        if (demoTimerRef.current) {
          clearInterval(demoTimerRef.current);
          demoTimerRef.current = null;
        }
      };
    }
    const player = makeVoicePlayer();
    playerRef.current = player;
    const unsub = player.subscribe(next => setState(next));
    const appSub = AppState.addEventListener('change', s => {
      if (s !== 'active') {
        player.stop().catch(() => {});
      }
    });
    return () => {
      appSub.remove();
      unsub();
      player.release().catch(() => {});
      playerRef.current = null;
    };
  }, [isBundledDemo]);

  useEffect(() => {
    if (demoTimerRef.current) {
      clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    playerRef.current?.stop().catch(() => {});
    setState({status: 'idle', positionMs: 0, durationMs});
  }, [sourceUri, durationMs]);

  const totalMs = state.durationMs > 0 ? state.durationMs : durationMs;
  const playing = state.status === 'playing';
  const paused = state.status === 'paused';
  const loading = state.status === 'loading';
  const errored = state.status === 'error';
  const ratio = totalMs > 0 ? Math.min(1, Math.max(0, state.positionMs / totalMs)) : 0;
  const timeText = playing || paused
    ? `${formatVoiceTime(state.positionMs)} / ${formatVoiceTime(totalMs)}`
    : formatVoiceTime(totalMs);

  // 재생 중 헤드 인접 바 호흡 틱(180ms, reduceMotion 시 정지)
  useEffect(() => {
    if (!playing || reduceMotion) {
      return undefined;
    }
    const id = setInterval(() => {
      setBreathTick(t => (t + 1) % 4);
    }, 180);
    return () => clearInterval(id);
  }, [playing, reduceMotion]);

  const toggleLoud = () => {
    const next = !loudOn;
    setLoudOn(next);
    hapticKeyTap();
    playerRef.current?.setVolume?.(1.0);
    if (next) {
      try {
        const vm = require('react-native-volume-manager');
        vm?.getVolume?.().then((res: {volume?: number}) => {
          if (typeof res?.volume === 'number' && res.volume < 0.85) {
            vm?.setVolume?.(0.85);
          }
        }).catch(() => {});
      } catch {
        // 테스트·미지원 단말 안전 무시
      }
    }
    const msg = next ? loudOnA11y : loudOffA11y;
    if (msg) {
      announce(msg);
    }
  };

  const toggleSlow = () => {
    const next = !slowOn;
    setSlowOn(next);
    hapticKeyTap();
    playerRef.current?.setRate?.(next ? 0.85 : 1.0);
    const msg = next ? slowOnA11y : slowOffA11y;
    if (msg) {
      announce(msg);
    }
  };

  const startDemoPlayback = (durMs: number, slow: boolean) => {
    if (demoTimerRef.current) {
      clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    setState(prev => ({...prev, status: 'playing', durationMs: durMs}));
    const stepMs = Math.round(250 * (slow ? 0.85 : 1.0));
    demoTimerRef.current = setInterval(() => {
      setState(prev => {
        const nextPos = prev.positionMs + stepMs;
        if (nextPos >= durMs) {
          if (demoTimerRef.current) {
            clearInterval(demoTimerRef.current);
            demoTimerRef.current = null;
          }
          return {status: 'idle', positionMs: 0, durationMs: durMs};
        }
        return {status: 'playing', positionMs: nextPos, durationMs: durMs};
      });
    }, 250);
  };

  useEffect(() => {
    if (!autoPlay || !sourceUri) {
      return;
    }
    if (autoPlayedRef.current === sourceUri) {
      return;
    }
    autoPlayedRef.current = sourceUri;
    if (firstPlayedRef.current !== sourceUri) {
      firstPlayedRef.current = sourceUri;
      onFirstPlay?.();
    }
    if (isBundledDemo) {
      startDemoPlayback(durationMs, slowOn);
    } else {
      playerRef.current?.setRate?.(slowOn ? 0.85 : 1.0);
      playerRef.current?.setVolume?.(1.0);
      playerRef.current?.play(sourceUri, durationMs).catch(() => {});
    }
  }, [autoPlay, sourceUri, durationMs, isBundledDemo, slowOn, onFirstPlay]);

  const handleClose = () => {
    if (demoTimerRef.current) {
      clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    playerRef.current?.stop().catch(() => {});
    setState(prev => ({...prev, status: 'idle', positionMs: 0}));
    onClose?.();
  };

  const togglePlay = () => {
    if (!sourceUri || loading) {
      return;
    }
    if (!playing && firstPlayedRef.current !== sourceUri) {
      firstPlayedRef.current = sourceUri;
      onFirstPlay?.();
    }
    if (isBundledDemo) {
      if (playing) {
        if (demoTimerRef.current) {
          clearInterval(demoTimerRef.current);
          demoTimerRef.current = null;
        }
        setState(prev => ({...prev, status: 'paused'}));
      } else {
        startDemoPlayback(totalMs, slowOn);
      }
      return;
    }
    playerRef.current?.setRate?.(slowOn ? 0.85 : 1.0);
    playerRef.current?.setVolume?.(1.0);
    playerRef.current?.toggle(sourceUri, durationMs).catch(() => {});
  };

  const renderWaveBars = (bars: readonly number[], svgHeight: number, barW: number, step: number, offsetX: number) => {
    const activePlayback = playing || paused;
    const headIdx = activePlayback ? Math.min(bars.length - 1, Math.floor(ratio * bars.length)) : -1;
    const breathAmp = breathTick % 2 === 0 ? 1.14 : 0.9;
    return bars.map((baseH, i) => {
      const isHead = activePlayback && i === headIdx;
      const isNeighbor = playing && !reduceMotion && Math.abs(i - headIdx) === 1;
      const isPassed = activePlayback && i < headIdx;
      const h = isHead
        ? Math.min(svgHeight - 2, Math.round(baseH * 1.15))
        : isNeighbor
          ? Math.max(6, Math.min(svgHeight - 2, Math.round(baseH * breathAmp)))
          : baseH;
      const fill = isHead
        ? ds.color.warmTerracotta
        : isPassed
          ? ds.color.actionBlue
          : ds.color.cardLip;
      return (
        <Rect
          key={i}
          x={i * step + offsetX}
          y={(svgHeight - h) / 2}
          width={barW}
          height={h}
          rx={barW / 2}
          fill={fill}
        />
      );
    });
  };

  if (audience === 'child') {
    const childTimeRole = roleText('sub', 'child', 'muted');
    const playButtonNode = (
      <Pressable
        testID={`${testID}-play`}
        accessibilityRole="button"
        accessibilityLabel={`${playing ? pauseLabel : playLabel}, ${timeText}`}
        accessibilityState={{selected: playing}}
        onPress={togglePlay}
        style={({pressed}) => [
          styles.childPlayBtn,
          pressed ? [styles.childPlayPressed, !reduceMotion ? styles.pressScale : null] : null,
        ]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
          {playing ? (
            <Path d="M7 5h3v14H7zM14 5h3v14h-3z" fill={ds.color.onAction} />
          ) : (
            <Path d="M7 5l12 7-12 7V5z" fill={ds.color.onAction} />
          )}
        </Svg>
      </Pressable>
    );
    const timePillNode = (
      <View style={styles.timePill} testID={`${testID}-time`}>
        <RNText {...koreanTextProps} maxFontSizeMultiplier={1.5} style={[childTimeRole.style, styles.timeText]}>
          {keepAllChildren(timeText)}
        </RNText>
      </View>
    );
    const closeNode =
      onClose && closeLabel ? (
        <Pressable
          testID={`${testID}-close`}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          onPress={handleClose}
          style={styles.closeBtn}>
          <Icon name="icon-close" size={18} color={ds.color.inkSub} />
        </Pressable>
      ) : null;
    const waveNode = (
      <View style={styles.waveRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height={28} viewBox="0 0 180 28" preserveAspectRatio="none">
          {renderWaveBars(CHILD_BARS, 28, 5, 10, 1)}
        </Svg>
      </View>
    );
    const errorNode =
      errored && errorLabel ? (
        <View testID={`${testID}-error`} accessibilityLiveRegion="polite">
          <Text role="sub" tone="danger">
            {errorLabel}
          </Text>
        </View>
      ) : null;

    if (compactNarrow) {
      return (
        <View testID={testID} style={styles.childCardWrap}>
          <View style={styles.childCompactHead}>
            <View style={styles.childTitleRowCompact}>
              {isNew ? <PulseDot active={!playing} reduceMotion={reduceMotion} /> : null}
              <Text role="sub" tone="default" testID={headingTestID ?? `${testID}-heading`} style={styles.childHeadingText}>
                {headingLabel}
              </Text>
            </View>
            <View style={styles.childCompactMeta}>
              {timePillNode}
              {closeNode}
            </View>
          </View>
          <View style={styles.childCompactControls}>
            {playButtonNode}
            <View style={styles.childMid}>{waveNode}</View>
          </View>
          {errorNode}
        </View>
      );
    }

    return (
      <View testID={testID} style={styles.childCardOuter}>
        <View style={styles.childCard}>
          {playButtonNode}
          <View style={styles.childMid}>
            <View style={styles.childTitleRow}>
              {isNew ? <PulseDot active={!playing} reduceMotion={reduceMotion} /> : null}
              <Text role="sub" tone="default" testID={headingTestID ?? `${testID}-heading`} style={styles.childHeadingText}>
                {headingLabel}
              </Text>
            </View>
            {waveNode}
          </View>
          {timePillNode}
          {closeNode}
        </View>
        {errorNode}
      </View>
    );
  }

  const actionLabel = loading && loadingLabel ? loadingLabel : playing ? pauseLabel : playLabel;
  const elderToggleRole = roleText('body', 'elder');
  const showToggles = !!loudLabel && !!slowLabel;

  return (
    <View testID={testID} style={styles.elderCard}>
      <View style={[styles.elderHead, largeFont ? styles.elderHeadWrap : styles.elderHeadRow]}>
        <View style={styles.elderTitleWrap}>
          {isNew ? <PulseDot active={!playing} reduceMotion={reduceMotion} /> : null}
          <Text role="bodyLg" testID={`${testID}-heading`} style={styles.elderHeadingText}>
            {headingLabel}
          </Text>
        </View>
        <View style={styles.timePill} testID={`${testID}-time`}>
          <Text role="sub" tone="muted">
            {timeText}
          </Text>
        </View>
      </View>
      <View style={styles.elderWaveBox} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height={38} viewBox="0 0 240 38" preserveAspectRatio="none">
          {renderWaveBars(ELDER_BARS, 38, 5.5, 10, 2)}
        </Svg>
      </View>
      {showToggles ? (
        <View style={compactNarrow ? styles.toggleCol : styles.toggleRow} testID={`${testID}-controls`}>
          <Pressable
            testID={`${testID}-loud`}
            accessibilityRole="switch"
            accessibilityState={{checked: loudOn}}
            accessibilityLabel={loudLabel}
            onPress={toggleLoud}
            style={[styles.toggleBtn, loudOn ? styles.toggleOn : styles.toggleOff]}>
            {loudOn ? <Icon name="icon-check" size={18} color={ds.color.actionBlue} /> : null}
            <RNText
              {...koreanTextProps}
              maxFontSizeMultiplier={elderToggleRole.maxFontSizeMultiplier}
              style={[elderToggleRole.style, styles.toggleText, loudOn ? styles.toggleTextOn : styles.toggleTextOff]}>
              {keepAllChildren(loudLabel)}
            </RNText>
          </Pressable>
          <Pressable
            testID={`${testID}-slow`}
            accessibilityRole="switch"
            accessibilityState={{checked: slowOn}}
            accessibilityLabel={slowLabel}
            onPress={toggleSlow}
            style={[styles.toggleBtn, slowOn ? styles.toggleOn : styles.toggleOff]}>
            {slowOn ? <Icon name="icon-check" size={18} color={ds.color.actionBlue} /> : null}
            <RNText
              {...koreanTextProps}
              maxFontSizeMultiplier={elderToggleRole.maxFontSizeMultiplier}
              style={[elderToggleRole.style, styles.toggleText, slowOn ? styles.toggleTextOn : styles.toggleTextOff]}>
              {keepAllChildren(slowLabel)}
            </RNText>
          </Pressable>
        </View>
      ) : null}
      <Button
        testID={`${testID}-play`}
        kind="primary"
        accent="blue"
        size="dock"
        icon="icon-speaker"
        label={actionLabel}
        loading={loading}
        loadingLabel={loadingLabel}
        onPress={togglePlay}
      />
      {replyLabel && onReply ? (
        <Button
          testID={`${testID}-reply`}
          kind="primary"
          accent="terracotta"
          size="dock"
          label={replyLabel}
          onPress={onReply}
        />
      ) : null}
      {errored && errorLabel ? (
        <View testID={`${testID}-error`} accessibilityLiveRegion="polite">
          <Text role="sub" tone="danger">
            {errorLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  elderCard: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.paperSoft,
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  elderHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  elderHeadRow: {
    flexWrap: 'nowrap',
  },
  elderHeadWrap: {
    flexWrap: 'wrap',
  },
  elderTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  elderHeadingText: {
    flexShrink: 1,
  },
  elderWaveBox: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  toggleCol: {
    flexDirection: 'column',
    gap: 8,
  },
  toggleBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  toggleOff: {
    backgroundColor: ds.color.card,
    borderColor: ds.color.paperEdge,
  },
  toggleOn: {
    backgroundColor: ds.color.actionBlueSoft,
    borderColor: ds.color.actionBlue,
  },
  toggleText: {
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  toggleTextOff: {
    color: ds.color.inkBody,
  },
  toggleTextOn: {
    color: ds.color.actionBlue,
  },
  childCardOuter: {
    alignSelf: 'stretch',
    gap: 6,
  },
  childCardWrap: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.paperSoft,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  childCompactHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  childTitleRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  childCompactMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  childCompactControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  childHeadingText: {
    flexShrink: 1,
  },
  childCard: {
    alignSelf: 'stretch',
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ds.color.paperSoft,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  childPlayBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: ds.color.actionBlue,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 3px 8px rgba(23, 74, 139, 0.22)',
    flexShrink: 0,
  },
  childPlayPressed: {
    backgroundColor: ds.color.actionBlueLip,
  },
  pressScale: {
    transform: [{scale: 0.96}],
  },
  childMid: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  childTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  waveRow: {
    alignSelf: 'stretch',
  },
  pulseWrap: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  pulseRing: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: ds.color.pulseCoral,
  },
  pulseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: ds.color.pulseCoral,
  },
  timePill: {
    backgroundColor: ds.color.card,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 0,
  },
  timeText: {
    fontWeight: '700',
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: ds.color.card,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
