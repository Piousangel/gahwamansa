import React, {useEffect, useRef, useState} from 'react';
import {ScrollView, StyleSheet, useWindowDimensions, View} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {STAGE_A_DEMO_VOICE_URI} from '../../data/stageADemoData';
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
import {GHDS_COLORS, GHDS_DURATIONS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {roundScale} from '../../ui/bigText';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {
  StageAButton,
  StageACard,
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
const SUNDAY_COMPACT_MAX_W = 520;

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * 매주 일요일 구술 인생 인터뷰 — GHDS v2.0 (G3-04).
 * - 이중 화살표 바 제거: 단일 헤더(← 액자 / 지난 기록) + 질문 아래 조용한 1줄(다른 질문 듣기 ›).
 * - 저장 완료 시 중복 4문장 제거: 단일 인장 + 1문장("일요일 이야기를 잘 담아 두었어요.").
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
        label="액자"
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
      contentPadding={GHDS_SPACING.s4}
      gap={GHDS_SPACING.s3}>
      <View style={styles.chapterBlock}>
        <StageAText role="elderLabel" tone="pine" testID="sunday-chapter-heading">
          {`일요일 인생 이야기 · ${week} / ${SUNDAY_LIFE_QUESTIONS_52.length}주`}
        </StageAText>
        {isLargeFont ? (
          <View
            testID="sunday-chapter-grid"
            style={[styles.chapterGrid, styles.chapterGridLargeFont]}>
            {LIFE_STORY_CHAPTERS.map(ch => (
              <StageATouchChip
                key={ch.id}
                testID={`sunday-chapter-${ch.id}`}
                label={ch.seasonLabel}
                selected={currentStory.chapterId === ch.id}
                minHeight={GHDS_SPACING.touchElderPrimary}
                elder
                onPress={() => handleSelectChapter(ch.id)}
                style={styles.chapterCellLargeFont}
              />
            ))}
          </View>
        ) : (
          <ScrollView
            testID="sunday-chapter-grid"
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chapterScroll}
            contentContainerStyle={styles.chapterScrollContent}>
            {LIFE_STORY_CHAPTERS.map(ch => (
              <StageATouchChip
                key={ch.id}
                testID={`sunday-chapter-${ch.id}`}
                label={ch.seasonLabel}
                selected={currentStory.chapterId === ch.id}
                minHeight={GHDS_SPACING.touchMin}
                elder
                onPress={() => handleSelectChapter(ch.id)}
                style={styles.chapterChipCompact}
              />
            ))}
          </ScrollView>
        )}
      </View>

      <StageACard
        tone="white"
        padding={GHDS_SPACING.s35}
        gap={GHDS_SPACING.s2}
        testID="sunday-question-card">
        <StageAText role="elderLabel" tone="pine" testID="sunday-season-holiday-badge">
          {`${currentStory.seasonLabel} · ${currentStory.holidayTag}`}
        </StageAText>
        <StageAText role="elderQuestion" tone="primary" testID="sunday-question-text">
          {currentStory.parentQuestion}
        </StageAText>
        <StageAText role="elderBody" tone="muted" testID="sunday-question-hint">
          {`떠올려 보기 · ${currentStory.hint}`}
        </StageAText>
        <View style={styles.weekNavRow}>
          <GhdsPressable
            testID="sunday-next-week"
            accessibilityRole="button"
            accessibilityLabel="다른 질문 듣기"
            pressedFeedback="surface"
            onPress={handleNextWeek}
            style={[
              styles.quietNextLink,
              isLargeFont ? styles.quietNextLinkLargeFont : null,
            ]}>
            <GhdsText role="elderBody" tone="secondary">
              다른 질문 듣기 ›
            </GhdsText>
          </GhdsPressable>
        </View>
      </StageACard>

      {recordState === 'saved' ? (
        <View testID="sunday-recorder-card" style={styles.actionStack}>
          <WarmSealCelebrationBanner
            testID="sunday-saved-seal-banner"
            kind="sunday_saved"
            titleOverride="일요일 이야기를 잘 담아 두었어요."
            subtitleOverride=""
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
      ) : (
        <StageACard
          tone={recordState === 'recording' ? 'recordSoft' : 'sage'}
          padding={GHDS_SPACING.s35}
          gap={GHDS_SPACING.s2}
          testID="sunday-recorder-card">
          <View style={styles.recorderTopRow}>
            <StageAText
              role="elderLabel"
              tone={recordState === 'recording' ? 'record' : 'pine'}
              style={styles.shrinkText}>
              {recordState === 'recording' ? '이야기를 듣고 있어요' : '편하게 말씀해 주세요'}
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
            elder
            embedded
          />

          {recordState === 'recording' || playing ? (
            <StageAWaveform
              active
              tone={recordState === 'recording' ? 'record' : 'pine'}
            />
          ) : null}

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
        </StageACard>
      )}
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
  chapterBlock: {gap: GHDS_SPACING.s2},
  chapterScroll: {marginHorizontal: -GHDS_SPACING.s4},
  chapterScrollContent: {
    flexDirection: 'row',
    gap: GHDS_SPACING.s2,
    paddingHorizontal: GHDS_SPACING.s4,
  },
  chapterChipCompact: {
    paddingHorizontal: GHDS_SPACING.s35,
  },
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
    paddingTop: GHDS_SPACING.s1,
  },
  quietNextLink: {
    minHeight: GHDS_SPACING.touchMin,
    justifyContent: 'center',
    paddingVertical: GHDS_SPACING.s1,
    paddingHorizontal: GHDS_SPACING.s1,
    borderRadius: GHDS_RADIUS.chip,
  },
  quietNextLinkLargeFont: {
    width: '100%',
    minHeight: GHDS_SPACING.touchElderPrimary,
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
