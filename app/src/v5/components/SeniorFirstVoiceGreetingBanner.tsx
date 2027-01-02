/**
 * 가화만사성 v5 어르신 첫 진입 가족 목소리 인사 배너 (SeniorFirstVoiceGreetingBanner).
 * - 복잡한 회원가입·비밀번호 없이 6자리 번호 또는 초대 링크 1탭 진입 직후
 *   실제 가족 목소리 또는 42클립 Fun-CosyVoice3 보이스팩 v1 인사(v5_greeting_*.m4a)를
 *   자동 또는 1탭으로 따뜻하게 들려준다.
 * - fontScale 2.0 대응 초대형 터치 타깃(>= 58dp), 0px 잘림, 상업/기술 용어 0건.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {getDailyGreetingForTime} from '../checkin/dailyCheckin';
import {
  playResolvedVoice,
  resolveVoicePlayback,
  stopV5VoicePlayback,
  type VoiceBadgeMeta,
  type VoicePlaybackResult,
} from '../voice/voiceAdapter';
import {KoText as Text} from './KoText';
import {VoiceSourceBadge} from './VoiceSourceBadge';
import {VoiceWaveform12Bar} from './VoiceWaveform12Bar';

export interface SeniorFirstVoiceGreetingBannerProps {
  readonly familySpeakerName?: string | null;
  readonly realVoiceUri?: string | null;
  readonly greetingScript?: string | null;
  readonly autoPlayOnMount?: boolean;
  readonly date?: Date;
  readonly testID?: string;
  readonly onPlayed?: (result: VoicePlaybackResult) => void;
}

export function SeniorFirstVoiceGreetingBanner({
  familySpeakerName,
  realVoiceUri,
  greetingScript,
  autoPlayOnMount = false,
  date,
  testID = 'senior-first-voice-greeting',
  onPlayed,
}: SeniorFirstVoiceGreetingBannerProps) {
  const {fontScale} = useWindowDimensions();
  const isLargeFont = fontScale >= 1.4;
  const targetDate = useMemo(() => date ?? new Date(), [date]);
  const dailyGreeting = useMemo(() => getDailyGreetingForTime(targetDate), [targetDate]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [badge, setBadge] = useState<VoiceBadgeMeta | null>(null);
  const [playedOnce, setPlayedOnce] = useState(false);

  const mountedRef = useRef(true);
  const autoPlayedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const speakerLabel = familySpeakerName?.trim()
    ? `${familySpeakerName.trim()}님의 첫 목소리 인사`
    : '우리 가족의 첫 목소리 인사';

  const spokenText = greetingScript?.trim()
    ? greetingScript.trim()
    : dailyGreeting.greetingText;

  const handlePlayGreeting = useCallback(async () => {
    clearTimer();
    const payload = resolveVoicePlayback({
      realVoiceUri,
      bundledAssetUri: dailyGreeting.studioAudioUri,
      familySpeakerName,
      preferDynamicSeniorRate: true,
      text: spokenText,
    });
    if (mountedRef.current) {
      setBadge(payload.voiceBadge);
      setIsPlaying(true);
      setProgress(0.12);
    }

    let step = 0;
    timerRef.current = setInterval(() => {
      step += 1;
      if (mountedRef.current) {
        setProgress(Math.min(0.95, 0.12 + step * 0.1));
      }
      if (step >= 8) {
        clearTimer();
      }
    }, 300);

    const result = await playResolvedVoice(payload);
    clearTimer();
    if (mountedRef.current) {
      if (result.voiceBadge) {
        setBadge(result.voiceBadge);
      }
      setProgress(1);
      setIsPlaying(false);
      setPlayedOnce(true);
    }
    onPlayed?.(result);
  }, [
    clearTimer,
    dailyGreeting.studioAudioUri,
    familySpeakerName,
    onPlayed,
    realVoiceUri,
    spokenText,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    if (autoPlayOnMount && !autoPlayedRef.current) {
      autoPlayedRef.current = true;
      handlePlayGreeting().catch(() => {});
    }
    return () => {
      mountedRef.current = false;
      clearTimer();
      stopV5VoicePlayback().catch(() => {});
    };
  }, [autoPlayOnMount, clearTimer, handlePlayGreeting]);

  return (
    <View testID={testID} style={styles.card}>
      <View style={styles.badgePill}>
        <Text
          testID="senior-first-greeting-nosignup-pill"
          style={[styles.badgePillText, isLargeFont ? styles.unclippedLine : null]}>
          가입 없이 바로 열렸어요
        </Text>
      </View>

      <Text
        testID="senior-first-greeting-title"
        style={[styles.title, isLargeFont ? styles.unclippedLine : null]}>
        {speakerLabel}
      </Text>

      <Text
        testID="senior-first-greeting-script"
        style={[styles.script, isLargeFont ? styles.unclippedLine : null]}>
        {spokenText}
      </Text>

      <VoiceWaveform12Bar
        isPlaying={isPlaying}
        progress={progress}
        height={38}
        width={216}
        testID="senior-first-greeting-waveform"
      />

      {badge ? <VoiceSourceBadge badge={badge} /> : null}

      <Pressable
        testID="senior-first-greeting-play-btn"
        accessibilityRole="button"
        accessibilityLabel={`${speakerLabel} 듣기`}
        onPress={() => {
          handlePlayGreeting().catch(() => {});
        }}
        style={styles.playBtn}>
        <Text style={[styles.playBtnText, isLargeFont ? styles.unclippedLine : null]}>
          {isPlaying
            ? '따뜻하게 들려 드리는 중'
            : playedOnce
              ? '첫 가족 인사 다시 듣기'
              : '첫 가족 인사 목소리 듣기'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.sheet,
    paddingHorizontal: GHDS_SPACING.s45,
    paddingVertical: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s3,
    alignItems: 'center',
  },
  badgePill: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    paddingHorizontal: GHDS_SPACING.s35,
    paddingVertical: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.capsule,
  },
  badgePillText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  title: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
  },
  script: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 18,
    lineHeight: 27,
    textAlign: 'center',
  },
  playBtn: {
    minHeight: 58,
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s35,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  playBtnText: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  unclippedLine: {
    lineHeight: undefined,
  },
});
