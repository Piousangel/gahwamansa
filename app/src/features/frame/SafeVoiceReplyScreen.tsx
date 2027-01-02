import React, {useEffect, useRef, useState} from 'react';
import {AppState, StyleSheet, View} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {
  STAGE_A_DEMO_VOICE_URI,
  STAGE_A_LIVING_FRAME_ENTRIES,
  type LivingFrameEntry,
} from '../../data/stageADemoData';
import {toRecipientLabel} from '../../lib/josa';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {getRelationQuickReplies} from '../../shared/relationQuickReplies';
import {
  cancelStageARecording,
  createSafeStageAPlayer,
  playStageAVoice,
  releaseStageAVoice,
  startStageARecording,
  stopStageARecording,
  stopStageAVoice,
} from '../../shared/stageAMedia';
import {validateRecordingQuality} from '../../shared/v43EdgeCaseGuards';
import {useResolvedReduceMotion} from '../../ui/motion';
import {ElderPermissionGuideCard} from '../../ui/stageA/ElderPermissionGuideCard';
import {
  StageAButton,
  StageACard,
  StageADivider,
  StageAPhoto,
  StageAScreen,
  StageAText,
  StageAWaveform,
} from '../../ui/stageA/Primitives';
import {triggerTactileHaptic} from '../../ui/tactile/tactileHaptics';

export type VoiceReplyStep = 'ready' | 'recording' | 'preview' | 'sent';

export interface SafeVoiceReplyProps {
  readonly entry?: LivingFrameEntry;
  readonly initialStep?: VoiceReplyStep;
  readonly initialRecordedSec?: number;
  readonly initialSilentDetected?: boolean;
  readonly initialPermissionDenied?: boolean;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onBack?: () => void;
  readonly onSent?: (payload: {kind: 'voice' | 'quick'; text?: string; durationSec?: number; uri?: string}) => void;
}

const MAX_REPLY_SEC = 30;

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * 2-스텝 안전 음성 답장 (FAMILY-ARCHIVE-BIBLE.md §2.2 · §3.3).
 * - 기본 진입은 'ready'(0:00 / 0:30)이며 녹음 -> 미리듣기 / 다시 말하기 / 보내기 2단계로 오발송을 방지한다.
 * - 상단 52px 사진 맥락 스트립 + 실시간 파형 + 발신자 관계별 1탭 간편 인사 2종 자동 분기.
 */
