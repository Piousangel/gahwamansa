import React, {useEffect, useRef, useState} from 'react';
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
import {selectSundayStoryWeek} from '../../shared/sundayStoryEngine';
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
import {GhdsText} from '../../ui/ghds/GhdsText';
import {
  HybridCapsule,
  HybridHairline,
  HybridPhotoMat,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {useResolvedReduceMotion} from '../../ui/motion';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {StageAWaveform} from '../../ui/stageA/Primitives';
import {AmberBreathRing} from '../../ui/tactile/AmberBreathRing';
import {ElderCalmArrivalCue, ElderCalmArrivalFrame} from '../../ui/tactile/ElderCalmArrivalCue';
import {WarmHeartEchoBanner} from '../../ui/tactile/WarmHeartEchoBanner';

const HERO_RESERVED_VERTICAL_DP_BASE = 410;
const HERO_RESERVED_VERTICAL_DP_HEART = 482;
const COMPACT_LARGE_FONT_MAX_W = 520;
const HERO_LARGE_FONT_BASE = 280;
const HERO_LARGE_FONT_HEART = 248;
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
 * 부모님 통합 가족 액자 — Gate 0 Option B2 킨포크 모노그래프 1:1 실코드 이식.
 */
export function ParentLivingFrameScreen({
  entries = STAGE_A_LIVING_FRAME_ENTRIES,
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
  const safeList = entries.length > 0 ? entries : STAGE_A_LIVING_FRAME_ENTRIES;
  const [index, setIndex] = useState(Math.max(0, Math.min(safeList.length - 1, initialIndex)));
  const [arrivalDismissed, setArrivalDismissed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [slowClarity, setSlowClarity] = useState(false);
  const [heartSent, setHeartSent] = useState(false);
  const [heartSeq, setHeartSeq] = useState(0);
  const playerRef = useRef<VoicePlayer | null>(null);
  const clarityRef = useRef<AudioClarityController | null>(null);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    clarityRef.current = createAudioClarityController({playbackRate: 1.0, consonantBoostDb: 4, speakerphone: true});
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
  const thisWeekSelection = selectSundayStoryWeek();
  const thisWeekQuestion = thisWeekSelection.story;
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

  const handlePrev = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setPlaying(false);
    setHeartSent(false);
    setIndex(i => {
      const cur = Math.max(0, Math.min(safeList.length - 1, i));
      return cur <= 0 ? safeList.length - 1 : cur - 1;
    });
  };

  const handleNext = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setPlaying(false);
    setHeartSent(false);
    setIndex(i => {
      const cur = Math.max(0, Math.min(safeList.length - 1, i));
      return cur >= safeList.length - 1 ? 0 : cur + 1;
    });
  };

  const handleToggleClarity = () => {
    setSlowClarity(prev => {
      const next = !prev;
      playerRef.current?.setRate?.(next ? 0.85 : 1.0);
      clarityRef.current?.setSlowClearMode(next).catch(() => {});
      return next;
    });
  };

  const handleTogglePlay = async () => {
    if (playing) {
      await stopStageAVoice(playerRef.current);
      await clarityRef.current?.stop();
      setPlaying(false);
      return;
    }
    const rate: 0.85 | 1.0 = slowClarity ? 0.85 : 1.0;
    setArrivalDismissed(true);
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
  const firstFoldBottomPad = Math.max(GHDS_SPACING.s6, insets.bottom + GHDS_SPACING.s45);
  const safeBottomPad = Math.max(GHDS_SPACING.s8, insets.bottom + GHDS_SPACING.s6);
  // 1080x2400(420dpi, ~411x914dp) 첫 폴드 수직 예산:
  // 상단 폴리오(~60dp) + 캡션·메타(~103dp) + 액션 2단·스택 3버튼(~206dp) + 여유(~41dp) + 마음 배너(heartSent 시 ~72dp)
  const reservedVerticalDp = heartSent
    ? HERO_RESERVED_VERTICAL_DP_HEART
    : HERO_RESERVED_VERTICAL_DP_BASE;
  const availableHeroH = viewportH - safeTopPad - firstFoldBottomPad - reservedVerticalDp;
  const largeFontHeroHeight = isExtraLargeFont
    ? heartSent
      ? HERO_XL_FONT_HEART
      : HERO_XL_FONT_BASE
    : heartSent
      ? HERO_LARGE_FONT_HEART
      : HERO_LARGE_FONT_BASE;
  const heroHeight = isLargeFont
    ? largeFontHeroHeight
    : heartSent
      ? Math.max(300, Math.min(344, Math.round(availableHeroH)))
      : Math.max(360, Math.min(404, Math.round(availableHeroH)));

  const connectBridgeCard =
    !isLinked && onOpenConnect ? (
      <HybridToneSurface
        testID="living-frame-connect-bridge"
        tone="pressed"
        padding={GHDS_SPACING.s4}
        gap={GHDS_SPACING.touchGapMin}>
        <HybridText testID="living-frame-connect-guide" variant="b2Body">
          가족에게 받은 6자리 번호로 바로 연결해 우리 집 사진을 받아 보세요
        </HybridText>
        <HybridCapsule
          testID="living-frame-connect-btn"
          variant="espresso"
          icon="family"
          label="가족 번호로 연결하기"
          onPress={onOpenConnect}
        />
      </HybridToneSurface>
    ) : null;

  return (
    <ScrollView
      testID="parent-living-frame"
      style={styles.root}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      <View
        testID="living-frame-first-fold"
        style={[
          styles.firstFold,
          isLargeFont ? styles.firstFoldLargeFont : null,
          {minHeight: viewportH, paddingTop: safeTopPad, paddingBottom: firstFoldBottomPad},
        ]}>
        {/* 상단 무테두리 폴리오 */}
        <View style={[styles.folioBar, isLargeFont ? styles.folioBarLargeFont : null]}>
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
            {onOpenSettings ? (
              <HybridCapsule
                testID="living-frame-settings-btn"
                variant="elderTopPill"
                label="설정"
                onPress={onOpenSettings}
              />
            ) : null}
          </View>
        </View>

        {/* 35mm 필름 다큐 히어로 (>=60% · 0px 오버레이 · 0px 보더) */}
        <ElderCalmArrivalFrame testID="living-frame-hanji-spread" transitionKey={safeIndex}>
          <View style={styles.photoMat}>
            <HybridPhotoMat
              testID="living-frame-photo"
              source={entry.photo}
              height={heroHeight}
              radius={GHDS_RADIUS.photo}
              objectPosition="center 22%"
              accessibilityLabel={entry.photoAlt}
            />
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
              <>
                <HybridCapsule
                  testID="living-frame-listen-btn"
                  variant="wax"
                  icon={playing ? 'pause' : 'wave'}
                  label={
                    playing
                      ? `잠시 멈추기 · ${formatSec(entry.voiceDurationSec)}`
                      : `목소리 듣기 · ${formatSec(entry.voiceDurationSec)}`
                  }
                  onPress={() => {
                    handleTogglePlay().catch(() => {});
                  }}
                />

                <HybridCapsule
                  testID="living-frame-clarity-toggle"
                  variant={slowClarity ? 'espresso' : 'pressed'}
                  icon="ear"
                  selected={slowClarity}
                  label={slowClarity ? '0.85x 또렷 듣기 · 켜짐' : '0.85x 또렷 듣기'}
                  onPress={handleToggleClarity}
                />
              </>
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

            <View
              testID="living-frame-gesture-bar"
              style={[styles.gestureBar, isLargeFont ? styles.gestureBarLargeFont : null]}>
              <HybridCapsule
                testID="living-frame-heart-btn"
                variant={heartSent ? 'elderGhostWax' : 'elderGhost'}
                icon="heart"
                iconSize={22}
                stacked={!isLargeFont}
                selected={heartSent}
                label={heartSent ? '마음 전함' : '마음 전하기'}
                onPress={handleToggleHeart}
                style={isLargeFont ? styles.gestureLargeFontBtn : styles.gestureFlex}
              />
              <HybridCapsule
                testID="living-frame-reply-btn"
                variant="elderGhost"
                icon="mic"
                iconSize={22}
                stacked={!isLargeFont}
                label="목소리 답장"
                onPress={() => onOpenVoiceReply?.(entry)}
                style={isLargeFont ? styles.gestureLargeFontBtn : styles.gestureFlex}
              />
              <HybridCapsule
                testID="living-frame-next"
                variant="elderGhost"
                icon="next"
                iconSize={22}
                stacked={!isLargeFont}
                label="다음 장"
                onPress={handleNext}
                style={isLargeFont ? styles.gestureLargeFontBtn : styles.gestureFlex}
              />
            </View>
          </View>

          {!isLargeFont ? connectBridgeCard : null}
        </View>
      </View>

      {/* 첫 화면 아래 무테두리 톤 리프트 확장 영역 */}
      <View
        testID="living-frame-below-fold"
        style={[styles.belowFold, {paddingBottom: safeBottomPad}]}>
        {isLargeFont ? connectBridgeCard : null}
        {!playing && !arrivalDismissed ? (
          <ElderCalmArrivalCue
            testID="living-frame-calm-arrival"
            stage="arrived"
            compact
            onAcknowledge={() => setArrivalDismissed(true)}
          />
        ) : null}

        <HybridCapsule
          testID="living-frame-prev"
          variant="pressed"
          icon="back"
          label="이전 장 다시 보기"
          onPress={handlePrev}
        />

        <HybridToneSurface testID="living-frame-sunday-card" padding={GHDS_SPACING.s5} gap={10}>
          <HybridText
            testID="living-frame-sunday-badge"
            variant="b2Body"
            colorOverride={GHDS_COLORS.hanji.textAccent}>
            {`이번 주 일요일 이야기 · ${thisWeekSelection.seasonLabel} · ${thisWeekSelection.holidayTag}`}
          </HybridText>
          <HybridText variant="sectionHeading">{thisWeekQuestion.parentQuestion}</HybridText>
          <HybridText variant="b2Body">편하게 3분까지 들려주세요. 가족 모두가 오래 간직해요</HybridText>
          <HybridCapsule
            testID="living-frame-sunday-btn"
            variant="espresso"
            icon="book"
            label="일요일 이야기 남기기"
            onPress={() => onOpenSundayInterview?.(thisWeekSelection.week)}
            style={styles.sundayBtnGap}
          />
        </HybridToneSurface>

        {onSwitchToChild || onResetRole ? (
          <View style={styles.roleSwitchSection}>
            <HybridHairline />
            <HybridToneSurface
              testID="living-frame-role-switch-card"
              tone="pressed"
              padding={GHDS_SPACING.s45}
              gap={GHDS_SPACING.touchGapMin}>
              <GhdsText role="elderMeta" tone="accent">
                다른 가족 화면으로 이동
              </GhdsText>
              <HybridText variant="sectionHeading">가족 역할 바꾸기</HybridText>
              <HybridText variant="b2Body">
                자녀 화면이나 처음 화면으로 편하게 이동할 수 있어요
              </HybridText>
              <View style={[styles.roleSwitchRow, isLargeFont ? styles.roleSwitchRowLargeFont : null]}>
                {onSwitchToChild ? (
                  <HybridCapsule
                    testID="living-frame-switch-child-btn"
                    variant="espresso"
                    icon="family"
                    label="자녀 화면으로 바꾸기"
                    onPress={onSwitchToChild}
                    style={isLargeFont ? styles.roleSwitchBtnLargeFont : styles.roleSwitchBtn}
                  />
                ) : null}
                {onResetRole ? (
                  <HybridCapsule
                    testID="living-frame-reset-role-btn"
                    variant="elderHanji"
                    icon="back"
                    label="처음 화면으로"
                    onPress={onResetRole}
                    style={isLargeFont ? styles.roleSwitchBtnLargeFont : styles.roleSwitchBtn}
                  />
                ) : null}
              </View>
            </HybridToneSurface>
          </View>
        ) : null}
      </View>
    </ScrollView>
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
    paddingBottom: GHDS_SPACING.s45,
    justifyContent: 'space-between',
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
  firstFoldLargeFont: {
    justifyContent: 'flex-start',
    gap: GHDS_SPACING.s3,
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
    paddingHorizontal: GHDS_SPACING.s35,
    paddingTop: 2,
  },
  editorialDock: {
    flex: 1,
    paddingHorizontal: GHDS_SPACING.screenPadX,
    paddingTop: GHDS_SPACING.s2,
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  bookplateHead: {alignItems: 'center'},
  metaGap: {marginTop: GHDS_SPACING.s1},
  actionsBlock: {gap: 12},
  gestureBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
  },
  gestureBarLargeFont: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: GHDS_SPACING.touchGapMin,
  },
  gestureFlex: {flex: 1, minWidth: 100},
  gestureLargeFontBtn: {
    width: '100%',
    minHeight: GHDS_SPACING.touchElderPrimary,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    paddingHorizontal: GHDS_SPACING.s4,
  },
  belowFold: {
    paddingHorizontal: GHDS_SPACING.screenPadX,
    paddingTop: GHDS_SPACING.s3,
    paddingBottom: GHDS_SPACING.s8,
    gap: GHDS_SPACING.s35,
  },
  sundayBtnGap: {marginTop: GHDS_SPACING.s1},
  roleSwitchSection: {
    gap: GHDS_SPACING.s35,
    marginTop: GHDS_SPACING.s2,
  },
  roleSwitchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.touchGapMin,
  },
  roleSwitchRowLargeFont: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  roleSwitchBtn: {
    flexGrow: 1,
    minWidth: 140,
  },
  roleSwitchBtnLargeFont: {
    width: '100%',
    minHeight: GHDS_SPACING.touchElderPrimary,
  },
});
