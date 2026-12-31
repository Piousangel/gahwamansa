import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, useWindowDimensions, View} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {STAGE_A_DEMO_VOICE_URI, STAGE_A_PHOTOS} from '../../data/stageADemoData';
import {
  LIFE_STORY_CHAPTERS,
  SUNDAY_LIFE_QUESTIONS_52,
  type LifeStoryChapterId,
} from '../../data/sundayLifeQuestions52';
import {kstDateLine} from '../../lib/kstDate';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {
  getSundayStoryMeta,
  resolveNextSundayStoryWeek,
  selectSundayStoryWeek,
} from '../../shared/sundayStoryEngine';
import {
  cancelStageARecording,
  createSafeStageAPlayer,
  playStageAVoice,
  releaseStageAVoice,
  startStageARecording,
  stopStageARecording,
  stopStageAVoice,
} from '../../shared/stageAMedia';
import {GHDS_COLORS, GHDS_DURATIONS, GHDS_SPACING} from '../../design-system';
import {roundScale} from '../../ui/bigText';
import {
  StageAButton,
  StageACard,
  StageAPhoto,
  StageAScreen,
  StageAText,
  StageATouchChip,
  StageAWaveform,
} from '../../ui/stageA/Primitives';
import {AmberBreathRing} from '../../ui/tactile/AmberBreathRing';
import {WarmSealCelebrationBanner} from '../../ui/tactile/WarmSealCelebrationBanner';

export type InterviewRecordState = 'idle' | 'recording' | 'recorded' | 'saved';

export interface SundayInterviewProps {
  readonly initialWeek?: number;
  readonly focusNonce?: number | string;
  readonly initialRecordState?: InterviewRecordState;
  readonly initialDurationSec?: number;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onBack?: () => void;
  readonly onOpenArchive?: () => void;
}

const MAX_INTERVIEW_SEC = GHDS_DURATIONS.interviewMaxDurationMs / GHDS_DURATIONS.interviewTickMs;
const SUNDAY_LARGE_FONT_PHOTO_H = 116;
const SUNDAY_COMPACT_MAX_W = 520;

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * 매주 일요일 1분 구술 인생 인터뷰 (FAMILY-ARCHIVE-BIBLE.md §1.2 해자 2 · 제4장 52선 직연동).
 * - 기본 진입은 'idle'(0:00 / 3:00), 전 가족 무료, 실제 녹음 상한 3:00 개방.
 * - 부모 화면 타자 부담 0%: "자녀가 오타를 다듬어 드려요 · 영구 보관".
 */
