import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {STAGE_A_LIVING_FRAME_ENTRIES, type LivingFrameEntry} from '../../data/stageADemoData';
import {toRecipientLabel} from '../../lib/josa';
import {getRelationQuickReplies} from '../../shared/relationQuickReplies';
import {
  StageAButton,
  StageACard,
  StageADivider,
  StageAPhoto,
  StageAScreen,
  StageAText,
  StageAWaveform,
} from '../../ui/stageA/Primitives';

export type VoiceReplyStep = 'ready' | 'recording' | 'preview' | 'sent';

export interface SafeVoiceReplyProps {
  readonly entry?: LivingFrameEntry;
  readonly initialStep?: VoiceReplyStep;
  readonly initialRecordedSec?: number;
  readonly onBack?: () => void;
  readonly onSent?: (payload: {kind: 'voice' | 'quick'; text?: string; durationSec?: number}) => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * 2-스텝 안전 음성 답장 (FAMILY-ARCHIVE-BIBLE.md §2.2 · §3.3).
 * - 녹음 -> 미리듣기 / 다시 말하기 / 보내기 2단계 구조로 오발송 방지.
 * - 상단 48px 사진 맥락 스트립 + 실시간 파형 + 0:06 / 0:30 카운터.
 * - 발신자 관계(친자녀 반말 / 사위·며느리 해요체 / 손주 애정체) 자동 1탭 간편 인사 2종.
 */
export function SafeVoiceReplyScreen({
  entry = STAGE_A_LIVING_FRAME_ENTRIES[0],
  initialStep = 'preview',
  initialRecordedSec = 6,
  onBack,
  onSent,
}: SafeVoiceReplyProps) {
  const [step, setStep] = useState<VoiceReplyStep>(initialStep);
  const [recordedSec, setRecordedSec] = useState(initialRecordedSec);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [sentNote, setSentNote] = useState<string | null>(null);

  const relationReplies = getRelationQuickReplies(entry.relation);
  const recipient = toRecipientLabel(entry.senderName, relationReplies.useFriendlyNameSuffix);
  const fullRecipient = `${entry.senderRoleLabel} ${recipient}`;

  const handleStartRecord = () => {
    setPreviewPlaying(false);
    setSentNote(null);
    setStep('recording');
    setRecordedSec(6);
  };

  const handleStopRecord = () => {
    setStep('preview');
  };

  const handleSendVoice = () => {
    setPreviewPlaying(false);
    setSentNote(`${fullRecipient} 목소리 답장을 보냈어요`);
    setStep('sent');
    onSent?.({kind: 'voice', durationSec: recordedSec});
  };

  const handleQuickReply = (text: string) => {
    setPreviewPlaying(false);
    setSentNote(`${fullRecipient} "${text}" 인사를 보냈어요`);
    setStep('sent');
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
    <StageAScreen testID="parent-safe-voice-reply" header={header} contentPadding={18} gap={14}>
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
            onPress={handleStartRecord}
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
            onPress={handleStopRecord}
          />
        ) : null}

        {step === 'preview' ? (
          <View style={styles.previewActions}>
            <StageAText role="elderBody" tone="muted">
              목소리가 잘 담겼어요. 들어 보고 보내세요
            </StageAText>
            <View style={styles.twoColRow}>
              <StageAButton
                testID="voice-reply-listen-btn"
                label={previewPlaying ? '멈추기' : '미리듣기'}
                icon={previewPlaying ? 'pause' : 'volume'}
                variant="sage"
                minHeight={58}
                elder
                onPress={() => setPreviewPlaying(v => !v)}
                style={styles.halfBtn}
              />
              <StageAButton
                testID="voice-reply-retry-btn"
                label="다시 말하기"
                icon="rotateCcw"
                variant="paper"
                minHeight={58}
                elder
                onPress={handleStartRecord}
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
              onPress={handleStartRecord}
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
    gap: 10,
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
    gap: 10,
  },
  halfBtn: {flex: 1, paddingHorizontal: 10},
  sentBox: {gap: 12},
  quickSection: {gap: 10},
  quickButtons: {gap: 10},
});
