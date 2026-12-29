import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {STAGE_A_SUNDAY_ARCHIVE, type SundayInterviewArchiveItem} from '../../data/stageADemoData';
import {
  createSafeStageAPlayer,
  playStageAVoice,
  releaseStageAVoice,
  stopStageAVoice,
} from '../../shared/stageAMedia';
import {
  StageAButton,
  StageACard,
  StageAScreen,
  StageAText,
  StageAWaveform,
} from '../../ui/stageA/Primitives';

export interface SundayArchiveScreenProps {
  readonly items?: readonly SundayInterviewArchiveItem[];
  readonly onBack?: () => void;
  readonly onOpenWeek?: (week: number) => void;
}

/**
 * 어르신 일요일 인생 이야기 지난 기록 목록 (Stage A).
 * - 전 텍스트 >= 20px, 52~60px 터치 타깃, WCAG AAA >= 8.77:1.
 * - 저장된 목소리를 언제든 다시 들을 수 있으며, 결제·광고·도장 요소 0건.
 */
export function SundayArchiveScreen({
  items = STAGE_A_SUNDAY_ARCHIVE,
  onBack,
  onOpenWeek,
}: SundayArchiveScreenProps) {
  const [playingWeek, setPlayingWeek] = useState<number | null>(null);
  const playerRef = useRef<VoicePlayer | null>(null);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    return () => {
      releaseStageAVoice(playerRef.current).catch(() => {});
      playerRef.current = null;
    };
  }, []);

  const handleTogglePlay = async (item: SundayInterviewArchiveItem) => {
    if (playingWeek === item.week) {
      await stopStageAVoice(playerRef.current);
      setPlayingWeek(null);
      return;
    }
    setPlayingWeek(item.week);
    await playStageAVoice(playerRef.current, item.voiceUri, item.voiceDurationSec, 1.0);
  };

  const header = (
    <View style={styles.topBar}>
      <StageAButton
        testID="sunday-archive-back"
        label="이야기로"
        icon="chevronLeft"
        variant="paper"
        minHeight={52}
        elder
        onPress={onBack}
        style={styles.backBtn}
      />
      <StageAText role="elderLabel" tone="walnut" accessibilityRole="header">
        지난 이야기
      </StageAText>
    </View>
  );

  return (
    <StageAScreen testID="parent-sunday-archive" header={header} contentPadding={18} gap={14}>
      <StageAText role="elderBody" tone="muted">
        남겨 두신 목소리는 가족 모두가 언제든 다시 들을 수 있어요
      </StageAText>

      {items.map(item => {
        const isPlaying = playingWeek === item.week;
        return (
          <StageACard key={item.week} tone="white" padding={18} gap={12} testID={`sunday-archive-item-${item.week}`}>
            <StageAText role="elderBody" tone="pine">
              {`${item.chapterTitle} · ${item.recordedDate}`}
            </StageAText>
            <StageAText role="elderCaption" tone="primary">
              {item.question}
            </StageAText>
            <StageAText role="elderBody" tone="muted">
              {item.editedTranscript}
            </StageAText>
            {isPlaying ? <StageAWaveform active tone="pine" /> : null}
            <View style={styles.actionRow}>
              <StageAButton
                testID={`sunday-archive-play-${item.week}`}
                label={isPlaying ? '멈추기' : `다시 듣기 (${item.durationLabel})`}
                icon={isPlaying ? 'pause' : 'volume'}
                variant="pine"
                minHeight={56}
                elder
                onPress={() => {
                  handleTogglePlay(item).catch(() => {});
                }}
                style={styles.flexBtn}
              />
              {onOpenWeek ? (
                <StageAButton
                  testID={`sunday-archive-open-${item.week}`}
                  label="더 남기기"
                  variant="sage"
                  minHeight={56}
                  elder
                  onPress={() => onOpenWeek(item.week)}
                  style={styles.sideBtn}
                />
              ) : null}
            </View>
          </StageACard>
        );
      })}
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
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  flexBtn: {flex: 1, minWidth: 180, paddingHorizontal: 12},
  sideBtn: {paddingHorizontal: 14},
});
