/**
 * 가화만사성 v5.0 단어 터치 즉석 낭독·뜻 풀이 모달 카드.
 * - P1-2: 1.0x에서 하단 3대 버튼(천천히 다시 듣기 / 나도 따라 말해보기 / 재밌었어요)을
 *   모달 하단 고정 도크(Sticky Footer)에 배치해 1px 절단 없이 한눈에 노출(2.0x에서는 전체 안전 스크롤).
 * - P1-3: Tier 2 Supertonic 3 시 공식 AI 고지 배지 노출, 로컬/기본 음성 시 1줄 보조 캡션으로 정돈.
 * - M-2: 로컬 기기 임시 녹음/재생 어댑터 연결(모달 닫힘 시 즉시 삭제, 서버 업로드·STT 0회).
 * - P2-1: KoText 한글 어절 줄바꿈 적용.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {
  MAX_VOICE_DURATION_MS,
  voiceRecorder,
  type VoiceRecorderAdapter,
} from '../../native/voiceRecorder';
import type {SeedWordEntry} from '../dictionary/seedWords';
import {
  playResolvedVoice,
  resolveDynamicSeniorVoice,
  resolveVoicePlayback,
  stopV5VoicePlayback,
  type VoicePayload,
  type VoicePlaybackResult,
} from '../voice/voiceAdapter';
import {KoText as Text} from './KoText';
import {VoiceSourceBadge} from './VoiceSourceBadge';
import {VoiceWaveform12Bar} from './VoiceWaveform12Bar';

export type LocalPracticeState = 'idle' | 'recording_local' | 'ready_local_preview';

/**
 * 단어 톡 3단계(낭독 → 풀이 → 추억질문)의 마지막 단계용 따뜻한 추억 회상 질문 생성기.
 */
export function buildWordMemoryQuestion(entry: SeedWordEntry): string {
  if (entry.category === 'retro_nostalgia') {
    return `옛날 '${entry.word}'과 함께했던 정겨운 추억이나 떠오르는 분이 계신가요?`;
  }
  if (entry.category === 'digital_health') {
    return `'${entry.word}' 이야기를 나누며 요즘 가장 기분 좋았던 하루 순간이 있으신가요?`;
  }
  return `가족이나 손주에게 '${entry.word}' 이야기로 전하고 싶은 오늘의 한마디가 있으신가요?`;
}

export interface TapWordCardModalProps {
  readonly visible: boolean;
  readonly wordEntry: SeedWordEntry | null;
  readonly realVoiceUri?: string | null;
  readonly dynamicAudioUri?: string | null;
  readonly familySpeakerName?: string | null;
  readonly practiceRecorder?: VoiceRecorderAdapter;
  readonly onClose: () => void;
  readonly onLike?: (entry: SeedWordEntry) => void;
  readonly onOpenMemoryPostcard?: (entry: SeedWordEntry, memoryQuestion: string) => void;
  readonly onLocalPracticeStateChange?: (state: LocalPracticeState) => void;
}

type ReadoutStep = 'pronunciation' | 'meaning' | 'example';

const STEP_INDICATORS: readonly {readonly key: ReadoutStep; readonly label: string}[] = [
  {key: 'pronunciation', label: '1. 낭독'},
  {key: 'meaning', label: '2. 풀이'},
  {key: 'example', label: '3. 추억질문'},
] as const;

