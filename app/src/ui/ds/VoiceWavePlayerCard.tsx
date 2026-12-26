// v5.1 실제 음성 파형 플레이어 카드 (어르신 24바 대형 + 맥박 Dot + 큰소리 CTA / 자녀 18바 인라인 76dp).
// - ui/ 레이어 규칙 준수(copy·features·app import 0건, 문구는 props 주입).
// - useReduceMotion() 0ms 폴백, WCAG AAA 7:1+ (#174A8B 남청 / #9B3215 테라코타).
import React, {useEffect, useRef, useState} from 'react';
import {AppState, Pressable, StyleSheet, Text as RNText, View} from 'react-native';
import Svg, {Path, Rect} from 'react-native-svg';
import {formatVoiceTime, makeVoicePlayer, type VoicePlayer, type VoicePlayerState} from '../../audio/voicePlayer';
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
  /** 상단 라벨 (예: "새 목소리가 왔어요 (12초)" 또는 "어머니 목소리 답장") */
  headingLabel: string;
  headingTestID?: string;
  playLabel: string;
  pauseLabel: string;
  loadingLabel?: string;
  errorLabel?: string;
  /** 새 음성 도착 맥박 도트 표시 여부 */
  isNew?: boolean;
  onFirstPlay?: () => void;
  /** 어르신 카드 내 1탭 테라코타 답장 CTA (선택) */
  replyLabel?: string;
  onReply?: () => void;
  testID?: string;
};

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
  isNew = false,
  onFirstPlay,
  replyLabel,
  onReply,
  testID = 'voice-wave-card',
}: VoiceWavePlayerCardProps) {
  const ctxAudience = useAudience();
  const audience = audienceProp ?? ctxAudience;
  const reduceMotion = useReduceMotion();
  const playerRef = useRef<VoicePlayer | null>(null);
  const firstPlayedRef = useRef<string | null>(null);
  const demoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [state, setState] = useState<VoicePlayerState>({status: 'idle', positionMs: 0, durationMs});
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
  const loading = state.status === 'loading';
  const errored = state.status === 'error';
  const ratio = totalMs > 0 ? Math.min(1, Math.max(0, state.positionMs / totalMs)) : 0;
  const timeText = playing
    ? `${formatVoiceTime(state.positionMs)} / ${formatVoiceTime(totalMs)}`
    : formatVoiceTime(totalMs);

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
        setState(prev => ({...prev, status: 'playing', durationMs: totalMs}));
        demoTimerRef.current = setInterval(() => {
          setState(prev => {
            const nextPos = prev.positionMs + 400;
            if (nextPos >= totalMs) {
              if (demoTimerRef.current) {
                clearInterval(demoTimerRef.current);
                demoTimerRef.current = null;
              }
              return {status: 'idle', positionMs: 0, durationMs: totalMs};
            }
            return {status: 'playing', positionMs: nextPos, durationMs: totalMs};
          });
        }, 400);
      }
      return;
    }
    playerRef.current?.toggle(sourceUri, durationMs).catch(() => {});
  };

  if (audience === 'child') {
    const filledCount = Math.round(ratio * CHILD_BARS.length);
    const childTimeRole = roleText('sub', 'child', 'muted');
    return (
      <View testID={testID} style={styles.childCard}>
        <Pressable
          testID={`${testID}-play`}
          accessibilityRole="button"
          accessibilityLabel={`${playing ? pauseLabel : playLabel}, ${timeText}`}
          accessibilityState={{selected: playing}}
          onPress={togglePlay}
          style={({pressed}) => [
            styles.childPlayBtn,
            pressed ? [styles.childPlayPressed, !reduceMotion ? styles.sink : null] : null,
          ]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
            {playing ? (
              <Path d="M7 5h3v14H7zM14 5h3v14h-3z" fill={ds.color.onAction} />
            ) : (
              <Path d="M7 5l12 7-12 7V5z" fill={ds.color.onAction} />
            )}
          </Svg>
        </Pressable>
        <View style={styles.childMid}>
          <View style={styles.childTitleRow}>
            {isNew ? <View style={styles.pulseDot} accessibilityElementsHidden /> : null}
            <Text role="sub" tone="default" testID={headingTestID ?? `${testID}-heading`}>
              {headingLabel}
            </Text>
          </View>
          <View style={styles.waveRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Svg width="100%" height={28} viewBox="0 0 180 28" preserveAspectRatio="none">
              {CHILD_BARS.map((h, i) => {
                const active = playing ? i < Math.max(4, filledCount) : i < 6;
                return (
                  <Rect
                    key={i}
                    x={i * 10 + 1}
                    y={(28 - h) / 2}
                    width={5}
                    height={h}
                    rx={2.5}
                    fill={active ? ds.color.actionBlue : ds.color.cardLip}
                  />
                );
              })}
            </Svg>
          </View>
        </View>
        <View style={styles.timePill} testID={`${testID}-time`}>
          <RNText {...koreanTextProps} maxFontSizeMultiplier={1.5} style={[childTimeRole.style, styles.timeText]}>
            {keepAllChildren(timeText)}
          </RNText>
        </View>
      </View>
    );
  }

  const filledElder = Math.round(ratio * ELDER_BARS.length);
  const actionLabel = loading && loadingLabel ? loadingLabel : playing ? pauseLabel : playLabel;

  return (
    <View testID={testID} style={styles.elderCard}>
      <View style={styles.elderHead}>
        <View style={styles.elderTitleWrap}>
          {isNew ? <View style={styles.pulseDot} accessibilityElementsHidden /> : null}
          <Text role="bodyLg" testID={`${testID}-heading`}>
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
          {ELDER_BARS.map((h, i) => {
            const active = playing ? i < Math.max(4, filledElder) : i < 7;
            return (
              <Rect
                key={i}
                x={i * 10 + 2}
                y={(38 - h) / 2}
                width={5.5}
                height={h}
                rx={2.75}
                fill={active ? ds.color.actionBlue : ds.color.cardLip}
              />
            );
          })}
        </Svg>
      </View>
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
    borderWidth: 2,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.line,
    borderBottomColor: ds.color.cardLip,
    padding: 14,
    gap: 12,
    boxShadow: ds.tactile.surfaceElevation.e1,
  },
  elderHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  elderTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  elderWaveBox: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  childCard: {
    alignSelf: 'stretch',
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ds.color.paperSoft,
    borderRadius: 16,
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  childPlayBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: ds.color.actionBlue,
    borderBottomWidth: 4,
    borderBottomColor: ds.color.actionBlueLip,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: ds.tactile.surfaceElevation.e1,
    flexShrink: 0,
  },
  childPlayPressed: {
    backgroundColor: ds.color.actionBlueLip,
    borderBottomWidth: 2,
  },
  sink: {
    transform: [{translateY: 2}],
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
  pulseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: ds.color.pulseCoral,
    flexShrink: 0,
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
});
