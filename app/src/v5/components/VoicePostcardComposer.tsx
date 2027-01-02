/**
 * 가화만사성 v5.0 60초 추억 회상 목소리 엽서 작성기 (VoicePostcardComposer).
 * - 실제 VoiceRecorderAdapter(기본 voiceRecorder()) 배선: 권한 거부 UI 처리, 가짜 URI 하드코딩 0건.
 * - >= 72dp 테라코타 원형 마이크 버튼, 60초 하드 상한 자동 종료, 인터럽션 시 초안 보존.
 * - 미리듣기는 text: '' 로 호출해 파일 로드 실패 시 질문 TTS 오재생을 원천 차단하고 안내 표시.
 * - 마운트·AppState active 복귀 시 오프라인 큐 flushPending 자동 실행 + queued 상태 수동 재전송/새 이야기 버튼 제공.
 * - applySafeArea(기본 false)로 부모 ScrollView와의 하단 SafeArea 중복 패딩 차단.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AppState, Image, Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {Circle, Ellipse, Line, Path, Rect} from 'react-native-svg';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {
  MAX_POSTCARD_DURATION_MS,
  VoiceRecorderError,
  voiceRecorder,
  type VoiceRecorderAdapter,
} from '../../native/voiceRecorder';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {getSeasonalWatercolor} from '../content/hanjiWatercolorRegistry';
import {
  createDuplicateTapGuard,
  getEdgeDefenseGuide,
} from '../family-loop/edgeDefenseMatrix';
import {
  POSTCARD_MAX_DURATION_SEC,
  clampPostcardDurationSec,
  createPostcardQueue,
  defaultQueueStorage,
  type PostcardQueueStorage,
  type PostcardUploader,
  type VoicePostcardDraft,
} from '../reminiscence/postcardQueue';
import type {ReminiscencePrompt, SeasonTag} from '../reminiscence/prompts';
import type {V5FamilySyncBridge} from '../sync/familySyncBridge';
import {
  playResolvedVoice,
  resolveDynamicSeniorVoice,
  resolveVoicePlayback,
  type VoiceBadgeMeta,
} from '../voice/voiceAdapter';
import {KoText as Text} from './KoText';
import {VoiceSourceBadge} from './VoiceSourceBadge';
import {VoiceWaveform12Bar} from './VoiceWaveform12Bar';

/** P1-4: 60~90년대 계절 한지풍 추억 일러스트 (봄 소풍 김밥·사이다 / 겨울 화로 / 가을 보름달 / 여름 평상) */
function ReminiscenceSceneSvg({seasonTag}: {readonly seasonTag: SeasonTag}) {
  const skyFill =
    seasonTag === 'spring'
      ? '#F4E5DF'
      : seasonTag === 'winter'
        ? '#EDE6DD'
        : seasonTag === 'autumn'
          ? '#F3E3CE'
          : '#E8EFE4';
  const hillFill =
    seasonTag === 'spring'
      ? '#B9C4A5'
      : seasonTag === 'winter'
        ? '#D9CFC1'
        : seasonTag === 'autumn'
          ? '#C89265'
          : '#8FA37F';

  return (
    <Svg
      testID="postcard-memory-illustration-svg"
      width="100%"
      height={128}
      viewBox="0 0 320 128"
      accessible
      accessibilityLabel="따뜻한 한지풍 옛 추억 삽화">
      <Rect x={0} y={0} width={320} height={128} rx={14} fill={skyFill} />
      {/* 해 또는 보름달 */}
      <Circle cx={264} cy={34} r={18} fill="#E89872" opacity={0.82} />
      {/* 완만한 산등성이 */}
      <Path d="M0 96 Q82 54 168 86 Q246 62 320 92 L320 128 L0 128 Z" fill={hillFill} />
      {/* 돗자리 & 김밥 바구니·사이다 병 / 추억 소품 */}
      <Rect x={82} y={92} width={156} height={24} rx={8} fill="#FAF6F0" stroke="#78634B" strokeWidth={1.5} />
      {/* 김밥 세 조각 */}
      <Circle cx={126} cy={104} r={7} fill="#231D19" />
      <Circle cx={126} cy={104} r={4.5} fill="#FAF6F0" />
      <Circle cx={126} cy={104} r={2} fill="#C9522B" />
      <Circle cx={144} cy={104} r={7} fill="#231D19" />
      <Circle cx={144} cy={104} r={4.5} fill="#FAF6F0" />
      <Circle cx={144} cy={104} r={2} fill="#56614E" />
      {/* 옛 초록 유리 사이다 병 */}
      <Rect x={182} y={84} width={12} height={24} rx={4} fill="#3B4A34" />
      <Rect x={185} y={76} width={6} height={10} rx={2} fill="#3B4A34" />
      <Rect x={184} y={91} width={8} height={8} rx={1} fill="#FAF6F0" />
      {/* 봄 꽃잎/가을 잎 장식 */}
      <Ellipse cx={54} cy={38} rx={7} ry={4} fill="#D57B66" opacity={0.75} />
      <Ellipse cx={74} cy={52} rx={6} ry={3.5} fill="#C9522B" opacity={0.65} />
      <Ellipse cx={224} cy={42} rx={6} ry={3.5} fill="#D57B66" opacity={0.7} />
    </Svg>
  );
}

