import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {STAGE_A_LIVING_FRAME_ENTRIES, type LivingFrameEntry} from '../../data/stageADemoData';
import {withSubjectParticle} from '../../lib/josa';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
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
import {GHDS_COLORS, GHDS_DURATIONS, GHDS_SPACING} from '../../design-system';
import {roundScale} from '../../ui/bigText';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {
  HybridCapsule,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {V4AudioPlayerBar} from '../../ui/hybrid/V4AudioPlayerBar';
import {V4PhotoMetaNavRow} from '../../ui/hybrid/V4PhotoMetaNavRow';
import {V4SwipePhotoGallery} from '../../ui/hybrid/V4SwipePhotoGallery';
import {useResolvedReduceMotion} from '../../ui/motion';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {ElderCalmArrivalFrame} from '../../ui/tactile/ElderCalmArrivalCue';
import {cancelPendingTactileHaptics, triggerTactileHaptic} from '../../ui/tactile/tactileHaptics';
import {WarmHeartEchoBanner} from '../../ui/tactile/WarmHeartEchoBanner';
import {ParentMoreSheet} from './ParentMoreSheet';

const HERO_RESERVED_VERTICAL_DP_BASE = 328;
const HERO_RESERVED_VERTICAL_DP_HEART = 396;
const COMPACT_LARGE_FONT_MAX_W = 520;
const HERO_PLAYING_SHRINK_DP = 76;
const HERO_PLAYING_MIN_DP = 240;
const HERO_LARGE_FONT_SHRINK_DP = 36;
const HERO_LARGE_FONT_BASE = 320;
const HERO_LARGE_FONT_MAX = 380;
const HERO_LARGE_FONT_HEART = 300;
const HERO_LARGE_FONT_HEART_MAX = 340;
const HERO_XL_FONT_BASE = 312;
const HERO_XL_FONT_HEART = 300;
const SCROLL_SAFE_BOTTOM_EXTRA = 28;
const BOTTOM_SAFE_GUARD_MIN_H = 16;

export interface ParentLivingFrameProps {
  readonly entries?: readonly LivingFrameEntry[];
  readonly initialIndex?: number;
  readonly isLinked?: boolean;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onOpenConnect?: () => void;
  readonly onOpenStandBy?: (entry: LivingFrameEntry, index: number) => void;
  readonly onOpenVoiceReply?: (entry: LivingFrameEntry) => void;
  readonly onOpenSundayInterview?: (week?: number) => void;
  readonly onOpenSettings?: () => void;
  readonly onSwitchToChild?: () => void;
  readonly onResetRole?: () => void;
}

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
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
 * 부모님 거실 가족 액자 — v4.1 (P0-1 · P0-2 · P0-3 · P0-6 · P1 축 1/3/6 전수 해소).
 * - 재생 시 V4AudioPlayerBar가 제자리에서 Play ↔ Pause + 24바 파형 스크러버 + 2줄 인라인 자막으로 전환(하단 액션·제스처 바 100% 보존).
 * - fontScale >= 1.35 시 자연 스크롤 + 하단 SafeArea + 28dp 여백 + 사진 최소 300dp+ 보장 + 작성자·날짜/번호 2줄 분리.
 * - 상단 아이콘 의미 정합(탁상 액자 FrameCorners · 더보기 DotsThree), 무테 경량 틴트 버튼, Android elevation 0.
 */
export function ParentLivingFrameScreen({
  entries,
  initialIndex = 0,
  isLinked = false,
  syncAdapter,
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
  const isLargeFont = fontScale >= 1.35 && isCompactPhone;
  const isStackedActions = fontScale >= 1.45 && isCompactPhone;
  const isExtraLargeFont = fontScale >= 1.8 && isCompactPhone;
  const insets = useSafeInsetsOptional();
  const resolvedReduceMotion = useResolvedReduceMotion();
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [sharedLetters, setSharedLetters] = useState<readonly LivingFrameEntry[]>(
    () => adapter.getSnapshot().letters,
  );
  const [slowClarity, setSlowClarity] = useState<boolean>(
    () => adapter.getSnapshot().elderAudioClarityPref,
  );
  const prevHeadIdRef = useRef<string | undefined>(adapter.getSnapshot().letters[0]?.id);
  const playerRef = useRef<VoicePlayer | null>(null);
  const clarityRef = useRef<AudioClarityController | null>(null);

  useEffect(() => {
    const initSnap = adapter.getSnapshot();
    if (entries === undefined) {
      setSharedLetters(initSnap.letters);
      prevHeadIdRef.current = initSnap.letters[0]?.id;
    }
    setSlowClarity(initSnap.elderAudioClarityPref);
    return adapter.subscribe(snap => {
      if (entries === undefined) {
        setSharedLetters(snap.letters);
        const nextHeadId = snap.letters[0]?.id;
        if (nextHeadId && nextHeadId !== prevHeadIdRef.current) {
          prevHeadIdRef.current = nextHeadId;
          stopStageAVoice(playerRef.current).catch(() => {});
          clarityRef.current?.stop().catch(() => {});
          setPlaying(false);
          setElapsedSec(0);
          setHeartSent(false);
          setIndex(0);
        }
      }
      setSlowClarity(snap.elderAudioClarityPref);
    });
  }, [adapter, entries]);

  const resolvedEntries = entries ?? sharedLetters;
  const safeList = resolvedEntries.length > 0 ? resolvedEntries : STAGE_A_LIVING_FRAME_ENTRIES;
  const [index, setIndex] = useState(Math.max(0, Math.min(safeList.length - 1, initialIndex)));
  const [playing, setPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [heartSent, setHeartSent] = useState(false);
  const [heartSeq, setHeartSeq] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    clarityRef.current = createAudioClarityController({
      playbackRate: 1.0,
      consonantBoostDb: 4,
      speakerphone: true,
    });
    return () => {
      cancelPendingTactileHaptics();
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
    if (!playing || entry.voiceDurationSec <= 0) {
      return undefined;
    }
    const timer = setInterval(() => {
      setElapsedSec(prev => {
        if (prev + 1 >= entry.voiceDurationSec) {
          setPlaying(false);
          return 0;
        }
        return prev + 1;
      });
    }, GHDS_DURATIONS.interviewTickMs);
    return () => clearInterval(timer);
  }, [playing, entry.voiceDurationSec]);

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
    setElapsedSec(0);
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
    setElapsedSec(0);
    setHeartSent(false);
    setIndex(i => {
      const cur = Math.max(0, Math.min(safeList.length - 1, i));
      return cur >= safeList.length - 1 ? 0 : cur + 1;
    });
  }, [safeList.length]);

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
      setElapsedSec(0);
      return;
    }
    const rate: 0.85 | 1.0 = slowClarity ? 0.85 : 1.0;
    setElapsedSec(0);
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
    const next = !heartSent;
    setHeartSent(next);
    if (next) {
      triggerTactileHaptic('heart', {reduceMotion: Boolean(resolvedReduceMotion)});
      setHeartSeq(seq => seq + 1);
      adapter
        .recordPresenceEvent({
          familyId: 'family-gahwa-1',
          actorRole: 'parent',
          eventType: 'sent_heart',
          targetId: entry.id,
        })
        .catch(() => {});
    }
  };

  const viewportH = winH > 0 ? winH : 844;
  const bottomSafeGuardH = Math.max(insets.bottom, BOTTOM_SAFE_GUARD_MIN_H);
  const scrollViewportH = Math.max(320, viewportH - bottomSafeGuardH);
  const safeTopPad = Math.max(GHDS_SPACING.s3, insets.top + GHDS_SPACING.s1);
  const firstFoldBottomPad = isLargeFont ? SCROLL_SAFE_BOTTOM_EXTRA : GHDS_SPACING.s6;
  const reservedVerticalDp = heartSent
    ? HERO_RESERVED_VERTICAL_DP_HEART
    : HERO_RESERVED_VERTICAL_DP_BASE;
  const availableHeroH = scrollViewportH - safeTopPad - firstFoldBottomPad - reservedVerticalDp;
  const largeFontHeroHeight = isExtraLargeFont
    ? heartSent
      ? HERO_XL_FONT_HEART
      : HERO_XL_FONT_BASE
    : heartSent
      ? Math.max(
          HERO_LARGE_FONT_HEART - HERO_LARGE_FONT_SHRINK_DP,
          Math.min(
            HERO_LARGE_FONT_HEART_MAX - HERO_LARGE_FONT_SHRINK_DP,
            Math.round(availableHeroH) - HERO_LARGE_FONT_SHRINK_DP,
          ),
        )
      : Math.max(
          HERO_LARGE_FONT_BASE - HERO_LARGE_FONT_SHRINK_DP,
          Math.min(
            HERO_LARGE_FONT_MAX - HERO_LARGE_FONT_SHRINK_DP,
            Math.round(availableHeroH) - HERO_LARGE_FONT_SHRINK_DP,
          ),
        );
  const baseHeroHeight = isLargeFont
    ? largeFontHeroHeight
    : heartSent
      ? Math.max(360, Math.min(416, Math.round(availableHeroH)))
      : Math.max(440, Math.min(476, Math.round(availableHeroH)));
  const heroHeight =
    !isLargeFont && playing
      ? Math.max(HERO_PLAYING_MIN_DP, baseHeroHeight - HERO_PLAYING_SHRINK_DP)
      : baseHeroHeight;

  return (
    <View style={styles.root}>
      <ScrollView
        testID="parent-living-frame"
        style={styles.root}
        contentContainerStyle={[
          styles.scrollContent,
          isLargeFont ? {paddingBottom: SCROLL_SAFE_BOTTOM_EXTRA} : null,
        ]}
        showsVerticalScrollIndicator={false}>
        <View
          testID="living-frame-first-fold"
          style={[
            styles.firstFold,
            isLargeFont ? styles.firstFoldScrollMode : {minHeight: scrollViewportH},
            {paddingTop: safeTopPad, paddingBottom: firstFoldBottomPad},
          ]}>
          {/* 상단 폴리오: 좌 가화만사성 · 우 무테 경량 틴트 탁상 액자(FrameCorners) + 더보기(DotsThree) */}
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
                icon="frame"
                iconWeight="regular"
                iconSize={18}
                label="탁상 액자"
                onPress={() => onOpenStandBy?.(entry, safeIndex)}
              />
              <HybridCapsule
                testID="living-frame-more-btn"
                variant="elderTopPill"
                icon="more"
                iconWeight="bold"
                iconSize={18}
                label="더보기"
                onPress={() => setMoreOpen(true)}
              />
            </View>
          </View>

          {/* 무테 대형 가족 사진 히어로: 오버레이 화살표 0건 · 0.5px 이너 림 · 60fps 스와이프 */}
          <ElderCalmArrivalFrame
            testID="living-frame-hanji-spread"
            transitionKey="living-frame-initial"
            reduceMotionOverride={resolvedReduceMotion ?? undefined}>
            <View style={styles.photoMat}>
              <V4SwipePhotoGallery
                testID="living-frame-photo-swipe"
                photoTestID="living-frame-photo"
                source={entry.photo}
                height={heroHeight}
                radius={22}
                objectPosition="center 22%"
                accessibilityLabel={entry.photoAlt}
                transitionKey={entry.id}
                onPrev={handlePrev}
                onNext={handleNext}
                reduceMotionOverride={resolvedReduceMotion ?? undefined}
              />
            </View>
          </ElderCalmArrivalFrame>

          {/* 북플레이트 도크 + 분리 메타 탐색 + 제자리 인라인 오디오 플레이어 바 + 2보조 스쿼클 액션 */}
          <View style={styles.editorialDock}>
            <View style={styles.bookplateHead}>
              <HybridText testID="living-frame-caption" variant="b2Caption">
                {entry.caption}
              </HybridText>
              <V4PhotoMetaNavRow
                senderDateText={`${entry.senderRoleLabel} ${entry.senderName} · ${entry.dateLabel}`}
                currentIndex={safeIndex}
                totalCount={safeList.length}
                stacked={isLargeFont}
                onPrev={handlePrev}
                onNext={handleNext}
              />
            </View>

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
                <V4AudioPlayerBar
                  testID="audio-player-bar"
                  playing={playing}
                  durationSec={entry.voiceDurationSec}
                  elapsedSec={elapsedSec}
                  durationLabel={formatSec(entry.voiceDurationSec)}
                  elapsedLabel={formatSec(elapsedSec)}
                  slowClarity={slowClarity}
                  transcript={entry.voiceTranscript}
                  extraLargeFont={isExtraLargeFont}
                  onTogglePlay={() => {
                    handleTogglePlay().catch(() => {});
                  }}
                  onToggleClarity={handleToggleClarity}
                  reduceMotionOverride={resolvedReduceMotion ?? undefined}
                />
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

              {/* 하단 2보조 스쿼클 액션: 1.0x 2열 균형 · 1.45x+(1.5x/2.0x) 풀폭 안전 스택으로 넉넉한 여백 */}
              <View
                testID="living-frame-gesture-bar"
                style={[
                  styles.gestureBar,
                  isStackedActions ? styles.gestureBarStacked : null,
                ]}>
                <HybridCapsule
                  testID="living-frame-heart-btn"
                  variant={heartSent ? 'elderLinenWarm' : 'elderLinen'}
                  icon="heart"
                  iconWeight={heartSent ? 'fill' : 'duotone'}
                  iconSize={22}
                  selected={heartSent}
                  hapticKind="none"
                  label={heartSent ? '마음 전함' : '마음 전하기'}
                  onPress={handleToggleHeart}
                  style={isStackedActions ? styles.gestureStackedBtn : styles.gestureFlex}
                />
                <HybridCapsule
                  testID="living-frame-reply-btn"
                  variant="elderLinen"
                  icon="mic"
                  iconWeight="duotone"
                  iconSize={22}
                  label="목소리 답장"
                  onPress={() => onOpenVoiceReply?.(entry)}
                  style={isStackedActions ? styles.gestureStackedBtn : styles.gestureFlex}
                />
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      <View
        testID="living-frame-bottom-safe-guard"
        accessible={false}
        style={[styles.bottomSafeGuard, {minHeight: bottomSafeGuardH}]}
      />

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
  firstFoldScrollMode: {
    justifyContent: 'flex-start',
    gap: GHDS_SPACING.s4,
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
  },
  editorialDock: {
    paddingHorizontal: GHDS_SPACING.screenPadX,
    gap: GHDS_SPACING.s3,
  },
  bookplateHead: {alignItems: 'center'},
  actionsBlock: {gap: 12},
  gestureBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
  },
  gestureBarStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: GHDS_SPACING.touchGapMin,
  },
  gestureFlex: {
    flex: 1,
    minWidth: 120,
  },
  gestureStackedBtn: {
    width: '100%',
    minHeight: GHDS_SPACING.touchElderPrimary,
    paddingHorizontal: GHDS_SPACING.s4,
  },
  bottomSafeGuard: {
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
});