export function TapWordCardModal({
  visible,
  wordEntry,
  realVoiceUri,
  dynamicAudioUri,
  familySpeakerName,
  practiceRecorder,
  onClose,
  onLike,
  onOpenMemoryPostcard,
  onLocalPracticeStateChange,
}: TapWordCardModalProps) {
  const {fontScale} = useWindowDimensions();
  const isExtraLargeFont = fontScale >= 1.5;
  const activePracticeRecorder = practiceRecorder ?? voiceRecorder();

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const [activeStep, setActiveStep] = useState<ReadoutStep>('pronunciation');
  const [activeTokenIndex, setActiveTokenIndex] = useState(0);
  const [liked, setLiked] = useState(false);
  const [practiceState, setPracticeState] = useState<LocalPracticeState>('idle');
  const [lastPayload, setLastPayload] = useState<VoicePayload | null>(null);
  const [playbackResult, setPlaybackResult] = useState<VoicePlaybackResult | null>(null);

  const pacingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const practiceUriRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  const cleanupPracticeFile = useCallback(() => {
    const uri = practiceUriRef.current;
    practiceUriRef.current = null;
    if (uri) {
      activePracticeRecorder.deleteLocalFile(uri).catch(() => {});
    }
  }, [activePracticeRecorder]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupPracticeFile();
    };
  }, [cleanupPracticeFile]);

  const cardScale = useSharedValue(0.92);
  const glowOpacity = useSharedValue(0.2);

  const tokens = useMemo(() => {
    if (!wordEntry) {
      return [] as string[];
    }
    return [
      wordEntry.word,
      ...wordEntry.easyMeaning.split(/\s+/).filter(Boolean),
      ...wordEntry.example.split(/\s+/).filter(Boolean),
    ];
  }, [wordEntry]);

  const clearPacing = useCallback(() => {
    if (pacingTimerRef.current) {
      clearInterval(pacingTimerRef.current);
      pacingTimerRef.current = null;
    }
  }, []);

  const triggerReadout = useCallback(
    async (slowMode: boolean) => {
      if (!wordEntry) {
        return;
      }
      clearPacing();
      setIsSlow(slowMode);
      setIsSpeaking(true);
      setPlaybackResult(null);
      setActiveStep('pronunciation');
      setActiveTokenIndex(0);

      const fullScript = `${wordEntry.word}. ${wordEntry.pronunciation}. 쉽게 말하면 ${wordEntry.easyMeaning}. 예를 들면 ${wordEntry.example}`;
      const payload = resolveVoicePlayback({
        realVoiceUri,
        bundledAssetUri: wordEntry.studioAudioUri,
        dynamicAudioUri,
        familySpeakerName,
        preferDynamicSeniorRate: !wordEntry.studioAudioUri,
        text: fullScript,
        slow: slowMode,
      });
      setLastPayload(payload);

      const meaningLen = wordEntry.easyMeaning.split(/\s+/).filter(Boolean).length;
      const stepMs = slowMode ? 420 : 320;
      let cursor = 0;
      pacingTimerRef.current = setInterval(() => {
        cursor += 1;
        setActiveTokenIndex(cursor);
        if (cursor <= 1) {
          setActiveStep('pronunciation');
        } else if (cursor <= 1 + meaningLen) {
          setActiveStep('meaning');
        } else {
          setActiveStep('example');
        }
        if (cursor >= Math.max(1, tokens.length - 1)) {
          clearPacing();
        }
      }, stepMs);

      const result = await playResolvedVoice(payload);
      clearPacing();
      if (mountedRef.current) {
        setPlaybackResult(result);
        setIsSpeaking(false);
      }
    },
    [clearPacing, dynamicAudioUri, familySpeakerName, realVoiceUri, tokens.length, wordEntry],
  );

  const handleSelectStep = useCallback(
    async (step: ReadoutStep) => {
      if (!wordEntry) {
        return;
      }
      clearPacing();
      setActiveStep(step);
      setIsSpeaking(true);
      setPlaybackResult(null);

      const memoryQuestion = buildWordMemoryQuestion(wordEntry);
      let payload: VoicePayload;
      if (step === 'pronunciation') {
        payload = resolveVoicePlayback({
          realVoiceUri,
          bundledAssetUri: wordEntry.studioAudioUri,
          dynamicAudioUri,
          familySpeakerName,
          preferDynamicSeniorRate: true,
          text: `${wordEntry.word}. ${wordEntry.pronunciation}`,
          slow: isSlow,
        });
      } else if (step === 'meaning') {
        payload = resolveDynamicSeniorVoice({
          familySpeakerName,
          text: `${wordEntry.word}은 쉽게 말하면 ${wordEntry.easyMeaning}. 예를 들면 ${wordEntry.example}`,
          slow: isSlow,
        });
      } else {
        payload = resolveDynamicSeniorVoice({
          familySpeakerName,
          text: memoryQuestion,
          slow: isSlow,
        });
      }

      setLastPayload(payload);
      const result = await playResolvedVoice(payload);
      if (mountedRef.current) {
        setPlaybackResult(result);
        setIsSpeaking(false);
      }
    },
    [clearPacing, dynamicAudioUri, familySpeakerName, isSlow, realVoiceUri, wordEntry],
  );

  useEffect(() => {
    if (visible && wordEntry) {
      setLiked(false);
      setPracticeState('idle');
      cardScale.value = withSpring(1, {damping: 16, stiffness: 180});
      glowOpacity.value = withSpring(1, {damping: 18, stiffness: 140});
      triggerReadout(false).catch(() => {});
    } else {
      cardScale.value = 0.92;
      glowOpacity.value = 0.2;
      clearPacing();
      cleanupPracticeFile();
      stopV5VoicePlayback().catch(() => {});
    }
    return () => {
      clearPacing();
    };
  }, [cardScale, cleanupPracticeFile, clearPacing, glowOpacity, triggerReadout, visible, wordEntry]);

  const animatedCardStyle = useAnimatedStyle(() => ({
    transform: [{scale: cardScale.value}],
  }));

  const animatedGlowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  if (!visible || !wordEntry) {
    return null;
  }

  const handleTogglePractice = async () => {
    // M-2: 로컬 기기 임시 녹음/재생 전용 — 서버 업로드 및 외부 STT 호출 0회
    if (practiceState === 'idle') {
      cleanupPracticeFile();
      try {
        const started = await activePracticeRecorder.startRecording(MAX_VOICE_DURATION_MS);
        practiceUriRef.current = started.uri;
      } catch {
        // 네이티브 녹음 미지원 환경에서도 로컬 연습 흐름 유지
      }
      if (mountedRef.current) {
        setPracticeState('recording_local');
        onLocalPracticeStateChange?.('recording_local');
      }
      return;
    }

    if (practiceState === 'recording_local') {
      let recordedUri = practiceUriRef.current;
      try {
        const stopped = await activePracticeRecorder.stopRecording();
        recordedUri = stopped.uri;
        practiceUriRef.current = stopped.uri;
      } catch {
        // 중지 실패 시 기존 로컬 경로 유지
      }
      if (mountedRef.current) {
        setPracticeState('ready_local_preview');
        onLocalPracticeStateChange?.('ready_local_preview');
      }
      if (recordedUri) {
        const localPreview = resolveVoicePlayback({
          realVoiceUri: recordedUri,
          text: '',
        });
        await playResolvedVoice(localPreview);
      }
      return;
    }

    cleanupPracticeFile();
    if (mountedRef.current) {
      setPracticeState('idle');
      onLocalPracticeStateChange?.('idle');
    }
  };

  const handleLike = () => {
    setLiked(prev => !prev);
    onLike?.(wordEntry);
  };

  const practiceLabel =
    practiceState === 'recording_local'
      ? '따라 말하기 멈추고 내 목소리 듣기'
      : practiceState === 'ready_local_preview'
        ? '임시 녹음 다시 해보기'
        : '나도 따라 말해보기';

  const meaningTokens = wordEntry.easyMeaning.split(/\s+/).filter(Boolean);
  const exampleTokens = wordEntry.example.split(/\s+/).filter(Boolean);
  const memoryQuestion = buildWordMemoryQuestion(wordEntry);
  const activeStepIdx = STEP_INDICATORS.findIndex(s => s.key === activeStep);

  // H-4 & P1-3: Tier 2 시에만 공식 AI 고지 배지, 폴백/로컬 재생 시에는 정갈한 1줄 보조 캡션
  const showAiDisclosure = playbackResult
    ? playbackResult.aiDisclosure && Boolean(playbackResult.disclosureLabel)
    : Boolean(lastPayload?.aiDisclosure && lastPayload.disclosureLabel);
  const aiDisclosureText =
    playbackResult?.disclosureLabel ?? lastPayload?.disclosureLabel ?? '';
  const showFallbackCaption = Boolean(playbackResult?.fallbackUsed);
  const activeVoiceBadge = playbackResult?.voiceBadge ?? lastPayload?.voiceBadge ?? null;
  const readoutProgress =
    isSpeaking && tokens.length > 0
      ? Math.min(0.96, Math.max(0.08, (activeTokenIndex + 1) / tokens.length))
      : 0;

  const actionButtons = (
    <View testID="tap-word-sticky-footer" style={styles.stickyFooter}>
      <Pressable
        testID="tap-word-slow-replay-btn"
        accessibilityRole="button"
        accessibilityLabel="천천히 다시 듣기 0.85배속"
        onPress={() => {
          triggerReadout(true).catch(() => {});
        }}
        style={styles.primaryActionBtn}>
        <Text style={styles.primaryActionText}>
          {isSpeaking && isSlow
            ? '천천히 읽어 드리는 중 (0.85x)'
            : '천천히 다시 듣기 (0.85x)'}
        </Text>
      </Pressable>

      <Pressable
        testID="tap-word-practice-btn"
        accessibilityRole="button"
        accessibilityLabel={practiceLabel}
        onPress={() => {
          handleTogglePractice().catch(() => {});
        }}
        style={styles.secondaryActionBtn}>
        <Text style={styles.secondaryActionText}>{practiceLabel}</Text>
      </Pressable>

      {practiceState !== 'idle' ? (
        <Text testID="tap-word-local-only-notice" style={styles.localNoticeText}>
          이 연습 목소리는 이 휴대폰에만 잠시 남고 어디에도 전송되지 않아요
        </Text>
      ) : null}

      <Pressable
        testID="tap-word-open-memory-postcard-btn"
        accessibilityRole="button"
        accessibilityLabel="오늘의 추억 한마디 남기기"
        onPress={() => {
          if (onOpenMemoryPostcard) {
            onOpenMemoryPostcard(wordEntry, memoryQuestion);
          } else {
            onClose();
          }
        }}
        style={styles.memoryLinkActionBtn}>
        <Text style={styles.memoryLinkActionText}>오늘의 추억 한마디 남기기</Text>
      </Pressable>

      <Pressable
        testID="tap-word-like-btn"
        accessibilityRole="button"
        accessibilityLabel="재밌었어요 마음 표시"
        onPress={handleLike}
        style={[styles.likeActionBtn, liked ? styles.likeActionBtnActive : null]}>
        <Text style={[styles.likeActionText, liked ? styles.likeActionTextActive : null]}>
          {liked ? '재밌었어요 ♥' : '재밌었어요 ♡'}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <SafeAreaView edges={['top', 'bottom']} style={styles.backdrop}>
        <Animated.View testID="tap-word-card-modal" style={[styles.cardShell, animatedCardStyle]}>
          <Animated.View style={[styles.haloRing, animatedGlowStyle]} pointerEvents="none" />
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={isExtraLargeFont}
            persistentScrollbar={isExtraLargeFont}>
            <View style={styles.headerRow}>
              <View style={styles.categoryChip}>
                <Text style={styles.categoryText}>{wordEntry.categoryLabel}</Text>
              </View>
              <Pressable
                testID="tap-word-close-btn"
                accessibilityRole="button"
                accessibilityLabel="단어 카드 닫기"
                onPress={onClose}
                style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>닫기</Text>
              </Pressable>
            </View>

            <View style={styles.wordHero}>
              <Text testID="tap-word-title" style={styles.wordTitle}>
                {wordEntry.word}
              </Text>
              <View testID="gold-waveform-svg">
                <VoiceWaveform12Bar
                  isPlaying={isSpeaking}
                  progress={readoutProgress}
                  height={44}
                  width={236}
                />
              </View>
              {activeVoiceBadge ? <VoiceSourceBadge badge={activeVoiceBadge} /> : null}
              {showAiDisclosure ? (
                <View testID="tap-word-ai-disclosure" style={styles.disclosurePill}>
                  <Text style={styles.disclosureText}>{aiDisclosureText}</Text>
                </View>
              ) : null}
              {showFallbackCaption ? (
                <Text testID="tap-word-fallback-notice" style={styles.voiceCaption}>
                  {`또박또박 들려 드려요 · ${isSlow ? '0.85x' : '0.88x'}`}
                </Text>
              ) : null}
            </View>

            {/* 단어 톡 3단계 진행 인디케이터: 낭독 → 풀이 → 추억질문 (각 단계 0.88x / 42클립 연동) */}
            <View
              testID="tap-word-step-indicator"
              accessibilityRole="tablist"
              style={styles.stepIndicatorRow}>
              {STEP_INDICATORS.map((item, idx) => {
                const isCurrent = activeStep === item.key;
                const isPassed = idx < activeStepIdx;
                return (
                  <Pressable
                    key={item.key}
                    testID={`tap-word-indicator-${item.key}`}
                    accessibilityRole="button"
                    accessibilityState={{selected: isCurrent}}
                    accessibilityLabel={`${item.label} 단계 듣기`}
                    onPress={() => {
                      handleSelectStep(item.key).catch(() => {});
                    }}
                    style={[
                      styles.stepIndicatorChip,
                      isCurrent
                        ? styles.stepIndicatorChipActive
                        : isPassed
                          ? styles.stepIndicatorChipPassed
                          : null,
                    ]}>
                    <Text
                      style={[
                        styles.stepIndicatorText,
                        isCurrent ? styles.stepIndicatorTextActive : null,
                      ]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View
              testID="tap-word-step-pronunciation"
              style={[
                styles.stepBox,
                activeStep === 'pronunciation' ? styles.stepBoxActive : null,
              ]}>
              <Text style={styles.stepLabel}>1단계 · 낭독 (또박또박 발음)</Text>
              <Text style={styles.pronunciationText}>{wordEntry.pronunciation}</Text>
            </View>

            <View
              testID="tap-word-step-meaning"
              style={[styles.stepBox, activeStep === 'meaning' ? styles.stepBoxActive : null]}>
              <Text style={styles.stepLabel}>2단계 · 풀이 (쉬운 한 줄 뜻)</Text>
              <View style={styles.tokenWrap}>
                {meaningTokens.map((tok, i) => {
                  const globalIdx = 1 + i;
                  const highlighted = isSpeaking && activeTokenIndex === globalIdx;
                  return (
                    <Text
                      key={`m-${i}`}
                      style={[
                        styles.bodyText,
                        isExtraLargeFont ? styles.unclippedLine : null,
                        highlighted ? styles.tokenHighlight : null,
                      ]}>
                      {tok}{' '}
                    </Text>
                  );
                })}
              </View>
            </View>

            <View
              testID="tap-word-step-example"
              style={[styles.stepBox, activeStep === 'example' ? styles.stepBoxActive : null]}>
              <Text style={styles.stepLabel}>3단계 · 생활 예문과 추억질문</Text>
              <View style={styles.tokenWrap}>
                {exampleTokens.map((tok, i) => {
                  const globalIdx = 1 + meaningTokens.length + i;
                  const highlighted = isSpeaking && activeTokenIndex === globalIdx;
                  return (
                    <Text
                      key={`e-${i}`}
                      style={[
                        styles.bodyText,
                        isExtraLargeFont ? styles.unclippedLine : null,
                        highlighted ? styles.tokenHighlight : null,
                      ]}>
                      {tok}{' '}
                    </Text>
                  );
                })}
              </View>
              <View testID="tap-word-memory-question-box" style={styles.memoryQuestionBox}>
                <Text style={styles.memoryQuestionLabel}>오늘의 추억질문</Text>
                <Text
                  testID="tap-word-memory-question-text"
                  style={[
                    styles.memoryQuestionText,
                    isExtraLargeFont ? styles.unclippedLine : null,
                  ]}>
                  {memoryQuestion}
                </Text>
              </View>
            </View>

            {isExtraLargeFont ? actionButtons : null}
          </ScrollView>

          {!isExtraLargeFont ? actionButtons : null}
        </Animated.View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: GHDS_COLORS.hanji.scrim,
    justifyContent: 'center',
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
  },
  cardShell: {
    maxHeight: '96%',
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.sheet,
    overflow: 'hidden',
  },
  haloRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    zIndex: 2,
  },
  bodyScroll: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingHorizontal: GHDS_SPACING.s5,
    paddingTop: GHDS_SPACING.s4,
    paddingBottom: GHDS_SPACING.s3,
    gap: GHDS_SPACING.s3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  categoryChip: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.capsule,
  },
  categoryText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 16,
    fontWeight: '700',
  },
  closeBtn: {
    minHeight: 56,
    minWidth: 72,
    paddingHorizontal: GHDS_SPACING.s4,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.capsule,
  },
  closeBtnText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  wordHero: {
    alignItems: 'center',
    gap: GHDS_SPACING.s1,
    paddingVertical: GHDS_SPACING.s1,
  },
  wordTitle: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
  },
  disclosurePill: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: GHDS_SPACING.s1,
    borderRadius: GHDS_RADIUS.capsule,
  },
  disclosureText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  voiceCaption: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  stepIndicatorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
    justifyContent: 'space-between',
  },
  stepIndicatorChip: {
    minHeight: 56,
    flexGrow: 1,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIndicatorChipActive: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  stepIndicatorChipPassed: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
  },
  stepIndicatorText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  stepIndicatorTextActive: {
    color: GHDS_COLORS.hanji.textOnAccent,
  },
  memoryQuestionBox: {
    marginTop: GHDS_SPACING.s2,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.tile,
    paddingHorizontal: GHDS_SPACING.s35,
    paddingVertical: GHDS_SPACING.s3,
    gap: 4,
  },
  memoryQuestionLabel: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 15,
    fontWeight: '700',
  },
  memoryQuestionText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 18,
    lineHeight: 27,
    fontWeight: '600',
  },
  memoryLinkActionBtn: {
    minHeight: 56,
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memoryLinkActionText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  unclippedLine: {
    lineHeight: undefined,
  },
  stepBox: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.tile,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    gap: 4,
  },
  stepBoxActive: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
  },
  stepLabel: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 15,
    fontWeight: '700',
  },
  pronunciationText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 21,
    fontWeight: '700',
  },
  tokenWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  bodyText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 19,
    lineHeight: 28,
  },
  tokenHighlight: {
    color: GHDS_COLORS.hanji.textAccent,
    fontWeight: '800',
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
  },
  stickyFooter: {
    paddingHorizontal: GHDS_SPACING.s5,
    paddingTop: GHDS_SPACING.s2,
    paddingBottom: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s2,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
  primaryActionBtn: {
    minHeight: 56,
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  secondaryActionBtn: {
    minHeight: 56,
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  localNoticeText: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  likeActionBtn: {
    minHeight: 56,
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  likeActionBtnActive: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
  },
  likeActionText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  likeActionTextActive: {
    color: GHDS_COLORS.hanji.textAccent,
  },
});
