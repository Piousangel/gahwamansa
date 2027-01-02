import React, {useEffect, useRef, useState} from 'react';
import {AppState, StyleSheet, useWindowDimensions, View} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {PageTurn} from '../../components/icons/HybridEditorialIcons';
import {STAGE_A_DEMO_VOICE_URI} from '../../data/stageADemoData';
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
import {validateRecordingQuality} from '../../shared/v43EdgeCaseGuards';
import {GHDS_COLORS, GHDS_DURATIONS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {roundScale} from '../../ui/bigText';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {HybridCapsule} from '../../ui/hybrid/HybridPrimitives';
import {useResolvedReduceMotion} from '../../ui/motion';
import {ElderPermissionGuideCard} from '../../ui/stageA/ElderPermissionGuideCard';
import {
  StageAButton,
  StageACard,
  StageAScreen,
  StageAText,
  StageAWaveform,
} from '../../ui/stageA/Primitives';
import {AmberBreathRing} from '../../ui/tactile/AmberBreathRing';
import {triggerTactileHaptic} from '../../ui/tactile/tactileHaptics';
import {WarmSealCelebrationBanner} from '../../ui/tactile/WarmSealCelebrationBanner';

export type InterviewRecordState = 'idle' | 'recording' | 'recorded' | 'saved';

export interface SundayInterviewProps {
  readonly initialWeek?: number;
  readonly focusNonce?: number | string;
  readonly initialRecordState?: InterviewRecordState;
  readonly initialDurationSec?: number;
  readonly initialSilentDetected?: boolean;
  readonly initialPermissionDenied?: boolean;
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
 * 매주 일요일 구술 인생 인터뷰 — v4.3 단순화.
 * - 인지 부하를 주는 `1/52주` 표기와 잘린 4부 가로 탭을 전면 제거했다.
 * - 오직 이번 주 질문 1개(자동 음성 낭독 표시/재생) + 큰 녹음 버튼 + `다른 질문 듣기`만 남긴다.
 * - G-E03(녹음 중 백그라운드 임시 보존), G-E04(0~1초/무음 차단), G-E05(저장 연타 멱등), G-E06(마이크 권한 안내) 내장.
 */
export function SundayInterviewScreen({
  initialWeek,
  focusNonce,
  initialRecordState = 'idle',
  initialDurationSec = 0,
  initialSilentDetected = false,
  initialPermissionDenied = false,
  syncAdapter,
  onBack,
  onOpenArchive,
}: SundayInterviewProps) {
  const {width: winW, fontScale: rawFontScale} = useWindowDimensions();
  const fontScale = roundScale(rawFontScale);
  const isLargeFont = fontScale >= 1.5 && winW > 0 && winW < SUNDAY_COMPACT_MAX_W;
  const resolvedReduceMotion = useResolvedReduceMotion();
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [week, setWeek] = useState(() =>
    initialWeek === undefined
      ? selectSundayStoryWeek().week
      : getSundayStoryMeta(initialWeek).week,
  );
  const [recordState, setRecordState] = useState<InterviewRecordState>(initialRecordState);
  const [durationSec, setDurationSec] = useState(initialDurationSec);
  const [recordedUri, setRecordedUri] = useState<string | undefined>(undefined);
  const [silentDetected, setSilentDetected] = useState(initialSilentDetected);
  const [guardNotice, setGuardNotice] = useState<string | null>(null);
  const [interruptedPending, setInterruptedPending] = useState(false);
  const [interruptedBanner, setInterruptedBanner] = useState(false);
  const [micPermissionDenied, setMicPermissionDenied] = useState(initialPermissionDenied);
  const [readingQuestion, setReadingQuestion] = useState(false);
  const [playing, setPlaying] = useState(false);
  const playerRef = useRef<VoicePlayer | null>(null);
  const prevSelectionRef = useRef<{week?: number; nonce?: number | string}>({
    week: initialWeek,
    nonce: focusNonce,
  });
  const recordSeqRef = useRef(0);
  const recordedAtMsRef = useRef(Date.now());
  const savingRef = useRef(false);
  const recordStateRef = useRef<InterviewRecordState>(recordState);
  recordStateRef.current = recordState;
  const interruptedPendingRef = useRef(interruptedPending);
  interruptedPendingRef.current = interruptedPending;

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
      setReadingQuestion(false);
      setRecordState('idle');
      setDurationSec(0);
      setRecordedUri(undefined);
      setGuardNotice(null);
      setInterruptedBanner(false);
      savingRef.current = false;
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

  // H-2: idle 상태 마운트 및 week 전환 시 이번 주 질문 1회 자동 음성 낭독 (녹음 시작·언마운트 시 즉시 정지)
  useEffect(() => {
    if (recordState !== 'idle') {
      return undefined;
    }
    let alive = true;
    setReadingQuestion(true);
    playStageAVoice(playerRef.current, STAGE_A_DEMO_VOICE_URI, 4, 0.85).catch(() => {
      if (alive) {
        setReadingQuestion(false);
      }
    });
    return () => {
      alive = false;
      stopStageAVoice(playerRef.current).catch(() => {});
    };
  }, [week, recordState]);

  // G-E03: 녹음 중 전화 수신/화면 꺼짐/앱 전환 시 임시 보존 + 복귀 안내
  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if (
        (nextState === 'background' || nextState === 'inactive') &&
        recordStateRef.current === 'recording'
      ) {
        stopStageARecording()
          .then(res => {
            if (res.mode === 'native') {
              setRecordedUri(res.uri);
              if (res.durationSec) {
                setDurationSec(res.durationSec);
              }
            }
          })
          .catch(() => {});
        setInterruptedPending(true);
        setRecordState('recorded');
      } else if (nextState === 'active' && interruptedPendingRef.current) {
        setInterruptedPending(false);
        setInterruptedBanner(true);
      }
    });
    return () => sub.remove();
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

  const handleToggleReadQuestion = async () => {
    if (readingQuestion) {
      await stopStageAVoice(playerRef.current);
      setReadingQuestion(false);
      return;
    }
    setPlaying(false);
    setReadingQuestion(true);
    await playStageAVoice(playerRef.current, STAGE_A_DEMO_VOICE_URI, 4, 0.85);
  };

  const handleNextWeek = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    setPlaying(false);
    setReadingQuestion(false);
    setGuardNotice(null);
    setWeek(w => resolveNextSundayStoryWeek(w, 'skip').week);
  };

  const handleStartRecord = async () => {
    await stopStageAVoice(playerRef.current);
    setPlaying(false);
    setReadingQuestion(false);
    setGuardNotice(null);
    setInterruptedBanner(false);
    setInterruptedPending(false);
    setSilentDetected(false);
    setMicPermissionDenied(false);
    savingRef.current = false;
    setRecordedUri(undefined);
    setDurationSec(0);
    recordSeqRef.current += 1;
    recordedAtMsRef.current = Date.now();
    setRecordState('recording');
    try {
      const started = await startStageARecording(GHDS_DURATIONS.interviewMaxDurationMs);
      if (started.mode === 'permission_denied') {
        setRecordState('idle');
        setMicPermissionDenied(true);
      }
    } catch {
      setRecordState('idle');
      setMicPermissionDenied(true);
    }
  };

  const handleStopRecord = async () => {
    const result = await stopStageARecording();
    if (result.mode === 'native') {
      setRecordedUri(result.uri);
      if (result.durationSec) {
        setDurationSec(result.durationSec);
      }
    } else {
      setDurationSec(prev => (prev > 0 ? prev : 3));
    }
    setRecordState('recorded');
  };

  const handleTogglePlay = async () => {
    if (playing) {
      await stopStageAVoice(playerRef.current);
      setPlaying(false);
      return;
    }
    setReadingQuestion(false);
    setPlaying(true);
    await playStageAVoice(
      playerRef.current,
      recordedUri ?? STAGE_A_DEMO_VOICE_URI,
      Math.max(1, durationSec),
      1.0,
    );
  };

  const handleSaveInterview = () => {
    // G-E04: 0~1초 실수 녹음 및 무음 녹음 저장 전 차단
    const quality = validateRecordingQuality({
      durationSec,
      isSilent: silentDetected,
    });
    if (!quality.ok) {
      setGuardNotice(quality.message);
      return;
    }
    // G-E05: 저장 연타 멱등 가드
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setGuardNotice(null);
    setInterruptedBanner(false);
    stopStageAVoice(playerRef.current).catch(() => {});
    setPlaying(false);
    setReadingQuestion(false);
    setRecordState('saved');
    triggerTactileHaptic('recordSave', {
      reduceMotion: Boolean(resolvedReduceMotion),
    });
    recordSeqRef.current += 1;
    const seq = recordSeqRef.current;
    const recordedAtMs = recordedAtMsRef.current || Date.now();
    adapter
      .saveSundayInterview({
        idempotencyKey: `sunday-w${currentStory.week}-${seq}-${recordedAtMs}`,
        familyId: adapter.getSnapshot().familyProfile?.familyId ?? 'family-gahwa-1',
        week: currentStory.week,
        chapterTitle: currentStory.chapterTitle,
        question: currentStory.parentQuestion,
        recordedDate: kstDateLine(),
        durationSec: Math.max(1, durationSec),
        rawTranscript: `${currentStory.parentQuestion} (${currentStory.hint})`,
      })
      .catch(() => {});
  };

  const topBtnHeight = isLargeFont
    ? GHDS_SPACING.touchElderPrimary
    : GHDS_SPACING.touchElderSecondary;

  const header = (
    <View style={styles.topBar}>
      <HybridCapsule
        testID="sunday-back-btn"
        variant="elderTopPill"
        icon="back"
        iconWeight="bold"
        iconSize={18}
        label="액자"
        onPress={onBack}
        style={[
          styles.topBtn,
          {minHeight: topBtnHeight},
          isLargeFont ? styles.topBtnLargeFont : null,
        ]}
      />
      <HybridCapsule
        testID="sunday-archive-btn"
        variant="elderTopPill"
        label="지난 기록"
        onPress={onOpenArchive}
        style={[
          styles.topBtn,
          {minHeight: topBtnHeight},
          isLargeFont ? styles.topBtnLargeFont : null,
        ]}
      />
    </View>
  );

  return (
    <StageAScreen
      testID="parent-sunday-interview"
      header={header}
      contentPadding={GHDS_SPACING.s4}
      gap={GHDS_SPACING.s35}>
      <StageAText role="elderLabel" tone="pine" testID="sunday-chapter-heading">
        이번 주 일요일 이야기
      </StageAText>

      <StageACard
        tone="white"
        padding={GHDS_SPACING.s45}
        gap={GHDS_SPACING.s3}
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

        <View style={styles.questionControls}>
          <StageAButton
            testID="sunday-question-read-btn"
            label={readingQuestion ? '질문 낭독 멈추기' : '질문 음성으로 듣기'}
            icon={readingQuestion ? 'pause' : 'volume'}
            variant="sage"
            minHeight={GHDS_SPACING.touchElderSecondary}
            elder
            onPress={() => {
              handleToggleReadQuestion().catch(() => {});
            }}
          />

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
              <View style={styles.quietNextInner}>
                <GhdsText role="elderBody" tone="secondary">
                  다른 질문 듣기
                </GhdsText>
                <PageTurn size={16} color={GHDS_COLORS.hanji.textSecondary} weight="bold" />
              </View>
            </GhdsPressable>
          </View>
        </View>
      </StageACard>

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
        <StageACard tone="sage" padding={14} gap={6} testID="sunday-interrupted-banner">
          <StageAText role="elderLabel" tone="pine">
            잠깐 멈췄어요. 이어서 들으시겠어요?
          </StageAText>
          <StageAText role="elderBody" tone="muted">
            지금까지 들려주신 이야기가 안전하게 보관돼 있어요
          </StageAText>
        </StageACard>
      ) : null}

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
          padding={GHDS_SPACING.s4}
          gap={GHDS_SPACING.s3}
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
            statusLabelOverride={
              recordState === 'idle' && !playing ? '버튼을 누르고 천천히 들려주세요' : undefined
            }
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

          {guardNotice ? (
            <View accessibilityLiveRegion="polite">
              <StageAText
                role="elderLabel"
                tone="record"
                testID="sunday-guard-notice">
                {`${guardNotice} 다시 말하기를 눌러 편하게 들려주세요`}
              </StageAText>
            </View>
          ) : null}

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
                onPress={handleSaveInterview}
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
  questionControls: {
    gap: 12,
    paddingTop: GHDS_SPACING.s1,
  },
  weekNavRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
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
  quietNextInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