/** P1-4: 76dp 테라코타 마이크 버튼용 선명한 마이크 심볼 */
function MicrophoneIconSvg() {
  return (
    <Svg
      testID="postcard-mic-icon"
      width={24}
      height={24}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Rect x={9} y={3} width={6} height={11} rx={3} fill={GHDS_COLORS.hanji.textOnAccent} />
      <Path
        d="M6 11a6 6 0 0 0 12 0"
        stroke={GHDS_COLORS.hanji.textOnAccent}
        strokeWidth={2.2}
        strokeLinecap="round"
        fill="none"
      />
      <Line x1={12} y1={17} x2={12} y2={21} stroke={GHDS_COLORS.hanji.textOnAccent} strokeWidth={2.2} strokeLinecap="round" />
      <Line x1={8.5} y1={21} x2={15.5} y2={21} stroke={GHDS_COLORS.hanji.textOnAccent} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

export interface VoicePostcardComposerProps {
  readonly prompt: ReminiscencePrompt;
  readonly queueStorage?: PostcardQueueStorage;
  readonly recorder?: VoiceRecorderAdapter;
  readonly uploader?: PostcardUploader;
  readonly syncBridge?: V5FamilySyncBridge;
  readonly applySafeArea?: boolean;
  readonly onSent?: (draft: VoicePostcardDraft, status: 'sent' | 'queued_offline') => void;
}

let draftCounter = 0;

function makeDraftId(promptId: string): string {
  draftCounter += 1;
  return `v5-postcard-${promptId}-${Date.now()}-${draftCounter}`;
}

function isPermissionDenied(err: unknown): boolean {
  if (err instanceof VoiceRecorderError && err.code === 'permission_denied') {
    return true;
  }
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as {code?: unknown}).code) === 'permission_denied';
  }
  return false;
}

