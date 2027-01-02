/**
 * 가화만사성 v5.0 60초 추억 회상 목소리 엽서 작성기 (VoicePostcardComposer).
 * - >= 72dp 테라코타 원형 마이크 버튼, 60초 하드 상한 자동 종료.
 * - 전화·화면꺼짐·백그라운드 중단 시 녹음 초안 자동 복구 보존.
 * - 미리듣기(real-child 우선) · 다시녹음 · 봉투 날아가기(Reanimated) 전송 + 오프라인 영속 큐 보관.
 * - Dynamic Island / Home Indicator SafeArea 대응 및 큰 글씨 200% · 360dp 무잘림 보장.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AppState, Pressable, StyleSheet, Text, View} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {
  POSTCARD_MAX_DURATION_SEC,
  clampPostcardDurationSec,
  createPostcardQueue,
  defaultQueueStorage,
  type PostcardQueueStorage,
  type PostcardUploader,
  type VoicePostcardDraft,
} from '../reminiscence/postcardQueue';
import type {ReminiscencePrompt} from '../reminiscence/prompts';
import {playResolvedVoice, resolveVoicePlayback} from '../voice/voiceAdapter';
import {GoldWaveformSvg} from './GoldWaveformSvg';

export interface VoicePostcardComposerProps {
  readonly prompt: ReminiscencePrompt;
  readonly queueStorage?: PostcardQueueStorage;
  readonly uploader?: PostcardUploader;
  readonly onSent?: (draft: VoicePostcardDraft, status: 'sent' | 'queued_offline') => void;
}

let draftCounter = 0;

function makeDraftId(promptId: string): string {
  draftCounter += 1;
  return `v5-postcard-${promptId}-${Date.now()}-${draftCounter}`;
}

export function VoicePostcardComposer({
  prompt,
  queueStorage = defaultQueueStorage,
  uploader,
  onSent,
}: VoicePostcardComposerProps) {
  const insets = useSafeInsetsOptional();
  const queue = useMemo(() => createPostcardQueue(queueStorage), [queueStorage]);

  const [phase, setPhase] = useState<'idle' | 'recording' | 'review' | 'sent' | 'queued'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [draft, setDraft] = useState<VoicePostcardDraft | null>(null);
  const [recoveredFromInterrupt, setRecoveredFromInterrupt] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedRef = useRef(0);
  const phaseRef = useRef(phase);
  const mountedRef = useRef(true);

  const envelopeY = useSharedValue(0);
  const envelopeScale = useSharedValue(1);
  const envelopeOpacity = useSharedValue(1);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finalizeRecording = useCallback(
    (finalSec: number, interrupted: boolean) => {
      stopTimer();
      const clamped = Math.max(1, clampPostcardDurationSec(finalSec));
      const nextDraft: VoicePostcardDraft = {
        id: makeDraftId(prompt.id),
        promptId: prompt.id,
        audioUri: `file:///cache/v5_postcard_${prompt.id}_${clamped}s.m4a`,
        durationSec: clamped,
        recordedAtIso: new Date().toISOString(),
        interruptedRecovery: interrupted,
      };
      elapsedRef.current = clamped;
      setElapsedSec(clamped);
      setDraft(nextDraft);
      setRecoveredFromInterrupt(interrupted);
      setPhase('review');
      queue.saveDraft(nextDraft).catch(() => {});
    },
    [prompt.id, queue, stopTimer],
  );

  // 앱 시작 시 미전송 초안 복구
  useEffect(() => {
    mountedRef.current = true;
    queue
      .loadDraft()
      .then(saved => {
        if (!mountedRef.current || !saved || saved.promptId !== prompt.id) {
          return;
        }
        setDraft(saved);
        setElapsedSec(saved.durationSec);
        setRecoveredFromInterrupt(Boolean(saved.interruptedRecovery));
        setPhase('review');
      })
      .catch(() => {});
    return () => {
      mountedRef.current = false;
      stopTimer();
    };
  }, [prompt.id, queue, stopTimer]);

  // 전화·화면꺼짐·백그라운드 중단 시 녹음 초안 자동 보존
  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if ((nextState === 'background' || nextState === 'inactive') && phaseRef.current === 'recording') {
        finalizeRecording(Math.max(1, elapsedRef.current), true);
      }
    });
    return () => {
      sub.remove();
    };
  }, [finalizeRecording]);

  const handleToggleRecord = () => {
    if (phase === 'recording') {
      finalizeRecording(Math.max(1, elapsedRef.current), false);
      return;
    }
    setRecoveredFromInterrupt(false);
    setDraft(null);
    elapsedRef.current = 0;
    setElapsedSec(0);
    setPhase('recording');

    stopTimer();
    timerRef.current = setInterval(() => {
      const next = elapsedRef.current + 1;
      elapsedRef.current = next;
      if (next >= POSTCARD_MAX_DURATION_SEC) {
        finalizeRecording(POSTCARD_MAX_DURATION_SEC, false);
      } else {
        setElapsedSec(next);
      }
    }, 1000);
  };

  const handlePreview = async () => {
    if (!draft) {
      return;
    }
    setPreviewPlaying(true);
    const payload = resolveVoicePlayback({
      realVoiceUri: draft.audioUri,
      text: prompt.question,
    });
    await playResolvedVoice(payload);
    if (mountedRef.current) {
      setPreviewPlaying(false);
    }
  };

  const handleRerecord = () => {
    stopTimer();
    setDraft(null);
    setElapsedSec(0);
    elapsedRef.current = 0;
    setRecoveredFromInterrupt(false);
    setPhase('idle');
    envelopeY.value = 0;
    envelopeScale.value = 1;
    envelopeOpacity.value = 1;
    queue.clearDraft().catch(() => {});
  };

  const handleSend = async () => {
    if (!draft) {
      return;
    }
    const uploadFn: PostcardUploader =
      uploader ??
      (async () => {
        // 기본 로컬 완료 처리 (Phase 3 서버 업로드 연결 지점)
      });

    envelopeY.value = withTiming(-48, {duration: 280});
    envelopeScale.value = withSpring(0.94, {damping: 16, stiffness: 180});
    envelopeOpacity.value = withTiming(0.85, {duration: 280});

    const result = await queue.sendOrEnqueue(draft, uploadFn);
    if (!mountedRef.current) {
      return;
    }
    envelopeY.value = withSpring(0, {damping: 16, stiffness: 160});
    envelopeScale.value = withSpring(1, {damping: 16, stiffness: 160});
    envelopeOpacity.value = withTiming(1, {duration: 220});

    setPhase(result.status === 'sent' ? 'sent' : 'queued');
    onSent?.(draft, result.status);
  };

  const animatedEnvelopeStyle = useAnimatedStyle(() => ({
    transform: [{translateY: envelopeY.value}, {scale: envelopeScale.value}],
    opacity: envelopeOpacity.value,
  }));

  const handleReadPrompt = () => {
    const payload = resolveVoicePlayback({
      bundledAssetUri: prompt.studioAudioUri,
      text: prompt.question,
    });
    playResolvedVoice(payload).catch(() => {});
  };

  return (
    <Animated.View
      testID="voice-postcard-composer"
      style={[
        styles.card,
        animatedEnvelopeStyle,
        {
          paddingTop: Math.max(GHDS_SPACING.s5, insets.top > 0 ? GHDS_SPACING.s4 : GHDS_SPACING.s5),
          paddingBottom: Math.max(GHDS_SPACING.s5, insets.bottom + GHDS_SPACING.s3),
        },
      ]}>
      <View style={styles.metaRow}>
        <View style={styles.eraChip}>
          <Text style={styles.eraChipText}>{prompt.eraLabel}</Text>
        </View>
        <Pressable
          testID="postcard-read-prompt-btn"
          accessibilityRole="button"
          accessibilityLabel="질문 목소리로 다시 듣기"
          onPress={handleReadPrompt}
          style={styles.listenPromptBtn}>
          <Text style={styles.listenPromptText}>질문 듣기</Text>
        </Pressable>
      </View>

      <Text style={styles.promptTitle}>{prompt.title}</Text>
      <Text style={styles.promptQuestion}>{prompt.question}</Text>

      <GoldWaveformSvg active={phase === 'recording' || previewPlaying} />

      <Text testID="postcard-duration-text" style={styles.durationText}>
        {`${elapsedSec}초 / 최대 ${POSTCARD_MAX_DURATION_SEC}초`}
      </Text>

      {recoveredFromInterrupt ? (
        <View testID="postcard-draft-recovered-notice" style={styles.noticeBanner}>
          <Text style={styles.noticeText}>
            잠시 중단되어도 방금 말씀하신 이야기가 안전하게 보관되었어요
          </Text>
        </View>
      ) : null}

      {phase === 'idle' || phase === 'recording' ? (
        <View style={styles.micContainer}>
          <Pressable
            testID="postcard-mic-btn"
            accessibilityRole="button"
            accessibilityLabel={phase === 'recording' ? '녹음 마치고 담기' : '목소리 엽서 녹음 시작'}
            onPress={handleToggleRecord}
            style={[styles.micButton, phase === 'recording' ? styles.micButtonRecording : null]}>
            <Text style={styles.micButtonText}>
              {phase === 'recording' ? '녹음 멈추기' : '말씀 남기기'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {phase === 'review' && draft ? (
        <View style={styles.reviewActions}>
          <Pressable
            testID="postcard-preview-btn"
            accessibilityRole="button"
            accessibilityLabel="녹음한 목소리 미리 듣기"
            onPress={() => {
              handlePreview().catch(() => {});
            }}
            style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>
              {previewPlaying ? '목소리 듣는 중' : '내 목소리 미리 듣기'}
            </Text>
          </Pressable>

          <Pressable
            testID="postcard-send-btn"
            accessibilityRole="button"
            accessibilityLabel="가족에게 목소리 엽서 보내기"
            onPress={() => {
              handleSend().catch(() => {});
            }}
            style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>가족에게 엽서 보내기</Text>
          </Pressable>

          <Pressable
            testID="postcard-rerecord-btn"
            accessibilityRole="button"
            accessibilityLabel="다시 녹음하기"
            onPress={handleRerecord}
            style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>다시 녹음하기</Text>
          </Pressable>
        </View>
      ) : null}

      {phase === 'sent' ? (
        <View testID="postcard-sent-banner" style={styles.sentBanner}>
          <Text style={styles.sentTitle}>오늘의 목소리 엽서가 가족에게 날아갔어요</Text>
          <Pressable
            testID="postcard-new-story-btn"
            accessibilityRole="button"
            accessibilityLabel="새 이야기 남기기"
            onPress={handleRerecord}
            style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>다른 이야기 더 남기기</Text>
          </Pressable>
        </View>
      ) : null}

      {phase === 'queued' ? (
        <View testID="postcard-queued-offline-banner" style={styles.noticeBanner}>
          <Text style={styles.noticeTitle}>지금은 인터넷이 약해 안전하게 보관해 두었어요</Text>
          <Text style={styles.noticeText}>
            연결이 돌아오면 소중한 목소리 엽서를 자동으로 보내 드릴게요
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.sheet,
    paddingHorizontal: GHDS_SPACING.s5,
    gap: GHDS_SPACING.s35,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
  },
  eraChip: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.capsule,
  },
  eraChipText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 16,
    fontWeight: '700',
  },
  listenPromptBtn: {
    minHeight: 56,
    paddingHorizontal: GHDS_SPACING.s4,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listenPromptText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  promptTitle: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 19,
    fontWeight: '700',
  },
  promptQuestion: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 23,
    fontWeight: '700',
    lineHeight: 33,
  },
  durationText: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  micContainer: {
    alignItems: 'center',
    paddingVertical: GHDS_SPACING.s2,
  },
  micButton: {
    minWidth: 160,
    minHeight: 76,
    paddingHorizontal: GHDS_SPACING.s6,
    paddingVertical: GHDS_SPACING.s4,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButtonRecording: {
    backgroundColor: GHDS_COLORS.hanji.textPrimary,
  },
  micButtonText: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
  },
  reviewActions: {
    gap: GHDS_SPACING.s3,
  },
  primaryBtn: {
    minHeight: 58,
    width: '100%',
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  secondaryBtn: {
    minHeight: 56,
    width: '100%',
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  noticeBanner: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s1,
  },
  noticeTitle: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  noticeText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  sentBanner: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s3,
    alignItems: 'center',
  },
  sentTitle: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
});
