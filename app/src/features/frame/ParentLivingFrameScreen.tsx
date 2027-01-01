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
import {GHDS_COLORS, GHDS_SPACING} from '../../design-system';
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
import {AmberBreathRing} from '../../ui/tactile/AmberBreathRing';
import {ElderCalmArrivalFrame} from '../../ui/tactile/ElderCalmArrivalCue';
import {WarmHeartEchoBanner} from '../../ui/tactile/WarmHeartEchoBanner';
import {ParentMoreSheet} from './ParentMoreSheet';

const HERO_RESERVED_VERTICAL_DP_BASE = 328;
const HERO_RESERVED_VERTICAL_DP_HEART = 396;
const COMPACT_LARGE_FONT_MAX_W = 520;
const HERO_LARGE_FONT_BASE = 300;
const HERO_LARGE_FONT_HEART = 264;
const HERO_XL_FONT_BASE = 240;
const HERO_XL_FONT_HEART = 216;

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
 * 부모님 거실 가족 액자 — v4 6대 UI/모션 크래프트 전면 재건.
 * - 사진 위 오버레이 화살표 0건: 60fps Reanimated 스와이프 크로스페이드 + 미세 패럴랙스 + 사진 바깥 메타 탐색.
 * - 독립 오디오 플레이어 바(#FCF9F3 코튼 스쿼클): 좌측 테라코타 재생 버튼 + 중앙 60fps 음성 파형·시간 + 우측 독립 0.85x 또렷 토글.
 * - 하단 2보조 액션(마음 전하기 · 목소리 답장): 린넨 스쿼클(radius 16, 1px 림, 20pt+, 56dp+, 1.5x 2열 유지).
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
          {/* 상단 폴리오: 좌 가화만사성 · 우 스쿼클 탁상 액자 + 더보기 */}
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
                icon="moon"
                iconSize={18}
                label="탁상 액자"
                onPress={() => onOpenStandBy?.(entry, safeIndex)}
              />
              <HybridCapsule
                testID="living-frame-more-btn"
                variant="elderTopPill"
                icon="more"
                iconSize={18}
                label="더보기"
                onPress={() => setMoreOpen(true)}
              />
            </View>
          </View>

          {/* 무테 대형 가족 사진 히어로: 오버레이 화살표 0건 · 60fps 스와이프 크로스페이드 + 미세 패럴랙스 */}
          <ElderCalmArrivalFrame testID="living-frame-hanji-spread" transitionKey={safeIndex}>
            <View style={styles.photoMat}>
              <V4SwipePhotoGallery
                testID="living-frame-photo-swipe"
                photoTestID="living-frame-photo"
                source={entry.photo}
                height={heroHeight}
                radius={22}
                objectPosition="center 22%"
                accessibilityLabel={entry.photoAlt}
                transitionKey={safeIndex}
                onPrev={handlePrev}
                onNext={handleNext}
                reduceMotionOverride={resolvedReduceMotion ?? undefined}
              />
            </View>
          </ElderCalmArrivalFrame>

          {/* 북플레이트 도크 + 사진 바깥 메타 탐색 + 독립 오디오 플레이어 바 + 2보조 스쿼클 액션 */}
          <View style={styles.editorialDock}>
            <View style={styles.bookplateHead}>
              <HybridText testID="living-frame-caption" variant="b2Caption">
                {entry.caption}
              </HybridText>
              <V4PhotoMetaNavRow
                metaText={`${entry.senderRoleLabel} ${entry.senderName} · ${entry.dateLabel} · ${safeIndex + 1} / ${safeList.length}`}
                currentIndex={safeIndex}
                totalCount={safeList.length}
                onPrev={handlePrev}
                onNext={handleNext}
              />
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
                <V4AudioPlayerBar
                  testID="audio-player-bar"
                  playing={playing}
                  durationLabel={formatSec(entry.voiceDurationSec)}
                  slowClarity={slowClarity}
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

              {/* 하단 2보조 스쿼클 액션: radius 16, #EBE2D5 린넨 + 1px 림, 20pt+, 56dp+, 1.5x 2열 유지 */}
              <View
                testID="living-frame-gesture-bar"
                style={[
                  styles.gestureBar,
                  isExtraLargeFont ? styles.gestureBarExtraLarge : null,
                ]}>
                <HybridCapsule
                  testID="living-frame-heart-btn"
                  variant={heartSent ? 'elderLinenWarm' : 'elderLinen'}
                  icon="heart"
                  iconWeight={heartSent ? 'fill' : 'duotone'}
                  iconSize={22}
                  selected={heartSent}
                  label={heartSent ? '마음 전함' : '마음 전하기'}
                  onPress={handleToggleHeart}
                  style={isExtraLargeFont ? styles.gestureExtraLargeBtn : styles.gestureFlex}
                />
                <HybridCapsule
                  testID="living-frame-reply-btn"
                  variant="elderLinen"
                  icon="mic"
                  iconWeight="duotone"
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
    paddingHorizontal: GHDS_SPACING.s4,
  },
});