export function VoicePostcardComposer({
  prompt,
  queueStorage = defaultQueueStorage,
  recorder,
  uploader,
  syncBridge,
  applySafeArea = false,
  onSent,
}: VoicePostcardComposerProps) {
  const insets = useSafeInsetsOptional();
  const {fontScale} = useWindowDimensions();
  const isLargeFont = fontScale >= 1.4;
  const queue = useMemo(() => createPostcardQueue(queueStorage), [queueStorage]);
  const activeRecorder = recorder ?? voiceRecorder();

  const [phase, setPhase] = useState<'idle' | 'recording' | 'review' | 'sent' | 'queued'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [draft, setDraft] = useState<VoicePostcardDraft | null>(null);
  const [recoveredFromInterrupt, setRecoveredFromInterrupt] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);
  const [activeVoiceBadge, setActiveVoiceBadge] = useState<VoiceBadgeMeta | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [retryingSend, setRetryingSend] = useState(false);
  const [watercolorFailed, setWatercolorFailed] = useState(false);
  const [sentModeLabel, setSentModeLabel] = useState<string>(
    '오늘의 목소리 엽서가 소중히 저장되었어요',
  );

  const seasonalWatercolor = useMemo(
    () => getSeasonalWatercolor(prompt.seasonTag),
    [prompt.seasonTag],
  );
  const offlineGuide = useMemo(() => getEdgeDefenseGuide('G-E01'), []);
  const micGuide = useMemo(() => getEdgeDefenseGuide('G-E02'), []);
  const interruptGuide = useMemo(() => getEdgeDefenseGuide('G-E05'), []);
  const sendTapGuardRef = useRef(createDuplicateTapGuard(650));

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedRef = useRef(0);
  const phaseRef = useRef(phase);
  const startedUriRef = useRef<string | null>(null);
  const finalizingRef = useRef(false);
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
    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
  }, []);

  const uploadFn = useMemo<PostcardUploader>(
    () =>
      uploader ??
      (async () => {
        // 기본 로컬 완료 처리 (syncBridge 미주입 시)
      }),
    [uploader],
  );

  const flushOfflineQueue = useCallback(
    async (manual = false) => {
      if (manual && mountedRef.current) {
        setRetryingSend(true);
      }
      try {
        if (syncBridge && !uploader) {
          const res = await syncBridge.flushPending();
          if (!mountedRef.current) {
            return;
          }
          setPendingCount(prev => (prev === res.remainingCount ? prev : res.remainingCount));
          if (res.sentIds.length > 0 && res.remainingCount === 0 && phaseRef.current === 'queued') {
            setSentModeLabel('보관해 둔 목소리 엽서를 가족 추억함에 안전하게 전했어요');
            setPhase('sent');
          }
          return;
        }
        const pendingBefore = await queue.listPending();
        if (pendingBefore.length === 0) {
          if (mountedRef.current) {
            setPendingCount(prev => (prev === 0 ? prev : 0));
          }
          return;
        }
        const res = await queue.flushPending(uploadFn);
        if (!mountedRef.current) {
          return;
        }
        setPendingCount(prev => (prev === res.remainingCount ? prev : res.remainingCount));
        if (res.sentIds.length > 0 && res.remainingCount === 0 && phaseRef.current === 'queued') {
          setSentModeLabel('보관해 둔 목소리 엽서를 가족에게 안전하게 전했어요');
          setPhase('sent');
        }
      } finally {
        if (manual && mountedRef.current) {
          setRetryingSend(false);
        }
      }
    },
    [queue, syncBridge, uploadFn, uploader],
  );

  const finalizeRecording = useCallback(
    async (fallbackSec: number, interrupted: boolean) => {
      if (finalizingRef.current) {
        return;
      }
      finalizingRef.current = true;
      stopTimer();
      try {
        let resolvedUri = startedUriRef.current;
        let resolvedSec = Math.max(1, clampPostcardDurationSec(fallbackSec));
        try {
          const stopped = await activeRecorder.stopRecording();
          resolvedUri = stopped.uri;
          resolvedSec = Math.max(1, clampPostcardDurationSec(Math.round(stopped.durationMs / 1000)));
        } catch {
          // 인터럽션 시 이미 정지되어 startedUriRef에 파일이 보존된 경우만 복구 허용
          if (!resolvedUri) {
            if (mountedRef.current) {
              setPhase('idle');
              setRecordError('녹음 파일을 저장하지 못했어요. 다시 한 번 말씀해 주세요');
            }
            return;
          }
        }
        startedUriRef.current = null;
        const nextDraft: VoicePostcardDraft = {
          id: makeDraftId(prompt.id),
          promptId: prompt.id,
          audioUri: resolvedUri,
          durationSec: resolvedSec,
          recordedAtIso: new Date().toISOString(),
          interruptedRecovery: interrupted,
        };
        elapsedRef.current = resolvedSec;
        if (mountedRef.current) {
          setElapsedSec(resolvedSec);
          setDraft(nextDraft);
          setRecoveredFromInterrupt(interrupted);
          setPreviewError(false);
          setRecordError(null);
          setPhase('review');
        }
        await queue.saveDraft(nextDraft);
      } finally {
        finalizingRef.current = false;
      }
    },
    [activeRecorder, prompt.id, queue, stopTimer],
  );

  // 마운트 시 미전송 초안 복구 + 오프라인 대기 큐 자동 재전송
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
    flushOfflineQueue().catch(() => {});
    return () => {
      mountedRef.current = false;
      stopTimer();
    };
  }, [flushOfflineQueue, prompt.id, queue, stopTimer]);

  // 백그라운드/전화 중단 시 초안 보존, active 복귀 시 오프라인 대기 큐 자동 재전송
  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if ((nextState === 'background' || nextState === 'inactive') && phaseRef.current === 'recording') {
        finalizeRecording(Math.max(1, elapsedRef.current), true).catch(() => {});
      } else if (nextState === 'active') {
        flushOfflineQueue().catch(() => {});
      }
    });
    return () => {
      sub?.remove?.();
    };
  }, [finalizeRecording, flushOfflineQueue]);

  const handleToggleRecord = async () => {
    if (phase === 'recording') {
      await finalizeRecording(Math.max(1, elapsedRef.current), false);
      return;
    }
    setMicPermissionDenied(false);
    setRecordError(null);
    setPreviewError(false);
    setRecoveredFromInterrupt(false);
    setDraft(null);
    elapsedRef.current = 0;
    setElapsedSec(0);

    try {
      activeRecorder.setPreserveDraftOnInterruption?.(true);
      const started = await activeRecorder.startRecording(MAX_POSTCARD_DURATION_MS, {
        preserveDraftOnInterruption: true,
      });
      startedUriRef.current = started.uri;
      if (!mountedRef.current) {
        return;
      }
      setPhase('recording');

      stopTimer();
      timerRef.current = setInterval(() => {
        const next = elapsedRef.current + 1;
        elapsedRef.current = next;
        if (next >= POSTCARD_MAX_DURATION_SEC) {
          finalizeRecording(POSTCARD_MAX_DURATION_SEC, false).catch(() => {});
        } else {
          setElapsedSec(next);
        }
      }, 1000);
    } catch (err) {
      startedUriRef.current = null;
      if (!mountedRef.current) {
        return;
      }
      if (isPermissionDenied(err)) {
        setMicPermissionDenied(true);
      } else {
        setRecordError('녹음을 시작하지 못했어요. 다시 한 번 눌러 주세요');
      }
      setPhase('idle');
    }
  };

  const handlePreview = async () => {
    if (!draft) {
      return;
    }
    setPreviewError(false);
    setPreviewPlaying(true);
    setPreviewProgress(0.1);
    // C-1: text를 빈 문자열로 전달해 파일 로드 실패 시 질문 문구 TTS 오재생을 원천 차단한다
    const payload = resolveVoicePlayback({
      realVoiceUri: draft.audioUri,
      familySpeakerName: '어르신',
      text: '',
    });
    setActiveVoiceBadge(payload.voiceBadge);
    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
    }
    let step = 0;
    previewTimerRef.current = setInterval(() => {
      step += 1;
      if (mountedRef.current) {
        setPreviewProgress(Math.min(0.95, 0.1 + step * 0.1));
      }
      if (step >= 9 && previewTimerRef.current) {
        clearInterval(previewTimerRef.current);
        previewTimerRef.current = null;
      }
    }, 300);

    const result = await playResolvedVoice(payload);
    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (mountedRef.current) {
      setPreviewProgress(result.ok ? 1 : 0);
      setPreviewPlaying(false);
      if (!result.ok) {
        setPreviewError(true);
      }
    }
  };

  const handleRerecord = () => {
    stopTimer();
    startedUriRef.current = null;
    setDraft(null);
    setElapsedSec(0);
    elapsedRef.current = 0;
    setRecoveredFromInterrupt(false);
    setPreviewError(false);
    setRecordError(null);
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
    if (!sendTapGuardRef.current.tryAcquire(`send:${draft.id}`)) {
      return;
    }

    envelopeY.value = withTiming(-48, {duration: 280});
    envelopeScale.value = withSpring(0.94, {damping: 16, stiffness: 180});
    envelopeOpacity.value = withTiming(0.85, {duration: 280});

    const result =
      syncBridge && !uploader
        ? await syncBridge.uploadVoicePostcard(draft, {
            promptTitle: prompt.title,
          })
        : await queue.sendOrEnqueue(draft, uploadFn);
    if (syncBridge && !uploader && result.status === 'sent') {
      await queue.clearDraft().catch(() => {});
    }
    if (!mountedRef.current) {
      return;
    }
    envelopeY.value = withSpring(0, {damping: 16, stiffness: 160});
    envelopeScale.value = withSpring(1, {damping: 16, stiffness: 160});
    envelopeOpacity.value = withTiming(1, {duration: 220});

    if (result.status === 'queued_offline') {
      const pending =
        syncBridge && !uploader
          ? syncBridge.getConnectionState().pendingUploadCount
          : (await queue.listPending()).length;
      if (mountedRef.current) {
        setPendingCount(pending);
        setPhase('queued');
      }
    } else {
      const connMode = syncBridge?.getConnectionState().mode;
      setSentModeLabel(
        connMode === 'supabase_live'
          ? '가족 추억함에 실시간으로 바로 전해졌어요'
          : '오늘의 목소리 엽서가 소중히 저장되었어요',
      );
      setPhase('sent');
    }
    onSent?.(draft, result.status);
  };

  const animatedEnvelopeStyle = useAnimatedStyle(() => ({
    transform: [{translateY: envelopeY.value}, {scale: envelopeScale.value}],
    opacity: envelopeOpacity.value,
  }));

  const handleReadPrompt = () => {
    const payload = resolveDynamicSeniorVoice({
      bundledAssetUri: prompt.studioAudioUri,
      text: prompt.question,
    });
    setActiveVoiceBadge(payload.voiceBadge);
    setPreviewPlaying(true);
    setPreviewProgress(0.15);
    playResolvedVoice(payload)
      .then(res => {
        if (mountedRef.current) {
          if (res.voiceBadge) {
            setActiveVoiceBadge(res.voiceBadge);
          }
          setPreviewProgress(1);
          setPreviewPlaying(false);
        }
      })
      .catch(() => {
        if (mountedRef.current) {
          setPreviewPlaying(false);
        }
      });
  };

  return (
    <Animated.View
      testID="voice-postcard-composer"
      style={[
        styles.card,
        animatedEnvelopeStyle,
        applySafeArea
          ? {
              paddingTop: Math.max(GHDS_SPACING.s5, insets.top > 0 ? GHDS_SPACING.s4 : GHDS_SPACING.s5),
              paddingBottom: Math.max(GHDS_SPACING.s5, insets.bottom + GHDS_SPACING.s3),
            }
          : styles.cardDefaultPad,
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

      <View style={styles.illustrationWrap}>
        <ReminiscenceSceneSvg seasonTag={prompt.seasonTag} />
        {!watercolorFailed ? (
          <Image
            testID="postcard-seasonal-watercolor-img"
            source={seasonalWatercolor.source}
            style={styles.watercolorOverlay}
            resizeMode="cover"
            accessibilityLabel={seasonalWatercolor.altKo}
            onError={() => setWatercolorFailed(true)}
          />
        ) : null}
      </View>

      <Text style={styles.promptTitle}>{prompt.title}</Text>
      <Text style={styles.promptQuestion}>{prompt.question}</Text>

      <VoiceWaveform12Bar
        mode={phase === 'recording' ? 'recording' : previewPlaying ? 'playing' : 'idle'}
        isPlaying={phase === 'recording' || previewPlaying}
        progress={
          phase === 'recording'
            ? Math.min(1, elapsedSec / POSTCARD_MAX_DURATION_SEC)
            : previewPlaying
              ? previewProgress
              : 0
        }
      />
      {activeVoiceBadge ? <VoiceSourceBadge badge={activeVoiceBadge} /> : null}

      <View testID="postcard-countdown-row" style={styles.countdownWrap}>
        <View style={styles.countdownMetaRow}>
          <Text
            testID="postcard-duration-text"
            style={[styles.durationText, isLargeFont ? styles.unclippedLine : null]}>
            {`${elapsedSec}초 / 최대 ${POSTCARD_MAX_DURATION_SEC}초`}
          </Text>
          <Text
            testID="postcard-remaining-text"
            style={[styles.remainingText, isLargeFont ? styles.unclippedLine : null]}>
            {`남은 시간 ${Math.max(0, POSTCARD_MAX_DURATION_SEC - elapsedSec)}초`}
          </Text>
        </View>
        <View
          testID="postcard-progress-bar"
          accessible
          accessibilityRole="progressbar"
          accessibilityValue={{
            min: 0,
            max: POSTCARD_MAX_DURATION_SEC,
            now: Math.min(POSTCARD_MAX_DURATION_SEC, elapsedSec),
          }}
          accessibilityLabel={`녹음 진행률 ${Math.round(Math.min(1, elapsedSec / POSTCARD_MAX_DURATION_SEC) * 100)}퍼센트`}
          style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.round(
                  Math.min(1, elapsedSec / POSTCARD_MAX_DURATION_SEC) * 100,
                )}%`,
              },
            ]}
          />
        </View>
        {phase === 'recording' && POSTCARD_MAX_DURATION_SEC - elapsedSec <= 10 ? (
          <Text testID="postcard-ending-soon-note" style={styles.endingSoonText}>
            마무리 말씀을 천천히 담아 주세요
          </Text>
        ) : null}
      </View>

      {phase === 'idle' && pendingCount > 0 ? (
        <View testID="postcard-idle-pending-bar" style={styles.noticeBanner}>
          <Text style={styles.noticeText}>
            {`보내기를 기다리는 목소리 엽서 ${pendingCount}편이 안전하게 보관되어 있어요`}
          </Text>
          <Pressable
            testID="postcard-idle-flush-btn"
            accessibilityRole="button"
            accessibilityLabel="기다리는 목소리 엽서 지금 보내기"
            onPress={() => {
              flushOfflineQueue(true).catch(() => {});
            }}
            style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>
              {retryingSend ? '가족에게 보내는 중' : '지금 다시 보내기'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {micPermissionDenied ? (
        <View testID="postcard-mic-permission-notice" style={styles.noticeBanner}>
          <Text style={styles.noticeTitle}>{micGuide.titleKo}</Text>
          <Text style={styles.noticeText}>{micGuide.bodyKo}</Text>
        </View>
      ) : null}

      {recordError ? (
        <View testID="postcard-record-error-notice" style={styles.noticeBanner}>
          <Text style={styles.noticeText}>{recordError}</Text>
        </View>
      ) : null}

      {recoveredFromInterrupt ? (
        <View testID="postcard-draft-recovered-notice" style={styles.noticeBanner}>
          <Text style={styles.noticeText}>{interruptGuide.bodyKo}</Text>
        </View>
      ) : null}

      {previewError ? (
        <View testID="postcard-preview-error-notice" style={styles.noticeBanner}>
          <Text style={styles.noticeText}>녹음 파일을 다시 확인해 주세요</Text>
        </View>
      ) : null}

      {phase === 'idle' || phase === 'recording' ? (
        <View style={styles.micContainer}>
          <Pressable
            testID="postcard-mic-btn"
            accessibilityRole="button"
            accessibilityLabel={phase === 'recording' ? '녹음 마치고 담기' : '목소리 엽서 녹음 시작'}
            onPress={() => {
              handleToggleRecord().catch(() => {});
            }}
            style={[styles.micButton, phase === 'recording' ? styles.micButtonRecording : null]}>
            <MicrophoneIconSvg />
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
          <View testID="postcard-sync-status-pill" style={styles.syncStatusPill}>
            <Text style={styles.syncStatusPillText}>{sentModeLabel}</Text>
          </View>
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
          <Text style={styles.noticeTitle}>{offlineGuide.titleKo}</Text>
          <View testID="postcard-sync-status-pill" style={styles.syncStatusPill}>
            <Text style={styles.syncStatusPillText}>
              {pendingCount > 0
                ? `오프라인 안전 보관 중 · 대기 ${pendingCount}편`
                : '오프라인 안전 보관 중 · 연결되면 자동 전송'}
            </Text>
          </View>
          <Text style={styles.noticeText}>
            {pendingCount > 0
              ? `대기 중인 엽서 ${pendingCount}편을 연결이 돌아오면 자동으로 보내 드릴게요`
              : offlineGuide.bodyKo}
          </Text>
          <Pressable
            testID="postcard-retry-send-btn"
            accessibilityRole="button"
            accessibilityLabel="보관된 목소리 엽서 지금 다시 보내기"
            onPress={() => {
              flushOfflineQueue(true).catch(() => {});
            }}
            style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>
              {retryingSend ? '가족에게 다시 보내는 중' : '지금 다시 보내기'}
            </Text>
          </Pressable>
          <Pressable
            testID="postcard-queued-new-story-btn"
            accessibilityRole="button"
            accessibilityLabel="다른 이야기 더 남기기"
            onPress={handleRerecord}
            style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>다른 이야기 더 남기기</Text>
          </Pressable>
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
  cardDefaultPad: {
    paddingVertical: GHDS_SPACING.s5,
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
  illustrationWrap: {
    width: '100%',
    position: 'relative',
    borderRadius: GHDS_RADIUS.tile,
    overflow: 'hidden',
  },
  watercolorOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  micButton: {
    minWidth: 184,
    minHeight: 76,
    flexDirection: 'row',
    gap: GHDS_SPACING.s2,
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
    gap: GHDS_SPACING.s3,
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
  countdownWrap: {
    width: '100%',
    gap: GHDS_SPACING.s2,
  },
  countdownMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
  },
  remainingText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 18,
    fontWeight: '700',
  },
  progressTrack: {
    width: '100%',
    height: 8,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    overflow: 'hidden',
  },
  progressFill: {
    height: 8,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  endingSoonText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  syncStatusPill: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s35,
    paddingVertical: GHDS_SPACING.s2,
    alignSelf: 'center',
  },
  syncStatusPillText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  unclippedLine: {
    lineHeight: undefined,
  },
});