export function SafeVoiceReplyScreen({
  entry = STAGE_A_LIVING_FRAME_ENTRIES[0],
  initialStep = 'ready',
  initialRecordedSec = 0,
  initialSilentDetected = false,
  initialPermissionDenied = false,
  syncAdapter,
  onBack,
  onSent,
}: SafeVoiceReplyProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const resolvedReduceMotion = useResolvedReduceMotion();
  const [step, setStep] = useState<VoiceReplyStep>(initialStep);
  const [recordedSec, setRecordedSec] = useState(initialRecordedSec);
  const [recordedUri, setRecordedUri] = useState<string | undefined>(undefined);
  const [silentDetected, setSilentDetected] = useState(initialSilentDetected);
  const [guardNotice, setGuardNotice] = useState<string | null>(null);
  const [interruptedPending, setInterruptedPending] = useState(false);
  const [interruptedBanner, setInterruptedBanner] = useState(false);
  const [micPermissionDenied, setMicPermissionDenied] = useState(initialPermissionDenied);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [sentNote, setSentNote] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const stepRef = useRef<VoiceReplyStep>(step);
  stepRef.current = step;
  const interruptedPendingRef = useRef(interruptedPending);
  interruptedPendingRef.current = interruptedPending;
  const playerRef = useRef<VoicePlayer | null>(null);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    return () => {
      cancelStageARecording().catch(() => {});
      releaseStageAVoice(playerRef.current).catch(() => {});
      playerRef.current = null;
    };
  }, []);

  // G-E03: 녹음 중 전화 수신 / 화면 꺼짐 / 앱 백그라운드 전환 시 녹음본 임시 보존 + 복귀 안내
  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if (
        (nextState === 'background' || nextState === 'inactive') &&
        stepRef.current === 'recording'
      ) {
        stopStageARecording()
          .then(res => {
            if (res.mode === 'native') {
              setRecordedUri(res.uri);
              if (res.durationSec) {
                setRecordedSec(res.durationSec);
              }
            }
          })
          .catch(() => {});
        setInterruptedPending(true);
        setStep('preview');
      } else if (nextState === 'active' && interruptedPendingRef.current) {
        setInterruptedPending(false);
        setInterruptedBanner(true);
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (step !== 'recording') {
      return undefined;
    }
    const timer = setInterval(() => {
      setRecordedSec(prev => {
        if (prev + 1 >= MAX_REPLY_SEC) {
          stopStageARecording().catch(() => {});
          setStep('preview');
          return MAX_REPLY_SEC;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  const relationReplies = getRelationQuickReplies(entry.relation);
  const recipient = toRecipientLabel(entry.senderName, relationReplies.useFriendlyNameSuffix);
  const fullRecipient = `${entry.senderRoleLabel} ${recipient}`;

  const handleStartRecord = async () => {
    await stopStageAVoice(playerRef.current);
    setPreviewPlaying(false);
    setSentNote(null);
    setGuardNotice(null);
    setInterruptedBanner(false);
    setInterruptedPending(false);
    setSilentDetected(false);
    setMicPermissionDenied(false);
    sendingRef.current = false;
    setRecordedUri(undefined);
    setRecordedSec(0);
    setStep('recording');
    try {
      const started = await startStageARecording(MAX_REPLY_SEC * 1000);
      if (started.mode === 'permission_denied') {
        setStep('ready');
        setMicPermissionDenied(true);
      }
    } catch {
      setStep('ready');
      setMicPermissionDenied(true);
    }
  };

  const handleStopRecord = async () => {
    const result = await stopStageARecording();
    if (result.mode === 'native') {
      setRecordedUri(result.uri);
      if (result.durationSec) {
        setRecordedSec(result.durationSec);
      }
    } else {
      setRecordedSec(prev => (prev > 0 ? prev : 3));
    }
    setStep('preview');
  };

  const handleTogglePreview = async () => {
    if (previewPlaying) {
      await stopStageAVoice(playerRef.current);
      setPreviewPlaying(false);
      return;
    }
    setPreviewPlaying(true);
    await playStageAVoice(
      playerRef.current,
      recordedUri ?? STAGE_A_DEMO_VOICE_URI,
      Math.max(1, recordedSec),
      1.0,
    );
  };

  const handleSendVoice = () => {
    // G-E04: 0~1초 실수 녹음 및 완전 무음 녹음 전송 전 차단 + 재녹음 안내
    const quality = validateRecordingQuality({
      durationSec: recordedSec,
      isSilent: silentDetected,
    });
    if (!quality.ok) {
      setGuardNotice(quality.message);
      return;
    }
    // G-E05: 연타 멱등 가드
    if (sendingRef.current) {
      return;
    }
    sendingRef.current = true;
    setGuardNotice(null);
    setInterruptedBanner(false);
    stopStageAVoice(playerRef.current).catch(() => {});
    setPreviewPlaying(false);
    triggerTactileHaptic('recordSave', {reduceMotion: Boolean(resolvedReduceMotion)});
    setSentNote(`${fullRecipient} 목소리 답장을 보냈어요`);
    setStep('sent');
    adapter
      .recordParentReply?.({
        familyId: adapter.getSnapshot().familyProfile?.familyId ?? 'family-gahwa-1',
        kind: 'voice',
        text: `${fullRecipient} 보낸 따뜻한 목소리 답장`,
        durationSec: Math.max(1, recordedSec),
        voiceUri: recordedUri ?? STAGE_A_DEMO_VOICE_URI,
        targetId: entry.id,
      })
      .catch(() => {});
    onSent?.({kind: 'voice', durationSec: recordedSec, uri: recordedUri});
  };

  const handleQuickReply = (text: string) => {
    stopStageAVoice(playerRef.current).catch(() => {});
    setPreviewPlaying(false);
    triggerTactileHaptic('recordSave', {reduceMotion: Boolean(resolvedReduceMotion)});
    setSentNote(`${fullRecipient} "${text}" 인사를 보냈어요`);
    setStep('sent');
    adapter
      .recordParentReply?.({
        familyId: adapter.getSnapshot().familyProfile?.familyId ?? 'family-gahwa-1',
        kind: 'quick',
        text,
        targetId: entry.id,
      })
      .catch(() => {});
    onSent?.({kind: 'quick', text});
  };

  const header = (
    <View style={styles.topBar}>
      <StageAButton
        testID="voice-reply-back"
        label="액자로"
        icon="chevronLeft"
        variant="paper"
        minHeight={52}
        elder
        onPress={onBack}
        style={styles.backBtn}
      />
      <View style={styles.recipientWrap}>
        <StageAText role="elderLabel" tone="walnut" testID="voice-reply-recipient">
          {fullRecipient}
        </StageAText>
      </View>
    </View>
  );

  return (
    <StageAScreen testID="parent-safe-voice-reply" header={header} contentPadding={20} gap={16}>
      <StageACard tone="white" padding={14} gap={10} testID="voice-reply-context">
        <View style={styles.contextRow}>
          <View style={styles.thumbBox}>
            <StageAPhoto
              source={entry.photo}
              aspectRatio={1}
              radius={10}
              accessibilityLabel={entry.photoAlt}
            />
          </View>
          <View style={styles.contextTextCol}>
            <StageAText role="elderBody" tone="primary">
              {entry.caption}
            </StageAText>
          </View>
        </View>
      </StageACard>

      <StageACard
        tone={step === 'recording' ? 'recordSoft' : 'white'}
        padding={18}
        gap={14}
        testID="voice-reply-recorder-card">
        {micPermissionDenied ? (
          <ElderPermissionGuideCard
            permission="microphone"
            onRetry={() => {
              setMicPermissionDenied(false);
              handleStartRecord().catch(() => {});
            }}
            onDismiss={() => setMicPermissionDenied(false)}
          />
        ) : null}

        {interruptedBanner ? (
          <StageACard tone="sage" padding={14} gap={8} testID="voice-reply-interrupted-banner">
            <StageAText role="elderLabel" tone="pine">
              잠깐 멈췄어요. 이어서 들으시겠어요?
            </StageAText>
            <StageAText role="elderBody" tone="muted">
              지금까지 말씀하신 목소리가 안전하게 보관돼 있어요
            </StageAText>
          </StageACard>
        ) : null}

        <View style={styles.counterRow}>
          <StageAText role="elderLabel" tone={step === 'recording' ? 'record' : 'pine'}>
            {step === 'recording'
              ? '목소리를 담고 있어요'
              : step === 'preview'
                ? '들어 보고 보내세요'
                : step === 'sent'
                  ? '답장을 잘 보냈어요'
                  : '편하게 말씀해 주세요'}
          </StageAText>
          <StageAText role="elderCounter" tone="walnut" testID="voice-reply-timer">
            {`${formatTimer(recordedSec)} / 0:30`}
          </StageAText>
        </View>

        <StageAWaveform
          testID="voice-reply-waveform"
          active={step === 'recording' || previewPlaying}
          tone={step === 'recording' ? 'record' : 'pine'}
        />

        {step === 'ready' ? (
          <StageAButton
            testID="voice-reply-start-btn"
            label="눌러서 말하기"
            icon="mic"
            variant="pine"
            minHeight={64}
            elder
            onPress={() => {
              handleStartRecord().catch(() => {});
            }}
          />
        ) : null}

        {step === 'recording' ? (
          <StageAButton
            testID="voice-reply-stop-btn"
            label="말하기 마침"
            icon="check"
            variant="record"
            minHeight={64}
            elder
            onPress={() => {
              handleStopRecord().catch(() => {});
            }}
          />
        ) : null}

        {step === 'preview' ? (
          <View style={styles.previewActions}>
            <StageAText role="elderBody" tone="muted">
              목소리가 잘 담겼어요. 들어 보고 보내세요
            </StageAText>
            {guardNotice ? (
              <View accessibilityLiveRegion="polite">
                <StageAText
                  role="elderLabel"
                  tone="record"
                  testID="voice-reply-guard-notice">
                  {`${guardNotice} 다시 말하기를 눌러 편하게 말씀해 주세요`}
                </StageAText>
              </View>
            ) : null}
            <View style={styles.twoColRow}>
              <StageAButton
                testID="voice-reply-listen-btn"
                label={previewPlaying ? '멈추기' : '미리듣기'}
                icon={previewPlaying ? 'pause' : 'volume'}
                variant="sage"
                minHeight={58}
                elder
                onPress={() => {
                  handleTogglePreview().catch(() => {});
                }}
                style={styles.halfBtn}
              />
              <StageAButton
                testID="voice-reply-retry-btn"
                label="다시 말하기"
                icon="rotateCcw"
                variant="paper"
                minHeight={58}
                elder
                onPress={() => {
                  handleStartRecord().catch(() => {});
                }}
                style={styles.halfBtn}
              />
            </View>
            <StageAButton
              testID="voice-reply-send-btn"
              label={`${recipient} 보내기`}
              icon="send"
              variant="pine"
              minHeight={64}
              elder
              onPress={handleSendVoice}
            />
          </View>
        ) : null}

        {step === 'sent' && sentNote ? (
          <View style={styles.sentBox} testID="voice-reply-sent-banner">
            <StageAText role="elderCaption" tone="pine">
              {sentNote}
            </StageAText>
            <StageAButton
              testID="voice-reply-more-btn"
              label="한 번 더 말하기"
              icon="mic"
              variant="outline"
              minHeight={56}
              elder
              onPress={() => {
                handleStartRecord().catch(() => {});
              }}
            />
          </View>
        ) : null}
      </StageACard>

      <StageADivider />

      <View style={styles.quickSection} testID="voice-reply-quick-section">
        <StageAText role="elderLabel" tone="walnut">
          {`말하지 않고 바로 전하기 (${fullRecipient})`}
        </StageAText>
        <View style={styles.quickButtons}>
          {relationReplies.primaryTwo.map((phrase, idx) => (
            <StageAButton
              key={phrase}
              testID={`voice-reply-quick-${idx}`}
              label={phrase}
              variant="sage"
              minHeight={58}
              elder
              onPress={() => handleQuickReply(phrase)}
            />
          ))}
        </View>
      </View>
    </StageAScreen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  backBtn: {paddingHorizontal: 14},
  recipientWrap: {flex: 1, alignItems: 'flex-end'},
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumbBox: {
    width: 52,
    minHeight: 52,
  },
  contextTextCol: {flex: 1},
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  previewActions: {gap: 12},
  twoColRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  halfBtn: {flex: 1, minWidth: 140, paddingHorizontal: 10},
  sentBox: {gap: 12},
  quickSection: {gap: 12},
  quickButtons: {gap: 12},
});
