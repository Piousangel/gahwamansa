// B안 Phase B3-2: 어르신(minHeight >= 64dp)·자녀(minHeight >= 56dp) 공용 1탭 음성 재생 바.
// - ui/ 레이어 규칙 준수(copy·features·app import 금지, 문구는 props 로 전달).
// - 고정 height/maxHeight·numberOfLines·ellipsizeMode 금지, 200% 글자 확대·320dp 가로 안전.
// - 언마운트·백그라운드 이탈 시 즉시 stop() + release() + 임시 캐시 파일 삭제.
import React, {useEffect, useRef, useState} from 'react';
import {AppState, Pressable, StyleSheet, Text as RNText, useWindowDimensions, View} from 'react-native';
import {formatVoiceTime, makeVoicePlayer, type VoicePlayer, type VoicePlayerState} from '../audio/voicePlayer';
import {Icon} from './assets/icons';
import {Text, useAudience, type Audience} from './ds';
import {ds, roleMark, roleText, type Tone} from './ds/roles';
import {keepAllChildren, koreanTextProps} from './koreanText';

export type VoicePlayBarProps = {
  sourceUri: string | null;
  durationMs: number;
  playLabel: string;
  pauseLabel: string;
  loadingLabel?: string;
  errorLabel?: string;
  audience?: Audience;
  disabled?: boolean;
  onFirstPlay?: () => void;
  testID?: string;
};

export function VoicePlayBar({
  sourceUri,
  durationMs,
  playLabel,
  pauseLabel,
  loadingLabel,
  errorLabel,
  audience: audienceProp,
  disabled = false,
  onFirstPlay,
  testID = 'voice-play-bar',
}: VoicePlayBarProps) {
  const ctxAudience = useAudience();
  const audience = audienceProp ?? ctxAudience;
  const {width, fontScale} = useWindowDimensions();
  const compact = fontScale >= 1.5 || width <= 320;
  const minHeight = audience === 'elder' ? 64 : 56;

  const playerRef = useRef<VoicePlayer | null>(null);
  const firstPlayedUriRef = useRef<string | null>(null);
  const [state, setState] = useState<VoicePlayerState>({
    status: 'idle',
    positionMs: 0,
    durationMs,
  });

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    playerRef.current?.stop().catch(() => {});
    setState({status: 'idle', positionMs: 0, durationMs});
  }, [sourceUri, durationMs]);

  const totalMs = state.durationMs > 0 ? state.durationMs : durationMs;
  const playing = state.status === 'playing';
  const paused = state.status === 'paused';
  const loading = state.status === 'loading';
  const errored = state.status === 'error';
  const blocked = disabled || !sourceUri || loading;

  const actionLabel = loading && loadingLabel ? loadingLabel : playing ? pauseLabel : playLabel;
  const timeText =
    playing || paused
      ? `${formatVoiceTime(state.positionMs)} / ${formatVoiceTime(totalMs)}`
      : formatVoiceTime(totalMs);
  const ratio = totalMs > 0 ? Math.min(1, Math.max(0, state.positionMs / totalMs)) : 0;

  const handlePress = () => {
    if (blocked || !sourceUri || !playerRef.current) {
      return;
    }
    if (!playing && firstPlayedUriRef.current !== sourceUri) {
      firstPlayedUriRef.current = sourceUri;
      onFirstPlay?.();
    }
    playerRef.current.toggle(sourceUri, durationMs).catch(() => {});
  };

  const labelTone = (pressed: boolean): Tone =>
    blocked ? 'disabled' : pressed ? 'actionPressed' : 'action';

  return (
    <View style={styles.wrap} testID={`${testID}-wrap`}>
      <Pressable
        testID={testID}
        disabled={blocked}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={`${actionLabel}, ${timeText}`}
        accessibilityState={{disabled: blocked, busy: loading, selected: playing}}
        style={({pressed}) => [
          styles.button,
          {minHeight},
          playing ? styles.buttonActive : styles.buttonIdle,
          pressed && !blocked ? styles.buttonPressed : null,
          blocked ? styles.buttonDisabled : null,
        ]}>
        {({pressed}) => {
          const t = roleText('buttonSecondary', audience, labelTone(pressed));
          return (
            <View style={compact ? styles.contentCol : styles.contentRow}>
              <View style={styles.labelRow}>
                <Icon
                  name="icon-speaker"
                  size={audience === 'elder' ? 28 : 22}
                  color={t.style.color as string}
                />
                <RNText
                  {...koreanTextProps}
                  {...roleMark('buttonSecondary')}
                  maxFontSizeMultiplier={t.maxFontSizeMultiplier}
                  style={[t.style, styles.labelText]}>
                  {keepAllChildren(actionLabel)}
                </RNText>
              </View>
              <View style={styles.timeBadge} testID={`${testID}-time`}>
                <Text role="sub" tone="muted">
                  {timeText}
                </Text>
              </View>
            </View>
          );
        }}
      </Pressable>
      {playing || paused ? (
        <View
          testID={`${testID}-progress`}
          style={styles.track}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          <View style={[styles.fill, {width: `${Math.round(ratio * 100)}%`}]} />
        </View>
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
  wrap: {alignSelf: 'stretch', gap: 6},
  button: {
    alignSelf: 'stretch',
    borderRadius: ds.radius.button + 6,
    borderWidth: 2.5,
    borderBottomWidth: ds.tactile.buttonLip.elder,
    paddingHorizontal: 18,
    paddingVertical: 12,
    justifyContent: 'center',
    boxShadow: ds.tactile.surfaceElevation.e1,
  },
  buttonIdle: {
    backgroundColor: ds.color.card,
    borderColor: ds.color.actionBlue,
    borderBottomColor: ds.color.actionBlueLip,
  },
  buttonActive: {
    backgroundColor: ds.color.actionBlueSoft,
    borderColor: ds.color.actionBlue,
    borderBottomColor: ds.color.actionBlueLip,
  },
  buttonPressed: {
    backgroundColor: ds.color.actionSoft,
    borderColor: ds.color.actionPressed,
    borderBottomWidth: 2,
  },
  buttonDisabled: {
    backgroundColor: ds.color.disabledBg,
    borderWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: ds.color.line,
  },
  contentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    rowGap: 6,
  },
  contentCol: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    rowGap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  labelText: {
    flexShrink: 1,
  },
  timeBadge: {
    backgroundColor: ds.color.paperSoft,
    borderRadius: ds.radius.row,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  track: {
    alignSelf: 'stretch',
    minHeight: 6,
    backgroundColor: ds.color.paperSoft,
    borderRadius: ds.radius.row,
    overflow: 'hidden',
  },
  fill: {
    minHeight: 6,
    backgroundColor: ds.color.action,
    borderRadius: ds.radius.row,
  },
});
