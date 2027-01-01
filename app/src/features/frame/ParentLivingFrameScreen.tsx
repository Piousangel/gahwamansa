import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Image,
  PanResponder,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {
  BackTurn,
  PageTurn,
  PauseInk,
  VoiceWave,
} from '../../components/icons/HybridEditorialIcons';
import {STAGE_A_LIVING_FRAME_ENTRIES, type LivingFrameEntry} from '../../data/stageADemoData';
import {withSubjectParticle} from '../../lib/josa';
import {getSharedFamilySyncAdapter} from '../../lib/syncConfig';
import {
  createAudioClarityController,
  type AudioClarityController,
} from '../../native/audioClarityBridge';
import {syncFamilyWidgetSnapshot} from '../../native/familyWidget';
import {getRelationQuickReplies} from '../../shared/relationQuickReplies';
import {
  createSafeStageAPlayer,
  playStageAVoice,
  releaseStageAVoice,
  stopStageAVoice,
} from '../../shared/stageAMedia';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {roundScale} from '../../ui/bigText';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {
  HybridCapsule,
  HybridPhotoMat,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {useResolvedReduceMotion} from '../../ui/motion';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {StageAWaveform} from '../../ui/stageA/Primitives';
import {AmberBreathRing} from '../../ui/tactile/AmberBreathRing';
import {ElderCalmArrivalFrame} from '../../ui/tactile/ElderCalmArrivalCue';
import {WarmHeartEchoBanner} from '../../ui/tactile/WarmHeartEchoBanner';
import {ParentMoreSheet} from './ParentMoreSheet';

const HERO_RESERVED_VERTICAL_DP_BASE = 320;
const HERO_RESERVED_VERTICAL_DP_HEART = 390;
const COMPACT_LARGE_FONT_MAX_W = 520;
const HERO_LARGE_FONT_BASE = 300;
const HERO_LARGE_FONT_HEART = 264;
const HERO_XL_FONT_BASE = 240;
const HERO_XL_FONT_HEART = 216;
const SWIPE_THRESHOLD_DX = 36;

export interface ParentLivingFrameProps {
  readonly entries?: readonly LivingFrameEntry[];
  readonly initialIndex?: number;
  readonly isLinked?: boolean;
  readonly onOpenConnect?: () => void;
  readonly onOpenStandBy?: (entry: LivingFrameEntry, index: number) => void;
  readonly onOpenVoiceReply?: (entry: LivingFrameEntry) => void;
  readonly onOpenSundayInterview?: (week?: number) => void;
  readonly onOpenSettings?: () => void;
  readonly onSwitchToChild?: () => void;
  readonly onResetRole?: () => void;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function extractPhotoUri(source: LivingFrameEntry['photo']): string | null {
  if (source && typeof source === 'object' && !Array.isArray(source) && 'uri' in source) {
    const u = (source as {uri?: unknown}).uri;
    return typeof u === 'string' && u.trim().length > 0 ? u.trim() : null;
  }
  try {
    const resolved = Image.resolveAssetSource?.(source);
    if (resolved && typeof resolved.uri === 'string' && resolved.uri.trim().length > 0) {
      return resolved.uri.trim();
    }
  } catch {
    // 미지원 환경 안전 폴백
  }
  return null;
}

/**
 * 부모님 거실 가족 액자 — GHDS v2.0 (G3-02 · G3-S2 · G3-S4).
 * - 무테 대형 가족 사진(1.0x 화면 54%+) + 좌우 은은한 화살표 및 가로 스와이프
 * - 단일 조각형 메인 CTA(목소리 듣기 + 우측 인라인 0.85x 통합) + 절제된 2보조 액션(마음 전하기 · 목소리 답장)
 * - 1.5x 대형 폰트에서도 2열 보조 유지(5단 풀폭 캡슐벽 금지), belowFold 잘린 카드 0px
 * - 부가 기능(일요일 이야기 · 가족 번호 연결 · 자녀 화면 전환 · 설정)은 비-상업 ParentMoreSheet에 수납
 */
export function ParentLivingFrameScreen({
  entries,
  initialIndex = 0,
  isLinked = false,
  onOpenConnect,
  onOpenStandBy,
  onOpenVoiceReply,
  onOpenSundayInterview,
  onOpenSettings,
  onSwitchToChild,
  onResetRole,
}: ParentLivingFrameProps) {
  const {width: winW, height: winH, fontScale: rawFontScale} = useWindowDimensions();
  const fontScale = roundScale(rawFontScale);
  const isCompactPhone = winW > 0 && winW < COMPACT_LARGE_FONT_MAX_W;
  const isLargeFont = fontScale >= 1.5 && isCompactPhone;
  const isExtraLargeFont = fontScale >= 1.8 && isCompactPhone;
  const insets = useSafeInsetsOptional();
  const resolvedReduceMotion = useResolvedReduceMotion();
  const adapter = getSharedFamilySyncAdapter();
  const [sharedLetters, setSharedLetters] = useState<readonly LivingFrameEntry[]>(
    () => adapter.getSnapshot().letters,
  );
  const [slowClarity, setSlowClarity] = useState<boolean>(
    () => adapter.getSnapshot().elderAudioClarityPref,
  );

  useEffect(() => {
    const initSnap = adapter.getSnapshot();
    if (entries === undefined) {
      setSharedLetters(initSnap.letters);
    }
    setSlowClarity(initSnap.elderAudioClarityPref);
    return adapter.subscribe(snap => {
      if (entries === undefined) {
        setSharedLetters(snap.letters);
      }
      setSlowClarity(snap.elderAudioClarityPref);
    });
  }, [adapter, entries]);

  const resolvedEntries = entries ?? sharedLetters;
  const safeList = resolvedEntries.length > 0 ? resolvedEntries : STAGE_A_LIVING_FRAME_ENTRIES;
  const [index, setIndex] = useState(Math.max(0, Math.min(safeList.length - 1, initialIndex)));
  const [playing, setPlaying] = useState(false);
  const [heartSent, setHeartSent] = useState(false);
  const [heartSeq, setHeartSeq] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const playerRef = useRef<VoicePlayer | null>(null);
  const clarityRef = useRef<AudioClarityController | null>(null);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    clarityRef.current = createAudioClarityController({
      playbackRate: 1.0,
      consonantBoostDb: 4,
      speakerphone: true,
    });
    return () => {
      releaseStageAVoice(playerRef.current).catch(() => {});
      clarityRef.current?.release().catch(() => {});
      playerRef.current = null;
      clarityRef.current = null;
    };
  }, []);

  useEffect(() => {
    setIndex(i => Math.max(0, Math.min(safeList.length - 1, i)));
  }, [safeList.length]);

  const safeIndex = Math.max(0, Math.min(safeList.length - 1, index));
  const entry = safeList[safeIndex];
  const relationSpec = getRelationQuickReplies(entry.relation);
  const senderSubject = withSubjectParticle(entry.senderName, relationSpec.useFriendlyNameSuffix);
  const entryPhotoUri = extractPhotoUri(entry.photo);

  useEffect(() => {
    syncFamilyWidgetSnapshot({
      senderLabel: `${entry.senderRoleLabel} ${senderSubject} 보낸 사진`,
      caption: entry.caption.replace(/\n/g, ' '),
      dateLabel: entry.dateLabel,
      hasVoice: entry.voiceDurationSec > 0,
      photoUri: entryPhotoUri,
    }).catch(() => {});
  }, [entry.caption, entry.dateLabel, entry.senderRoleLabel, entry.voiceDurationSec, entryPhotoUri, senderSubject]);

  const handlePrev = useCallback(() => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setPlaying(false);
    setHeartSent(false);
    setIndex(i => {
      const cur = Math.max(0, Math.min(safeList.length - 1, i));
      return cur <= 0 ? safeList.length - 1 : cur - 1;
    });
  }, [safeList.length]);

  const handleNext = useCallback(() => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setPlaying(false);
    setHeartSent(false);
    setIndex(i => {
      const cur = Math.max(0, Math.min(safeList.length - 1, i));
      return cur >= safeList.length - 1 ? 0 : cur + 1;
    });
  }, [safeList.length]);

  const swipeResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 16 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderRelease: (_evt, gesture) => {
          if (gesture.dx <= -SWIPE_THRESHOLD_DX) {
            handleNext();
          } else if (gesture.dx >= SWIPE_THRESHOLD_DX) {
            handlePrev();
          }
        },
      }),
    [handleNext, handlePrev],
  );

  const handleToggleClarity = () => {
    const next = !slowClarity;
    setSlowClarity(next);
    adapter.setElderAudioClarityPref(next);
    playerRef.current?.setRate?.(next ? 0.85 : 1.0);
    clarityRef.current?.setSlowClearMode(next).catch(() => {});
  };

  const handleTogglePlay = async () => {
    if (playing) {
      await stopStageAVoice(playerRef.current);
      await clarityRef.current?.stop();
      setPlaying(false);
      return;
    }
    const rate: 0.85 | 1.0 = slowClarity ? 0.85 : 1.0;
    setPlaying(true);
    const clarityStatus = await clarityRef.current?.play(entry.voiceUri, {
      playbackRate: rate,
      consonantBoostDb: 4,
      speakerphone: true,
    });
    if (clarityStatus?.mode !== 'native') {
      await playStageAVoice(playerRef.current, entry.voiceUri, entry.voiceDurationSec, rate);
    }
  };

  const handleToggleHeart = () => {
    setHeartSent(prev => {
      const next = !prev;
      if (next) {
        setHeartSeq(seq => seq + 1);
        getSharedFamilySyncAdapter()
          .recordPresenceEvent({
            familyId: 'family-gahwa-1',
            actorRole: 'parent',
            eventType: 'sent_heart',
            targetId: entry.id,
          })
          .catch(() => {});
      }
      return next;
    });
  };

  const viewportH = winH > 0 ? winH : 844;
  const safeTopPad = Math.max(GHDS_SPACING.s3, insets.top + GHDS_SPACING.s1);
  const firstFoldBottomPad = Math.max(
    isExtraLargeFont ? GHDS_SPACING.s8 + GHDS_SPACING.s2 : GHDS_SPACING.s6,
    insets.bottom + GHDS_SPACING.s45,
  );
  const reservedVerticalDp = heartSent
    ? HERO_RESERVED_VERTICAL_DP_HEART
    : HERO_RESERVED_VERTICAL_DP_BASE;
  const availableHeroH = viewportH - safeTopPad - firstFoldBottomPad - reservedVerticalDp;
  const largeFontHeroHeight = isExtraLargeFont
    ? heartSent
      ? HERO_XL_FONT_HEART
      : HERO_XL_FONT_BASE
    : heartSent
      ? Math.max(HERO_LARGE_FONT_HEART, Math.min(340, Math.round(availableHeroH)))
      : Math.max(HERO_LARGE_FONT_BASE, Math.min(380, Math.round(availableHeroH)));
  const heroHeight = isLargeFont
    ? largeFontHeroHeight
    : heartSent
      ? Math.max(360, Math.min(416, Math.round(availableHeroH)))
      : Math.max(440, Math.min(476, Math.round(availableHeroH)));

  return (
    <View style={styles.root}>
      <ScrollView
        testID="parent-living-frame"
        style={styles.root}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View
          testID="living-frame-first-fold"
          style={[
            styles.firstFold,
            isExtraLargeFont ? styles.firstFoldExtraLarge : null,
            {minHeight: viewportH, paddingTop: safeTopPad, paddingBottom: firstFoldBottomPad},
          ]}>
          {/* 상단 무테두리 폴리오: 좌 가화만사성 · 우 탁상 액자 + 더보기 */}
          <View
            testID="living-frame-folio-bar"
            style={[styles.folioBar, isLargeFont ? styles.folioBarLargeFont : null]}>
            <HybridText variant="b2Folio" accessibilityRole="header">
              가화만사성
            </HybridText>
            <View style={styles.folioRight}>
              <HybridCapsule
                testID="living-frame-standby-btn"
                variant="elderTopPill"
                label="탁상 액자"
                onPress={() => onOpenStandBy?.(entry, safeIndex)}
              />
              <HybridCapsule
                testID="living-frame-more-btn"
                variant="elderTopPill"
                label="더보기"
                onPress={() => setMoreOpen(true)}
              />
            </View>
          </View>

          {/* 무테 대형 가족 사진 히어로(1.0x 54%+) + 가로 스와이프 + 은은한 좌우 탐색 화살표 */}
          <ElderCalmArrivalFrame testID="living-frame-hanji-spread" transitionKey={safeIndex}>
            <View
              testID="living-frame-photo-swipe"
              style={styles.photoMat}
              accessibilityActions={[
                {name: 'increment', label: '다음 장'},
                {name: 'decrement', label: '이전 장'},
              ]}
              onAccessibilityAction={event => {
                if (event.nativeEvent.actionName === 'increment') {
                  handleNext();
                } else if (event.nativeEvent.actionName === 'decrement') {
                  handlePrev();
                }
              }}
              {...swipeResponder.panHandlers}>
              <HybridPhotoMat
                testID="living-frame-photo"
                source={entry.photo}
                height={heroHeight}
                radius={22}
                objectPosition="center 22%"
                accessibilityLabel={entry.photoAlt}
              />
              <GhdsPressable
                testID="living-frame-prev"
                accessibilityRole="button"
                accessibilityLabel="이전 장"
                onPress={handlePrev}
                style={[styles.edgeNavBtn, styles.edgeNavLeft]}>
                <View style={styles.edgeNavCircle}>
                  <BackTurn size={20} color={GHDS_COLORS.hanji.textWarm} />
                </View>
              </GhdsPressable>
              <GhdsPressable
                testID="living-frame-next"
                accessibilityRole="button"
                accessibilityLabel="다음 장"
                onPress={handleNext}
                style={[styles.edgeNavBtn, styles.edgeNavRight]}>
                <View style={styles.edgeNavCircle}>
                  <PageTurn size={20} color={GHDS_COLORS.hanji.textWarm} />
                </View>
              </GhdsPressable>
            </View>
          </ElderCalmArrivalFrame>

          {/* 킨포크 모노그래프 북플레이트 도크 */}
          <View style={styles.editorialDock}>
            <View style={styles.bookplateHead}>
              <HybridText testID="living-frame-caption" variant="b2Caption">
                {entry.caption}
              </HybridText>
              <GhdsText
                testID="living-frame-counter"
                role="elderMeta"
                tone="secondary"
                align="center"
                style={styles.metaGap}>
                {`${entry.senderRoleLabel} ${entry.senderName} · ${entry.dateLabel} · ${safeIndex + 1} / ${safeList.length}`}
              </GhdsText>
            </View>

            {playing ? (
              <HybridToneSurface
                testID="living-frame-playing"
                padding={GHDS_SPACING.s3}
                gap={GHDS_SPACING.touchGapMin}>
                <AmberBreathRing
                  testID="living-frame-amber-breath-ring"
                  mode="playing"
                  intensity={slowClarity ? 0.85 : 0.72}
                  statusLabelOverride={
                    slowClarity
                      ? '0.85x 또렷 듣기 · 천천히 들려드리고 있어요'
                      : '가족 목소리를 들려드리고 있어요'
                  }
                  elder
                  embedded
                />
                <StageAWaveform active tone="pine" />
                <HybridText variant="b2Body" colorOverride={GHDS_COLORS.hanji.textAccent} align="center">
                  {entry.voiceTranscript}
                </HybridText>
              </HybridToneSurface>
            ) : null}

            {heartSent ? (
              <WarmHeartEchoBanner
                testID="living-frame-heart-echo"
                visible
                senderLine={`${entry.senderRoleLabel} ${entry.senderName}`}
                triggerKey={heartSeq}
                reduceMotionOverride={resolvedReduceMotion ?? undefined}
              />
            ) : null}

            <View style={styles.actionsBlock}>
              {entry.voiceDurationSec > 0 ? (
                <View
                  testID="living-frame-voice-control"
                  style={[
                    styles.voiceMainPill,
                    isExtraLargeFont ? styles.voiceMainPillExtraLarge : null,
                  ]}>
                  <GhdsPressable
                    testID="living-frame-listen-btn"
                    accessibilityRole="button"
                    accessibilityLabel={
                      playing
                        ? `잠시 멈추기 ${formatSec(entry.voiceDurationSec)}`
                        : `목소리 듣기 ${formatSec(entry.voiceDurationSec)}`
                    }
                    onPress={() => {
                      handleTogglePlay().catch(() => {});
                    }}
                    style={styles.voiceListenArea}>
                    {playing ? (
                      <PauseInk
                        size={24}
                        color={GHDS_COLORS.hanji.textOnAccent}
                        accentColor={GHDS_COLORS.hanji.bgPrimary}
                      />
                    ) : (
                      <VoiceWave
                        size={24}
                        color={GHDS_COLORS.hanji.textOnAccent}
                        accentColor={GHDS_COLORS.hanji.bgPrimary}
                      />
                    )}
                    <GhdsText
                      role="elderButton"
                      tone="onAccent"
                      align="center"
                      style={styles.voiceListenLabel}>
                      {isExtraLargeFont
                        ? playing
                          ? `잠시 멈추기\n${formatSec(entry.voiceDurationSec)}`
                          : `목소리 듣기\n${formatSec(entry.voiceDurationSec)}`
                        : playing
                          ? `잠시 멈추기 · ${formatSec(entry.voiceDurationSec)}`
                          : `목소리 듣기 · ${formatSec(entry.voiceDurationSec)}`}
                    </GhdsText>
                  </GhdsPressable>

                  <GhdsPressable
                    testID="living-frame-clarity-toggle"
                    accessibilityRole="button"
                    accessibilityState={{selected: slowClarity}}
                    accessibilityLabel={
                      slowClarity ? '0.85x 또렷 듣기 켜짐' : '0.85x 또렷 듣기'
                    }
                    onPress={handleToggleClarity}
                    style={[
                      styles.inlineClarityBtn,
                      slowClarity ? styles.inlineClarityActive : styles.inlineClarityOff,
                    ]}>
                    <GhdsText
                      role="elderButton"
                      tone={slowClarity ? 'accent' : 'onAccent'}
                      align="center">
                      0.85x
                    </GhdsText>
                  </GhdsPressable>
                </View>
              ) : (
                <HybridToneSurface
                  testID="living-frame-text-only-note"
                  tone="pressed"
                  padding={GHDS_SPACING.s35}
                  gap={GHDS_SPACING.s1}>
                  <GhdsText role="elderBody" tone="primary" align="center">
                    사진과 따뜻한 한 줄 글이 함께 도착했어요
                  </GhdsText>
                </HybridToneSurface>
              )}

              {/* 절제된 2보조 액션: 1.0x·1.5x 모두 2열 균형 유지 (5단 풀폭 캡슐벽 금지), 2.0x에서만 안전 세로 스택 */}
              <View
                testID="living-frame-gesture-bar"
                style={[
                  styles.gestureBar,
                  isExtraLargeFont ? styles.gestureBarExtraLarge : null,
                ]}>
                <HybridCapsule
                  testID="living-frame-heart-btn"
                  variant={heartSent ? 'elderGhostWax' : 'elderGhost'}
                  icon="heart"
                  iconSize={22}
                  selected={heartSent}
                  label={heartSent ? '마음 전함' : '마음 전하기'}
                  onPress={handleToggleHeart}
                  style={isExtraLargeFont ? styles.gestureExtraLargeBtn : styles.gestureFlex}
                />
                <HybridCapsule
                  testID="living-frame-reply-btn"
                  variant="elderGhost"
                  icon="mic"
                  iconSize={22}
                  label="목소리 답장"
                  onPress={() => onOpenVoiceReply?.(entry)}
                  style={isExtraLargeFont ? styles.gestureExtraLargeBtn : styles.gestureFlex}
                />
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      <ParentMoreSheet
        visible={moreOpen}
        isLinked={isLinked}
        onClose={() => setMoreOpen(false)}
        onOpenSundayInterview={onOpenSundayInterview}
        onOpenConnect={onOpenConnect}
        onSwitchToChild={onSwitchToChild}
        onOpenSettings={onOpenSettings}
        onResetRole={onResetRole}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
  scrollContent: {
    flexGrow: 1,
  },
  firstFold: {
    paddingTop: GHDS_SPACING.s35,
    paddingBottom: GHDS_SPACING.s6,
    justifyContent: 'space-between',
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    gap: GHDS_SPACING.s3,
  },
  firstFoldExtraLarge: {
    justifyContent: 'flex-start',
    gap: GHDS_SPACING.s35,
  },
  folioBar: {
    minHeight: GHDS_SPACING.touchMin,
    paddingHorizontal: GHDS_SPACING.screenPadX,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  folioBarLargeFont: {
    marginBottom: GHDS_SPACING.s1,
  },
  folioRight: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    flexShrink: 1,
  },
  photoMat: {
    paddingHorizontal: GHDS_SPACING.s4,
    position: 'relative',
    justifyContent: 'center',
  },
  edgeNavBtn: {
    position: 'absolute',
    minWidth: GHDS_SPACING.touchMin,
    minHeight: GHDS_SPACING.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  edgeNavLeft: {
    left: GHDS_SPACING.s5,
  },
  edgeNavRight: {
    right: GHDS_SPACING.s5,
  },
  edgeNavCircle: {
    minWidth: 36,
    minHeight: 36,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorialDock: {
    paddingHorizontal: GHDS_SPACING.screenPadX,
    gap: GHDS_SPACING.s3,
  },
  bookplateHead: {alignItems: 'center'},
  metaGap: {marginTop: GHDS_SPACING.s1},
  actionsBlock: {gap: 12},
  voiceMainPill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: GHDS_SPACING.touchElderRecord,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    paddingLeft: GHDS_SPACING.s4,
    paddingRight: GHDS_SPACING.s2,
    paddingVertical: GHDS_SPACING.s1,
    gap: GHDS_SPACING.s2,
  },
  voiceMainPillExtraLarge: {
    flexWrap: 'wrap',
    justifyContent: 'center',
    borderRadius: GHDS_RADIUS.surface,
    paddingVertical: GHDS_SPACING.s2,
  },
  voiceListenArea: {
    flex: 1,
    minHeight: GHDS_SPACING.touchElderPrimary,
    minWidth: 160,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: GHDS_SPACING.s2,
  },
  voiceListenLabel: {
    flexShrink: 1,
  },
  inlineClarityBtn: {
    minHeight: GHDS_SPACING.touchMin,
    minWidth: 72,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineClarityOff: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    borderWidth: 2,
    borderColor: GHDS_COLORS.hanji.surfaceElevated,
  },
  inlineClarityActive: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
  },
  gestureBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
  },
  gestureBarExtraLarge: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: GHDS_SPACING.touchGapMin,
  },
  gestureFlex: {
    flex: 1,
    minWidth: 120,
  },
  gestureExtraLargeBtn: {
    width: '100%',
    minHeight: GHDS_SPACING.touchElderPrimary,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    paddingHorizontal: GHDS_SPACING.s4,
  },
});