export function SundayInterviewScreen({
  initialWeek,
  focusNonce,
  initialRecordState = 'idle',
  initialDurationSec = 0,
  syncAdapter,
  onBack,
  onOpenArchive,
}: SundayInterviewProps) {
  const {width: winW, fontScale: rawFontScale} = useWindowDimensions();
  const fontScale = roundScale(rawFontScale);
  const isLargeFont = fontScale >= 1.5 && winW > 0 && winW < SUNDAY_COMPACT_MAX_W;
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [week, setWeek] = useState(() =>
    initialWeek === undefined
      ? selectSundayStoryWeek().week
      : getSundayStoryMeta(initialWeek).week,
  );
  const [recordState, setRecordState] = useState<InterviewRecordState>(initialRecordState);
  const [durationSec, setDurationSec] = useState(initialDurationSec);
  const [recordedUri, setRecordedUri] = useState<string | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const playerRef = useRef<VoicePlayer | null>(null);
  const prevSelectionRef = useRef<{week?: number; nonce?: number | string}>({
    week: initialWeek,
    nonce: focusNonce,
  });
  const recordSeqRef = useRef(0);
  const recordedAtMsRef = useRef(Date.now());

  useEffect(() => {
    if (
      initialWeek === prevSelectionRef.current.week &&
      focusNonce === prevSelectionRef.current.nonce
    ) {
      return;
    }
    prevSelectionRef.current = {week: initialWeek, nonce: focusNonce};
    if (initialWeek !== undefined) {
      stopStageAVoice(playerRef.current).catch(() => {});
      cancelStageARecording().catch(() => {});
      setWeek(getSundayStoryMeta(initialWeek).week);
      setPlaying(false);
      setRecordState('idle');
      setDurationSec(0);
      setRecordedUri(undefined);
    }
  }, [initialWeek, focusNonce]);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    return () => {
      cancelStageARecording().catch(() => {});
      releaseStageAVoice(playerRef.current).catch(() => {});
      playerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (recordState !== 'recording') {
      return undefined;
    }
    const timer = setInterval(() => {
      setDurationSec(prev => {
        if (prev + 1 >= MAX_INTERVIEW_SEC) {
          stopStageARecording().catch(() => {});
          setRecordState('recorded');
          return MAX_INTERVIEW_SEC;
        }
        return prev + 1;
      });
    }, GHDS_DURATIONS.interviewTickMs);
    return () => clearInterval(timer);
  }, [recordState]);

  const currentStory = getSundayStoryMeta(week);

  const handleSelectChapter = (chapterId: LifeStoryChapterId) => {
    const chapter = LIFE_STORY_CHAPTERS.find(ch => ch.id === chapterId);
    if (chapter) {
      stopStageAVoice(playerRef.current).catch(() => {});
      setWeek(chapter.weekRange[0]);
      setPlaying(false);
    }
  };

  const handlePrevWeek = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    setPlaying(false);
    setWeek(w => resolveNextSundayStoryWeek(w, 'prev').week);
  };

  const handleNextWeek = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    setPlaying(false);
    setWeek(w => resolveNextSundayStoryWeek(w, 'skip').week);
  };

  const handleStartRecord = async () => {
    await stopStageAVoice(playerRef.current);
    setPlaying(false);
    setRecordedUri(undefined);
    setDurationSec(0);
    recordSeqRef.current += 1;
    recordedAtMsRef.current = Date.now();
    setRecordState('recording');
    await startStageARecording(GHDS_DURATIONS.interviewMaxDurationMs);
  };

  const handleStopRecord = async () => {
    const result = await stopStageARecording();
    if (result.mode === 'native') {
      setRecordedUri(result.uri);
      if (result.durationSec) {
        setDurationSec(result.durationSec);
      }
    } else {
      setDurationSec(prev => (prev > 0 ? prev : 1));
    }
    setRecordState('recorded');
  };

  const handleTogglePlay = async () => {
    if (playing) {
      await stopStageAVoice(playerRef.current);
      setPlaying(false);
      return;
    }
    setPlaying(true);
    await playStageAVoice(
      playerRef.current,
      recordedUri ?? STAGE_A_DEMO_VOICE_URI,
      Math.max(1, durationSec),
      1.0,
    );
  };

  const header = (
    <View style={styles.topBar}>
      <StageAButton
        testID="sunday-back-btn"
        label="액자로"
        icon="chevronLeft"
        variant="paper"
        minHeight={isLargeFont ? GHDS_SPACING.touchElderPrimary : GHDS_SPACING.touchElderSecondary}
        elder
        onPress={onBack}
        style={[styles.topBtn, isLargeFont ? styles.topBtnLargeFont : null]}
      />
      <StageAButton
        testID="sunday-archive-btn"
        label="지난 기록"
        trailingIcon="chevronRight"
        variant="sage"
        minHeight={isLargeFont ? GHDS_SPACING.touchElderPrimary : GHDS_SPACING.touchElderSecondary}
        elder
        onPress={onOpenArchive}
        style={[styles.topBtn, isLargeFont ? styles.topBtnLargeFont : null]}
      />
    </View>
  );

  return (
    <StageAScreen
      testID="parent-sunday-interview"
      header={header}
      contentPadding={GHDS_SPACING.s5}
      gap={GHDS_SPACING.s4}>
      <View style={styles.chapterBlock}>
        <StageAText role="elderLabel" tone="pine" testID="sunday-chapter-heading">
          {`일요일 인생 이야기 · ${week} / ${SUNDAY_LIFE_QUESTIONS_52.length}주`}
        </StageAText>
        <View
          testID="sunday-chapter-grid"
          style={[styles.chapterGrid, isLargeFont ? styles.chapterGridLargeFont : null]}>
          {LIFE_STORY_CHAPTERS.map(ch => (
            <StageATouchChip
              key={ch.id}
              testID={`sunday-chapter-${ch.id}`}
              label={ch.seasonLabel}
              selected={currentStory.chapterId === ch.id}
              minHeight={isLargeFont ? GHDS_SPACING.touchElderPrimary : GHDS_SPACING.touchElderSecondary}
              elder
              onPress={() => handleSelectChapter(ch.id)}
              style={isLargeFont ? styles.chapterCellLargeFont : styles.chapterCell}
            />
          ))}
        </View>
      </View>

      {recordState !== 'saved' ? (
        <StageAPhoto
          testID="sunday-editorial-photo"
          source={STAGE_A_PHOTOS.sundayMorningTeacup}
          aspectRatio={isLargeFont ? undefined : 2.4}
          height={isLargeFont ? SUNDAY_LARGE_FONT_PHOTO_H : undefined}
          accessibilityLabel="따뜻한 일요일 아침 찻잔이 놓인 고요한 식탁 사진"
        />
      ) : null}

      <StageACard
        tone="white"
        padding={GHDS_SPACING.s45}
        gap={GHDS_SPACING.touchGapMin}
        testID="sunday-question-card">
        <StageAText role="elderLabel" tone="pine" testID="sunday-season-holiday-badge">
          {`${currentStory.seasonLabel} · ${currentStory.holidayTag}`}
        </StageAText>
        <StageAText role="elderBody" tone="walnut">
          {currentStory.chapterTitle}
        </StageAText>
        <StageAText role="elderQuestion" tone="primary" testID="sunday-question-text">
          {currentStory.parentQuestion}
        </StageAText>
        <StageAText role="elderBody" tone="muted" testID="sunday-question-hint">
          {`떠올려 보기 · ${currentStory.hint}`}
        </StageAText>
        <StageAText role="elderBody" tone="muted" testID="sunday-guilt-free-note">
          어느 질문이든 건너뛰고 편한 계절부터 들려주세요
        </StageAText>
        <View style={[styles.weekNavRow, isLargeFont ? styles.stackedRowLargeFont : null]}>
          <StageAButton
            testID="sunday-prev-week"
            label="이전 질문"
            icon="chevronLeft"
            variant="paper"
            minHeight={isLargeFont ? GHDS_SPACING.touchElderPrimary : GHDS_SPACING.touchElderSecondary}
            elder
            onPress={handlePrevWeek}
            style={isLargeFont ? styles.fullWidthBtnLargeFont : styles.weekNavBtn}
          />
          <StageAButton
            testID="sunday-next-week"
            label="다른 질문"
            trailingIcon="chevronRight"
            variant="paper"
            minHeight={isLargeFont ? GHDS_SPACING.touchElderPrimary : GHDS_SPACING.touchElderSecondary}
            elder
            onPress={handleNextWeek}
            style={isLargeFont ? styles.fullWidthBtnLargeFont : styles.weekNavBtn}
          />
        </View>
      </StageACard>

      <StageACard
        tone={recordState === 'recording' ? 'recordSoft' : 'sage'}
        padding={GHDS_SPACING.s45}
        gap={GHDS_SPACING.touchGapMin}
        testID="sunday-recorder-card">
        <View style={styles.recorderTopRow}>
          <StageAText
            role="elderLabel"
            tone={recordState === 'recording' ? 'record' : 'pine'}
            style={styles.shrinkText}>
            {recordState === 'recording'
              ? '이야기를 듣고 있어요'
              : recordState === 'saved'
                ? '가족 책자에 영구 보관됐어요'
                : '편하게 말씀해 주세요'}
          </StageAText>
          <StageAText
            role="elderCounter"
            tone="walnut"
            testID="sunday-timer"
            style={styles.shrinkText}>
            {`${formatDuration(durationSec)} / 3:00`}
          </StageAText>
        </View>

        <AmberBreathRing
          testID="sunday-amber-breath-ring"
          mode={recordState === 'recording' ? 'recording' : playing ? 'playing' : 'idle'}
          intensity={recordState === 'recording' ? 0.9 : playing ? 0.72 : 0.25}
          statusLabelOverride={
            recordState === 'saved' ? '이야기가 소중히 보관되었어요' : undefined
          }
          elder
          embedded
        />

        <StageAWaveform
          active={recordState === 'recording' || playing}
          tone={recordState === 'recording' ? 'record' : 'pine'}
        />

        <StageAText role="elderBody" tone="muted" testID="sunday-reassure">
          자녀가 오타를 다듬어 드려요 · 영구 보관
        </StageAText>

        {recordState === 'idle' ? (
          <StageAButton
            testID="sunday-start-record"
            label="이야기 녹음 시작"
            icon="mic"
            variant="pine"
            minHeight={GHDS_SPACING.touchElderRecord}
            elder
            onPress={() => {
              handleStartRecord().catch(() => {});
            }}
          />
        ) : null}

        {recordState === 'recording' ? (
          <StageAButton
            testID="sunday-stop-record"
            label="이야기 마침"
            icon="check"
            variant="record"
            minHeight={GHDS_SPACING.touchElderRecord}
            elder
            onPress={() => {
              handleStopRecord().catch(() => {});
            }}
          />
        ) : null}

        {recordState === 'recorded' ? (
          <View style={styles.actionStack}>
            <View style={[styles.twoColRow, isLargeFont ? styles.stackedRowLargeFont : null]}>
              <StageAButton
                testID="sunday-listen-btn"
                label={playing ? '멈추기' : '목소리 듣기'}
                icon={playing ? 'pause' : 'volume'}
                variant="paper"
                minHeight={GHDS_SPACING.touchElderPrimary}
                elder
                onPress={() => {
                  handleTogglePlay().catch(() => {});
                }}
                style={isLargeFont ? styles.fullWidthBtnLargeFont : styles.weekNavBtn}
              />
              <StageAButton
                testID="sunday-retry-btn"
                label="다시 말하기"
                icon="rotateCcw"
                variant="paper"
                minHeight={GHDS_SPACING.touchElderPrimary}
                elder
                onPress={() => {
                  handleStartRecord().catch(() => {});
                }}
                style={isLargeFont ? styles.fullWidthBtnLargeFont : styles.weekNavBtn}
              />
            </View>
            <StageAButton
              testID="sunday-save-btn"
              label="영구 보관하기"
              icon="check"
              variant="pine"
              minHeight={GHDS_SPACING.touchElderRecord}
              elder
              onPress={() => {
                stopStageAVoice(playerRef.current).catch(() => {});
                setPlaying(false);
                setRecordState('saved');
                recordSeqRef.current += 1;
                const seq = recordSeqRef.current;
                const recordedAtMs = recordedAtMsRef.current || Date.now();
                adapter
                  .saveSundayInterview({
                    idempotencyKey: `sunday-w${currentStory.week}-${seq}-${recordedAtMs}`,
                    familyId: 'family-gahwa-1',
                    week: currentStory.week,
                    chapterTitle: currentStory.chapterTitle,
                    question: currentStory.parentQuestion,
                    recordedDate: kstDateLine(),
                    durationSec: Math.max(1, durationSec),
                    rawTranscript: `${currentStory.parentQuestion} (${currentStory.hint})`,
                  })
                  .catch(() => {});
              }}
            />
          </View>
        ) : null}

        {recordState === 'saved' ? (
          <View style={styles.actionStack}>
            <WarmSealCelebrationBanner
              testID="sunday-saved-seal-banner"
              kind="sunday_saved"
              visible
              elder
            />
            <StageAButton
              testID="sunday-record-another"
              label="이야기 더 보태기"
              icon="mic"
              variant="outline"
              minHeight={GHDS_SPACING.touchElderPrimary}
              elder
              onPress={() => {
                handleStartRecord().catch(() => {});
              }}
              style={styles.savedRecordBtn}
            />
          </View>
        ) : null}

        <StageAText role="elderBody" tone="pine">
          남기신 목소리는 가족 모두가 언제든 다시 들을 수 있어요
        </StageAText>
      </StageACard>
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
  topBtn: {paddingHorizontal: 14},
  topBtnLargeFont: {flexGrow: 1, minWidth: 140},
  chapterBlock: {gap: 12},
  chapterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  chapterGridLargeFont: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  chapterCell: {
    minWidth: 140,
    flexGrow: 1,
  },
  chapterCellLargeFont: {
    width: '100%',
  },
  weekNavRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingTop: 4,
  },
  stackedRowLargeFont: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  weekNavBtn: {flex: 1, minWidth: 140, paddingHorizontal: 10},
  fullWidthBtnLargeFont: {width: '100%', paddingHorizontal: 14},
  recorderTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  shrinkText: {flexShrink: 1},
  actionStack: {gap: 12},
  savedRecordBtn: {backgroundColor: GHDS_COLORS.hanji.bgPrimary},
  twoColRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 12},
});
