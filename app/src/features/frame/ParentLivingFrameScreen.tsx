import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BackHandler,
  Image,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {STAGE_A_LIVING_FRAME_ENTRIES, type LivingFrameEntry} from '../../data/stageADemoData';
import {withSubjectParticle} from '../../lib/josa';
import {keepTail} from '../../lib/keepTail';
import {prefs} from '../../lib/prefs';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {
  createAudioClarityController,
  type AudioClarityController,
} from '../../native/audioClarityBridge';
import {syncFamilyWidgetSnapshot} from '../../native/familyWidget';
import {computeLivingFrameLayoutBudget} from '../../shared/familyTruthSelectors';
import {getRelationQuickReplies} from '../../shared/relationQuickReplies';
import {
  createSafeStageAPlayer,
  playStageAVoice,
  releaseStageAVoice,
  stopStageAVoice,
} from '../../shared/stageAMedia';
import {GHDS_COLORS, GHDS_DURATIONS, GHDS_SPACING} from '../../design-system';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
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
import {SeniorFirstVoiceGreetingBanner} from '../../v5/components/SeniorFirstVoiceGreetingBanner';
import {ParentMoreSheet} from './ParentMoreSheet';

const SCROLL_SAFE_BOTTOM_EXTRA = 28;

export interface ParentLivingFrameProps {
  readonly entries?: readonly LivingFrameEntry[];
  readonly initialIndex?: number;
  readonly isLinked?: boolean;
  readonly justConnected?: boolean;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onOpenConnect?: () => void;
  readonly onOpenStandBy?: (entry: LivingFrameEntry, index: number) => void;
  readonly onOpenVoiceReply?: (entry: LivingFrameEntry) => void;
  readonly onOpenSundayInterview?: (week?: number) => void;
  readonly onOpenDailyJoy?: () => void;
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
  justConnected = false,
  syncAdapter,
  onOpenConnect,
  onOpenStandBy,
  onOpenVoiceReply,
  onOpenSundayInterview,
  onOpenDailyJoy,
  onOpenSettings,
  onSwitchToChild,
  onResetRole,
}: ParentLivingFrameProps) {
  const {width: winW, height: winH, fontScale: rawFontScale} = useWindowDimensions();
  const fontScale = roundScale(rawFontScale);
  const insets = useSafeInsetsOptional();
  const resolvedReduceMotion = useResolvedReduceMotion();
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [sharedLetters, setSharedLetters] = useState<readonly LivingFrameEntry[]>(
    () => adapter.getSnapshot().letters,
  );
  const [familyMode, setFamilyMode] = useState(() => adapter.getSnapshot().familyMode);
  const [familyProfile, setFamilyProfile] = useState(() => adapter.getSnapshot().familyProfile);
  const [slowClarity, setSlowClarity] = useState<boolean>(
    () => adapter.getSnapshot().elderAudioClarityPref,
  );
  const prevHeadIdRef = useRef<string | undefined>(adapter.getSnapshot().letters[0]?.id);
  const heartSentIdsRef = useRef<Set<string>>(new Set());
  const playerRef = useRef<VoicePlayer | null>(null);
  const clarityRef = useRef<AudioClarityController | null>(null);

  useEffect(() => {
    const initSnap = adapter.getSnapshot();
    if (entries === undefined) {
      setSharedLetters(initSnap.letters);
      prevHeadIdRef.current = initSnap.letters[0]?.id;
    }
    setFamilyMode(initSnap.familyMode);
    setFamilyProfile(initSnap.familyProfile);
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
      setFamilyMode(snap.familyMode);
      setFamilyProfile(snap.familyProfile);
      setSlowClarity(snap.elderAudioClarityPref);
    });
  }, [adapter, entries]);

  const resolvedEntries = entries ?? sharedLetters;
  // C-2: ParentStack이 entries={[]}를 넘겨도 Day 0 빈 가족에서는 데모 폴백 0건 보장
  const isDay0Empty = resolvedEntries.length === 0 && familyMode !== 'demo_tour';
  const safeList = resolvedEntries.length > 0 ? resolvedEntries : STAGE_A_LIVING_FRAME_ENTRIES;
  const [index, setIndex] = useState(Math.max(0, Math.min(safeList.length - 1, initialIndex)));
  const [playing, setPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [heartSent, setHeartSent] = useState(false);
  const [heartSeq, setHeartSeq] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pairedLockActive, setPairedLockActive] = useState(false);

  useEffect(() => {
    let alive = true;
    prefs()
      .parentPairedFamilyId()
      .then(id => {
        if (alive) {
          setPairedLockActive(Boolean(id));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // M-1: 서버 연결(isLinked) · 로컬 페어링(pairedLockActive) · 실제 가족(family_live) 모두 2단계 길게 누르기 보호
  const requireRoleLongPressGuard =
    isLinked || pairedLockActive || familyMode === 'family_live';

  // G-E05: 연결된 어르신 거실 액자에서 실수 뒤로가기 버튼으로 액자 이탈 방지
  useEffect(() => {
    if (!isLinked) {
      return undefined;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (moreOpen) {
        setMoreOpen(false);
        return true;
      }
      return true;
    });
    return () => sub.remove();
  }, [isLinked, moreOpen]);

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
    // G-E05: 마음 전하기 연타 멱등 가드 — 이미 전송된 사진에서는 중복 presenceEvent 기록 0건
    if (heartSent || heartSentIdsRef.current.has(entry.id)) {
      setHeartSent(true);
      return;
    }
    heartSentIdsRef.current.add(entry.id);
    setHeartSent(true);
    triggerTactileHaptic('heart', {reduceMotion: Boolean(resolvedReduceMotion)});
    setHeartSeq(seq => seq + 1);
    adapter
      .recordPresenceEvent({
        familyId: familyProfile?.familyId ?? 'family-gahwa-1',
        actorRole: 'parent',
        eventType: 'sent_heart',
        targetId: entry.id,
      })
      .catch(() => {});
  };

  const budget = useMemo(
    () =>
      computeLivingFrameLayoutBudget({
        viewportWidth: winW > 0 ? winW : 390,
        viewportHeight: winH > 0 ? winH : 844,
        fontScale,
        insetTop: insets.top,
        insetBottom: insets.bottom,
        heartSent,
        playing,
      }),
    [winW, winH, fontScale, insets.top, insets.bottom, heartSent, playing],
  );
  const {
    isLargeFont,
    isStackedActions,
    isExtraLargeFont,
    safeTopPad,
    bottomSafeGuardH,
    usableViewportHeight: scrollViewportH,
    firstFoldBottomPad,
  } = budget;
  const heroHeight =
    !isLargeFont && heartSent ? Math.max(360, budget.heroHeight) : budget.heroHeight;

  // G-E01: 대형 폰트(1.5x/2.0x)에서 줄별 끝 두 어절 비분리 공백(\u00A0) 적용으로 "오후" 외톨이 줄바꿈 0건 보장
  const formattedCaption = useMemo(
    () =>
      isLargeFont
        ? entry.caption
            .split('\n')
            .map(line => keepTail(line))
            .join('\n')
        : entry.caption,
    [entry.caption, isLargeFont],
  );

  if (isDay0Empty) {
    const emptyHeaderTitle = familyProfile ? `${familyProfile.elderTitle} 액자` : '가화만사성';
    return (
      <View style={styles.root}>
        <ScrollView
          testID="parent-living-frame"
          style={styles.root}
          contentContainerStyle={[
            styles.scrollContent,
            {paddingTop: safeTopPad, paddingBottom: SCROLL_SAFE_BOTTOM_EXTRA},
          ]}
          showsVerticalScrollIndicator={false}>
          <View
            testID="living-frame-folio-bar"
            style={[styles.folioBar, isExtraLargeFont ? styles.folioBarCompact : null]}>
            <View style={styles.folioBrandRow}>
              <BrandSymbol size={isExtraLargeFont ? 28 : 32} />
              <HybridText variant="b2Folio" accessibilityRole="header">
                {emptyHeaderTitle}
              </HybridText>
            </View>
            <View style={styles.folioRight}>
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

          <View testID="living-frame-day0-empty" style={styles.emptyCardWrap}>
            <HybridToneSurface tone="pressed" padding={GHDS_SPACING.s5} gap={GHDS_SPACING.s35}>
              <HybridText variant="b2Caption" accessibilityRole="header">
                {'가족의 첫 사진과 목소리를\n기다리고 있어요'}
              </HybridText>
              <HybridText variant="b2Body" align="center">
                회원가입이나 비밀번호 없이 자녀가 보낸 6자리 번호나 초대 링크 한 번으로 우리 집 사진이 바로 열려요
              </HybridText>
              <SeniorFirstVoiceGreetingBanner
                testID="living-frame-empty-first-greeting"
                familySpeakerName={familyProfile?.elderTitle}
                autoPlayOnMount={justConnected}
              />
              <View style={styles.emptyActions}>
                {onOpenConnect ? (
                  <HybridCapsule
                    testID="living-frame-empty-connect-btn"
                    variant="espresso"
                    icon="family"
                    label="6자리 번호로 연결하기"
                    onPress={onOpenConnect}
                  />
                ) : null}
                <HybridCapsule
                  testID="living-frame-enter-demo-tour"
                  variant="elderLinen"
                  icon="book"
                  label="둘러보기 체험 열기"
                  onPress={() => adapter.enterDemoTourMode?.()}
                />
              </View>
            </HybridToneSurface>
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
          requireLongPressGuard={requireRoleLongPressGuard}
          onClose={() => setMoreOpen(false)}
          onOpenSundayInterview={onOpenSundayInterview}
          onOpenDailyJoy={onOpenDailyJoy}
          onOpenConnect={onOpenConnect}
          onSwitchToChild={onSwitchToChild}
          onOpenSettings={onOpenSettings}
          onResetRole={onResetRole}
        />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView
        testID="parent-living-frame"
        style={styles.root}
        contentContainerStyle={[
          styles.scrollContent,
          isLargeFont ? {paddingBottom: isExtraLargeFont ? GHDS_SPACING.s3 : SCROLL_SAFE_BOTTOM_EXTRA} : null,
        ]}
        showsVerticalScrollIndicator={false}>
        <View
          testID="living-frame-first-fold"
          style={[
            styles.firstFold,
            isExtraLargeFont
              ? styles.firstFoldExtraLarge
              : isLargeFont
                ? styles.firstFoldScrollMode
                : {minHeight: scrollViewportH},
            {paddingTop: safeTopPad, paddingBottom: firstFoldBottomPad},
          ]}>
          {/* 상단 폴리오: 좌상단 동백 브랜드 통일 + 2.0x 컴팩트 1줄 정리(flexWrap: nowrap) */}
          <View
            testID="living-frame-folio-bar"
            style={[
              styles.folioBar,
              isExtraLargeFont
                ? styles.folioBarCompact
                : isLargeFont
                  ? styles.folioBarLargeFont
                  : null,
            ]}>
            <View style={styles.folioBrandRow}>
              <BrandSymbol size={isExtraLargeFont ? 26 : 32} />
              <HybridText
                variant={isExtraLargeFont ? 'b2FolioCompact' : 'b2Folio'}
                accessibilityRole="header">
                가화만사성
              </HybridText>
            </View>
            <View
              style={[
                styles.folioRight,
                isExtraLargeFont ? styles.folioRightCompact : null,
              ]}>
              <HybridCapsule
                testID="living-frame-standby-btn"
                variant={isExtraLargeFont ? 'elderTopPillCompact' : 'elderTopPill'}
                icon="frame"
                iconWeight="regular"
                iconSize={isExtraLargeFont ? 16 : 18}
                label={isExtraLargeFont ? '탁상' : '탁상 액자'}
                accessibilityLabel="탁상 액자"
                onPress={() => onOpenStandBy?.(entry, safeIndex)}
              />
              <HybridCapsule
                testID="living-frame-more-btn"
                variant={isExtraLargeFont ? 'elderTopPillCompact' : 'elderTopPill'}
                icon="more"
                iconWeight="bold"
                iconSize={isExtraLargeFont ? 16 : 18}
                label="더보기"
                onPress={() => setMoreOpen(true)}
              />
            </View>
          </View>

          {justConnected ? (
            <View style={styles.photoMat}>
              <SeniorFirstVoiceGreetingBanner
                testID="living-frame-first-voice-greeting"
                familySpeakerName={entry.senderName}
                realVoiceUri={entry.voiceUri}
                autoPlayOnMount
              />
            </View>
          ) : null}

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
          <View
            style={[
              styles.editorialDock,
              isExtraLargeFont ? styles.editorialDockCompact : null,
            ]}>
            <View style={styles.bookplateHead}>
              <HybridText
                testID="living-frame-caption"
                variant={isExtraLargeFont ? 'b2CaptionCompact' : 'b2Caption'}>
                {formattedCaption}
              </HybridText>
              <V4PhotoMetaNavRow
                senderDateText={`${entry.senderRoleLabel} ${entry.senderName} · ${entry.dateLabel}`}
                currentIndex={safeIndex}
                totalCount={safeList.length}
                stacked={isLargeFont}
                extraLargeFont={isExtraLargeFont}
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

            <View
              style={[
                styles.actionsBlock,
                isExtraLargeFont ? styles.actionsBlockCompact : null,
              ]}>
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
                  isExtraLargeFont ? styles.gestureBarExtraLarge : null,
                ]}>
                <HybridCapsule
                  testID="living-frame-heart-btn"
                  variant={
                    isExtraLargeFont
                      ? heartSent
                        ? 'elderLinenWarmCompact'
                        : 'elderLinenCompact'
                      : heartSent
                        ? 'elderLinenWarm'
                        : 'elderLinen'
                  }
                  icon="heart"
                  iconWeight={heartSent ? 'fill' : 'duotone'}
                  iconSize={22}
                  selected={heartSent}
                  hapticKind="none"
                  label={heartSent ? '마음 전함' : '마음 전하기'}
                  onPress={handleToggleHeart}
                  style={
                    isExtraLargeFont
                      ? styles.gestureStackedBtnCompact
                      : isStackedActions
                        ? styles.gestureStackedBtn
                        : styles.gestureFlex
                  }
                />
                <HybridCapsule
                  testID="living-frame-reply-btn"
                  variant={isExtraLargeFont ? 'elderLinenCompact' : 'elderLinen'}
                  icon="mic"
                  iconWeight="duotone"
                  iconSize={22}
                  label="목소리 답장"
                  onPress={() => onOpenVoiceReply?.(entry)}
                  style={
                    isExtraLargeFont
                      ? styles.gestureStackedBtnCompact
                      : isStackedActions
                        ? styles.gestureStackedBtn
                        : styles.gestureFlex
                  }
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
        requireLongPressGuard={requireRoleLongPressGuard}
        onClose={() => setMoreOpen(false)}
        onOpenSundayInterview={onOpenSundayInterview}
        onOpenDailyJoy={onOpenDailyJoy}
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
  firstFoldExtraLarge: {
    justifyContent: 'flex-start',
    gap: GHDS_SPACING.s2,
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
  folioBarCompact: {
    flexWrap: 'nowrap',
    minHeight: 46,
    paddingHorizontal: GHDS_SPACING.s4,
    gap: 8,
  },
  folioBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
    flexShrink: 1,
  },
  folioRight: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    flexShrink: 1,
  },
  folioRightCompact: {
    flexWrap: 'nowrap',
    gap: 8,
    flexShrink: 0,
  },
  photoMat: {
    paddingHorizontal: GHDS_SPACING.s4,
  },
  editorialDock: {
    paddingHorizontal: GHDS_SPACING.screenPadX,
    gap: GHDS_SPACING.s3,
  },
  editorialDockCompact: {
    paddingHorizontal: GHDS_SPACING.s4,
    gap: 6,
  },
  bookplateHead: {alignItems: 'center'},
  actionsBlock: {gap: 12},
  actionsBlockCompact: {gap: 8},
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
  gestureBarExtraLarge: {
    gap: 8,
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
  gestureStackedBtnCompact: {
    width: '100%',
    minHeight: 56,
    paddingHorizontal: GHDS_SPACING.s35,
  },
  emptyCardWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: GHDS_SPACING.screenPadX,
    paddingVertical: GHDS_SPACING.s6,
  },
  emptyActions: {
    gap: GHDS_SPACING.s3,
  },
  bottomSafeGuard: {
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
});
