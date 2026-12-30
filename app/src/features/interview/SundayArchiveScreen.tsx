import React, {useEffect, useMemo, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import type {SundayInterviewArchiveItem} from '../../data/stageADemoData';
import {LIFE_STORY_CHAPTERS, type LifeStoryChapterId} from '../../data/sundayLifeQuestions52';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {
  createSafeStageAPlayer,
  playStageAVoice,
  releaseStageAVoice,
  stopStageAVoice,
} from '../../shared/stageAMedia';
import {
  getSundayStoryMeta,
  summarizeSundayShelfProgress,
} from '../../shared/sundayStoryEngine';
import {
  StageAButton,
  StageACard,
  StageAScreen,
  StageAText,
  StageATouchChip,
  StageAWaveform,
} from '../../ui/stageA/Primitives';

export interface SundayArchiveScreenProps {
  readonly items?: readonly SundayInterviewArchiveItem[];
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onBack?: () => void;
  readonly onOpenWeek?: (week: number) => void;
}

/**
 * 어르신 일요일 인생 이야기 지난 기록 목록 (Stage A + Wave 6B-2).
 * - 전 텍스트 >= 20px, 200% 큰글씨 허용, 52~60px 터치 타깃, gap >= 12dp, WCAG AAA.
 * - items 미전달 시 getSharedFamilySyncAdapter()를 구독해 방금 저장한 이야기도 즉시 반영한다.
 */
export function SundayArchiveScreen({
  items,
  syncAdapter,
  onBack,
  onOpenWeek,
}: SundayArchiveScreenProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [syncedItems, setSyncedItems] = useState<readonly SundayInterviewArchiveItem[]>(
    () => adapter.getSnapshot().sundayArchive,
  );
  const [playingWeek, setPlayingWeek] = useState<number | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<LifeStoryChapterId | null>(null);
  const playerRef = useRef<VoicePlayer | null>(null);

  useEffect(() => {
    setSyncedItems(adapter.getSnapshot().sundayArchive);
    return adapter.subscribe(snap => {
      setSyncedItems(snap.sundayArchive);
    });
  }, [adapter]);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    return () => {
      releaseStageAVoice(playerRef.current).catch(() => {});
      playerRef.current = null;
    };
  }, []);

  const activeItems = items ?? syncedItems;
  const shelfSummary = useMemo(() => summarizeSundayShelfProgress(activeItems), [activeItems]);
  const visibleItems = useMemo(() => {
    if (selectedChapter === null) {
      return activeItems;
    }
    return activeItems.filter(item => getSundayStoryMeta(item.week).chapterId === selectedChapter);
  }, [activeItems, selectedChapter]);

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
      <StageACard tone="sage" padding={18} gap={10} testID="sunday-archive-summary-card">
        <StageAText role="elderLabel" tone="pine" testID="sunday-archive-summary">
          {shelfSummary.headline}
        </StageAText>
        <StageAText role="elderBody" tone="muted">
          남겨 두신 목소리는 가족 모두가 언제든 다시 들을 수 있어요
        </StageAText>
      </StageACard>

      <View style={styles.filterRow} testID="sunday-archive-season-filters">
        <StageATouchChip
          testID="sunday-archive-filter-all"
          label="전체"
          selected={selectedChapter === null}
          minHeight={52}
          elder
          onPress={() => setSelectedChapter(null)}
          style={styles.filterChip}
        />
        {LIFE_STORY_CHAPTERS.map(ch => (
          <StageATouchChip
            key={ch.id}
            testID={`sunday-archive-filter-${ch.id}`}
            label={ch.seasonLabel}
            selected={selectedChapter === ch.id}
            minHeight={52}
            elder
            onPress={() => setSelectedChapter(ch.id)}
            style={styles.filterChip}
          />
        ))}
      </View>

      {visibleItems.length === 0 ? (
        <StageACard tone="white" padding={18} gap={10} testID="sunday-archive-empty-season">
          <StageAText role="elderBody" tone="muted">
            이 계절의 이야기는 편하신 일요일에 천천히 남겨 보셔도 좋아요
          </StageAText>
        </StageACard>
      ) : null}

      {visibleItems.map(item => {
        const isPlaying = playingWeek === item.week;
        const meta = getSundayStoryMeta(item.week);
        return (
          <StageACard key={item.week} tone="white" padding={18} gap={12} testID={`sunday-archive-item-${item.week}`}>
            <StageAText role="elderLabel" tone="pine" testID={`sunday-archive-badge-${item.week}`}>
              {`${meta.seasonLabel} · ${meta.holidayTag} · ${item.week}주차`}
            </StageAText>
            <StageAText role="elderBody" tone="walnut">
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
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  backBtn: {paddingHorizontal: 14},
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  filterChip: {
    flexGrow: 1,
    minWidth: 110,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  flexBtn: {flex: 1, minWidth: 180, paddingHorizontal: 12},
  sideBtn: {paddingHorizontal: 14},
});
