import React, {useEffect, useRef, useState} from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {STAGE_A_LIVING_FRAME_ENTRIES, type LivingFrameEntry} from '../../data/stageADemoData';
import {kstClockLabel} from '../../lib/kstDate';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {
  createAudioClarityController,
  type AudioClarityController,
} from '../../native/audioClarityBridge';
import {
  createSafeStageAPlayer,
  playStageAVoice,
  releaseStageAVoice,
  stopStageAVoice,
} from '../../shared/stageAMedia';
import {
  isStandByNightDimHour,
  STANDBY_SLIDE_INTERVALS_SEC,
  type StandBySlideIntervalSec,
} from '../../shared/v43EdgeCaseGuards';
import {GHDS_COLORS, GHDS_DURATIONS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {roundScale} from '../../ui/bigText';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {
  HybridCapsule,
  HybridPhotoMat,
  HybridText,
} from '../../ui/hybrid/HybridPrimitives';
import {useResolvedReduceMotion} from '../../ui/motion';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {PhotoCrossfadeView} from '../../ui/tactile/PhotoCrossfadeView';

const STANDBY_PHOTO_DEFAULT_H = 328;
const STANDBY_PHOTO_LARGE_FONT_H = 256;
const STANDBY_PHOTO_XL_FONT_H = 220;
const STANDBY_COMPACT_MAX_W = 520;
const OLED_BURN_IN_DRIFT_MS = 900_000;
const OLED_DRIFT_OFFSETS: readonly {readonly x: number; readonly y: number}[] = [
  {x: 0, y: 0},
  {x: 2, y: 0},
  {x: 2, y: 2},
  {x: -2, y: 2},
  {x: -2, y: -2},
  {x: 0, y: -2},
];

export interface StandByDeskFrameProps {
  readonly entries?: readonly LivingFrameEntry[];
  readonly initialIndex?: number;
  readonly initialControlsOpen?: boolean;
  readonly initialSlowClear?: boolean;
  readonly initialSlideIntervalSec?: StandBySlideIntervalSec;
  readonly autoSlideEnabled?: boolean;
  readonly currentHour24?: number;
  readonly clockLabel?: string;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onExitStandBy?: () => void;
}

function formatSlideIntervalLabel(sec: StandBySlideIntervalSec): string {
  if (sec < 60) {
    return `${sec}초`;
  }
  return `${Math.round(sec / 60)}분`;
}

function resolveCurrentKstHour24(): number {
  const kstMs = Date.now() + 9 * 60 * 60 * 1000;
  return new Date(kstMs).getUTCHours();
}

function splitMeridiem(clockText: string): {meridiem: string; digits: string} {
  const trimmed = clockText.trim();
  const match = trimmed.match(/^(오전|오후)\s+(.+)$/);
  if (match) {
    return {meridiem: match[1], digits: match[2]};
  }
  return {meridiem: '', digits: trimmed};
}

/**
 * 야간 탁상 액자 — GHDS v2.0 True Black OLED (G3-03).
 * - 거실 액자와 동일한 단일 진실 소스(getSharedFamilySyncAdapter 11장)를 연동해 매수 불일치 0건.
 * - 장식용 야간 액자 칩 제거, 무테 0.85x 또렷 듣기 캡슐로 정제.
 */
export function StandByDeskFrameView({
  entries,
  initialIndex = 0,
  initialControlsOpen = true,
  initialSlowClear,
  initialSlideIntervalSec = 60,
  autoSlideEnabled = true,
  currentHour24,
  clockLabel,
  syncAdapter,
  onExitStandBy,
}: StandByDeskFrameProps) {
  const {width: winW, height: winH, fontScale: rawFontScale} = useWindowDimensions();
  const fontScale = roundScale(rawFontScale);
  const isCompactPhone = winW > 0 && winW < STANDBY_COMPACT_MAX_W;
  const isLargeFont = fontScale >= 1.5 && isCompactPhone;
  const isExtraLargeFont = fontScale >= 1.8 && isCompactPhone;
  const insets = useSafeInsetsOptional();
  const resolvedReduceMotion = useResolvedReduceMotion();
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [sharedLetters, setSharedLetters] = useState<readonly LivingFrameEntry[]>(
    () => adapter.getSnapshot().letters,
  );
  const [familyMode, setFamilyMode] = useState(() => adapter.getSnapshot().familyMode);
  const [slowClear, setSlowClear] = useState<boolean>(
    () => initialSlowClear ?? adapter.getSnapshot().elderAudioClarityPref,
  );
  const [driftStep, setDriftStep] = useState(0);
  const prevHeadIdRef = useRef<string | undefined>(adapter.getSnapshot().letters[0]?.id);
  const playerRef = useRef<VoicePlayer | null>(null);
  const clarityRef = useRef<AudioClarityController | null>(null);

  useEffect(() => {
    const initSnap = adapter.getSnapshot();
    if (entries === undefined) {
      setSharedLetters(initSnap.letters);
      prevHeadIdRef.current = initSnap.letters[0]?.id;
    }
    setFamilyMode(initSnap.familyMode);
    if (initialSlowClear === undefined) {
      setSlowClear(initSnap.elderAudioClarityPref);
    }
    return adapter.subscribe(snap => {
      if (entries === undefined) {
        setSharedLetters(snap.letters);
        const nextHeadId = snap.letters[0]?.id;
        if (nextHeadId && nextHeadId !== prevHeadIdRef.current) {
          prevHeadIdRef.current = nextHeadId;
          stopStageAVoice(playerRef.current).catch(() => {});
          clarityRef.current?.stop().catch(() => {});
          setPlaying(false);
          setIndex(0);
        }
      }
      setFamilyMode(snap.familyMode);
      setSlowClear(snap.elderAudioClarityPref);
    });
  }, [adapter, entries, initialSlowClear]);

  useEffect(() => {
    const driftTimer = setInterval(() => {
      setDriftStep(step => (step + 1) % OLED_DRIFT_OFFSETS.length);
    }, OLED_BURN_IN_DRIFT_MS);
    return () => clearInterval(driftTimer);
  }, []);

  const resolvedEntries = entries ?? sharedLetters;
  const isDay0Empty = resolvedEntries.length === 0 && familyMode !== 'demo_tour';
  const safeList = resolvedEntries.length > 0 ? resolvedEntries : STAGE_A_LIVING_FRAME_ENTRIES;
  const clampedInit = Math.max(0, Math.min(safeList.length - 1, initialIndex));
  const [index, setIndex] = useState(clampedInit);
  const [controlsOpen, setControlsOpen] = useState(initialControlsOpen);
  const [playing, setPlaying] = useState(false);
  const [slideIntervalSec, setSlideIntervalSec] = useState<StandBySlideIntervalSec>(
    initialSlideIntervalSec,
  );
  const [liveClock, setLiveClock] = useState(() => clockLabel ?? kstClockLabel());
  const resolvedHour24 = currentHour24 ?? resolveCurrentKstHour24();
  const isNightDimActive = isStandByNightDimHour(resolvedHour24);
  const resolvedInitClarity = initialSlowClear ?? adapter.getSnapshot().elderAudioClarityPref;

  const [autoSlideOn, setAutoSlideOn] = useState(autoSlideEnabled);
  const autoSlideLabel = autoSlideOn
    ? `자동 넘김 ${formatSlideIntervalLabel(slideIntervalSec)}`
    : '자동 넘김 꺼짐';

  useEffect(() => {
    if (!autoSlideOn || safeList.length <= 1 || playing) {
      return undefined;
    }
    const timer = setInterval(() => {
      setIndex(i => (i + 1 >= safeList.length ? 0 : i + 1));
    }, slideIntervalSec * 1000);
    return () => clearInterval(timer);
  }, [autoSlideOn, safeList.length, slideIntervalSec, playing]);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    clarityRef.current = createAudioClarityController({
      playbackRate: resolvedInitClarity ? 0.85 : 1.0,
      consonantBoostDb: resolvedInitClarity ? 4 : 0,
      speakerphone: true,
    });
    return () => {
      releaseStageAVoice(playerRef.current).catch(() => {});
      clarityRef.current?.release().catch(() => {});
      playerRef.current = null;
      clarityRef.current = null;
    };
  }, [resolvedInitClarity]);

  useEffect(() => {
    if (clockLabel) {
      setLiveClock(clockLabel);
      return undefined;
    }
    const timer = setInterval(() => {
      setLiveClock(kstClockLabel());
    }, GHDS_DURATIONS.standByClockPollMs);
    return () => clearInterval(timer);
  }, [clockLabel]);

  useEffect(() => {
    setIndex(i => Math.max(0, Math.min(safeList.length - 1, i)));
  }, [safeList.length]);

  const safeIndex = Math.max(0, Math.min(safeList.length - 1, index));
  const entry = safeList[safeIndex];
  const {meridiem, digits} = splitMeridiem(liveClock);
  const viewportH = winH > 0 ? winH : 844;
  const safeTopPad = Math.max(28, insets.top + GHDS_SPACING.s3);
  const firstFoldBottomPad = Math.max(GHDS_SPACING.s6, insets.bottom + GHDS_SPACING.s5);
  const safeBottomPad = Math.max(34, insets.bottom + GHDS_SPACING.s6);
  const photoHeight = isExtraLargeFont
    ? STANDBY_PHOTO_XL_FONT_H
    : isLargeFont
      ? STANDBY_PHOTO_LARGE_FONT_H
      : STANDBY_PHOTO_DEFAULT_H;

  const handlePrev = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setPlaying(false);
    setIndex(i => {
      const cur = Math.max(0, Math.min(safeList.length - 1, i));
      return cur <= 0 ? safeList.length - 1 : cur - 1;
    });
  };

  const handleNext = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setPlaying(false);
    setIndex(i => {
      const cur = Math.max(0, Math.min(safeList.length - 1, i));
      return cur >= safeList.length - 1 ? 0 : cur + 1;
    });
  };

  const handleToggleSlow = () => {
    const next = !slowClear;
    setSlowClear(next);
    adapter.setElderAudioClarityPref(next);
    playerRef.current?.setRate?.(next ? 0.85 : 1.0);
    clarityRef.current?.setSlowClearMode(next).catch(() => {});
  };

  const driftOffset = OLED_DRIFT_OFFSETS[driftStep] ?? OLED_DRIFT_OFFSETS[0];

  const handleTogglePlay = async () => {
    if (playing) {
      await stopStageAVoice(playerRef.current);
      await clarityRef.current?.stop();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    const clarityStatus = await clarityRef.current?.play(entry.voiceUri, {
      playbackRate: slowClear ? 0.85 : 1.0,
      consonantBoostDb: slowClear ? 4 : 0,
      speakerphone: true,
    });
    if (clarityStatus?.mode !== 'native') {
      await playStageAVoice(
        playerRef.current,
        entry.voiceUri,
        entry.voiceDurationSec,
        slowClear ? 0.85 : 1.0,
      );
    }
  };

  if (isDay0Empty) {
    return (
      <ScrollView
        testID="parent-standby-frame"
        style={styles.root}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <StatusBar barStyle="light-content" />
        <View
          testID="standby-first-fold"
          style={[
            styles.firstFold,
            {minHeight: viewportH, paddingTop: safeTopPad, paddingBottom: firstFoldBottomPad},
          ]}>
          <View style={styles.topSection}>
            <View style={styles.topBar}>
              <HybridCapsule
                testID="standby-exit-btn"
                variant="oledGhost"
                icon="back"
                iconSize={22}
                label="일반 화면"
                onPress={onExitStandBy}
              />
            </View>
            <View style={styles.clockWrap}>
              <View style={styles.clockLine} accessible accessibilityLabel={liveClock}>
                {meridiem ? <HybridText variant="a3Meridiem">{meridiem}</HybridText> : null}
                <HybridText testID="standby-clock" variant="a3Clock">
                  {meridiem ? digits : liveClock}
                </HybridText>
              </View>
            </View>
            <View testID="standby-day0-empty" style={styles.idleWrap}>
              <HybridText variant="a3Subtitle">
                가족의 첫 사진과 목소리를 기다리고 있어요
              </HybridText>
              <HybridText testID="standby-night-dim-badge" variant="a3Bedside">
                {isNightDimActive
                  ? '야간 자동 밝기 낮춤 켜짐 (22:00~07:00)'
                  : '야간(22:00~07:00) 자동 밝기 낮춤 예약됨'}
              </HybridText>
            </View>
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      testID="parent-standby-frame"
      style={styles.root}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" />
      <View
        testID="standby-first-fold"
        style={[
          styles.firstFold,
          {minHeight: viewportH, paddingTop: safeTopPad, paddingBottom: firstFoldBottomPad},
        ]}>
        <View
          testID="standby-oled-drift"
          style={[
            styles.topSection,
            {transform: [{translateX: driftOffset.x}, {translateY: driftOffset.y}]},
          ]}>
          <View style={styles.topBar}>
            <HybridCapsule
              testID="standby-exit-btn"
              variant="oledGhost"
              icon="back"
              iconSize={22}
              label="일반 화면"
              onPress={onExitStandBy}
            />
          </View>

          <View style={styles.clockWrap}>
            <View style={styles.clockLine} accessible accessibilityLabel={liveClock}>
              {meridiem ? <HybridText variant="a3Meridiem">{meridiem}</HybridText> : null}
              <HybridText testID="standby-clock" variant="a3Clock">
                {meridiem ? digits : liveClock}
              </HybridText>
            </View>
            <HybridText testID="standby-date-meta" variant="a3Date" style={styles.dateGap}>
              {`${entry.senderRoleLabel} ${entry.senderName} · ${entry.dateLabel} · ${safeIndex + 1} / ${safeList.length}`}
            </HybridText>
          </View>

          <PhotoCrossfadeView
            testID="standby-photo-arrival"
            transitionKey={entry.id}
            reduceMotionOverride={resolvedReduceMotion ?? undefined}>
            <GhdsPressable
              testID="standby-photo-tap"
              accessibilityRole="button"
              accessibilityLabel={`${entry.photoAlt} 눌러서 목소리 바로 듣기`}
              onPress={() => {
                handleTogglePlay().catch(() => {});
              }}>
              <HybridPhotoMat
                testID="standby-photo"
                source={entry.photo}
                height={photoHeight}
                radius={GHDS_RADIUS.oledPhoto}
                objectPosition="center 54%"
                nightDim
                accessibilityLabel={entry.photoAlt}
                style={styles.photoGap}
              />
            </GhdsPressable>
          </PhotoCrossfadeView>

          <View testID="standby-night-dim-wrap" style={styles.nightDimWrap}>
            <HybridText testID="standby-night-dim-badge" variant="a3Bedside">
              {isNightDimActive
                ? '야간 자동 밝기 낮춤 켜짐 (22:00~07:00)'
                : '야간(22:00~07:00) 자동 밝기 낮춤 예약됨'}
            </HybridText>
          </View>

          {controlsOpen ? (
            <View testID="standby-hearing-panel" style={styles.subtitleWrap}>
              <HybridText testID="standby-subtitle" variant="a3Subtitle">
                {entry.voiceTranscript}
              </HybridText>
            </View>
          ) : (
            <View testID="standby-idle-card" style={styles.idleWrap}>
              <HybridText variant="a3Subtitle">충전 중 탁상 액자 대기 상태예요</HybridText>
              <HybridCapsule
                testID="standby-reveal-btn"
                variant="oled"
                icon="ear"
                label="눌러서 소리·자막 열기"
                onPress={() => setControlsOpen(true)}
                style={styles.borderlessOledPill}
              />
            </View>
          )}
        </View>

        {/* M-2: 첫 화면 하단(above fold)에 큰 듣기 + 다음 사진 버튼 + 0.85x 또렷 토글 직접 배치 */}
        <View style={styles.bottomSection}>
          <View style={[styles.primaryActionRow, isLargeFont ? styles.belowRowLargeFont : null]}>
            <HybridCapsule
              testID="standby-play-btn"
              variant="oled"
              icon={playing ? 'pause' : 'wave'}
              label={playing ? '목소리 잠시 멈추기' : '목소리 다시 듣기'}
              onPress={() => {
                handleTogglePlay().catch(() => {});
              }}
              style={[isLargeFont ? styles.belowBtnLargeFont : styles.flexOne, styles.borderlessOledPill]}
            />
            <HybridCapsule
              testID="standby-next"
              variant="oledMuted"
              label="다음 사진"
              trailingIcon="next"
              onPress={handleNext}
              style={[isLargeFont ? styles.belowBtnLargeFont : styles.nextPrimaryBtn, styles.borderlessOledPill]}
            />
          </View>
          {controlsOpen ? (
            <HybridCapsule
              testID="standby-slow-toggle"
              variant={slowClear ? 'oled' : 'oledMuted'}
              icon="ear"
              selected={slowClear}
              label={slowClear ? `0.85x 또렷 · ${autoSlideLabel}` : `1.0x 보통 · ${autoSlideLabel}`}
              onPress={handleToggleSlow}
              style={styles.borderlessOledPill}
            />
          ) : null}
        </View>
      </View>

      <View style={[styles.belowFold, {paddingBottom: safeBottomPad}]}>
        <View style={styles.intervalSection} testID="standby-interval-selector">
          <HybridText variant="a3Bedside">
            {`사진 넘김 주기 · ${formatSlideIntervalLabel(slideIntervalSec)}마다`}
          </HybridText>
          <View style={styles.intervalRow}>
            {STANDBY_SLIDE_INTERVALS_SEC.map(sec => {
              const selected = slideIntervalSec === sec;
              return (
                <HybridCapsule
                  key={sec}
                  testID={`standby-interval-${sec}`}
                  variant={selected ? 'oled' : 'oledMuted'}
                  selected={selected}
                  label={formatSlideIntervalLabel(sec)}
                  onPress={() => {
                    setSlideIntervalSec(sec);
                    setAutoSlideOn(true);
                  }}
                  style={[styles.intervalBtn, styles.borderlessOledPill]}
                />
              );
            })}
          </View>
        </View>
        <View
          testID="standby-below-row"
          style={[styles.belowRow, isLargeFont ? styles.belowRowLargeFont : null]}>
          <HybridCapsule
            testID="standby-prev"
            variant={isLargeFont ? 'oledMuted' : 'oledGhost'}
            icon="back"
            label="이전 사진"
            onPress={handlePrev}
            style={isLargeFont ? styles.belowBtnLargeFont : styles.flexOne}
          />
          <HybridCapsule
            testID="standby-hide-controls"
            variant={isLargeFont ? 'oledMuted' : 'oledGhost'}
            label="대기 숨기기"
            onPress={() => setControlsOpen(false)}
            style={isLargeFont ? styles.belowBtnLargeFont : styles.flexOne}
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: GHDS_COLORS.nightOled.bgPrimary,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: GHDS_COLORS.nightOled.bgPrimary,
  },
  firstFold: {
    paddingTop: 28,
    paddingBottom: GHDS_SPACING.s6,
    paddingHorizontal: GHDS_SPACING.screenPadX,
    justifyContent: 'space-between',
    backgroundColor: GHDS_COLORS.nightOled.bgPrimary,
  },
  topSection: {gap: 0},
  topBar: {
    minHeight: GHDS_SPACING.touchMin,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: GHDS_SPACING.s2,
  },
  clockWrap: {
    alignItems: 'center',
    marginTop: GHDS_SPACING.s1,
  },
  clockLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 10,
  },
  dateGap: {marginTop: 6},
  photoGap: {marginTop: GHDS_SPACING.s35},
  nightDimWrap: {
    marginTop: GHDS_SPACING.s2,
    alignItems: 'center',
  },
  intervalSection: {
    gap: 8,
  },
  intervalRow: {
    flexDirection: 'row',
    gap: 10,
  },
  intervalBtn: {
    flex: 1,
    minHeight: 48,
  },
  subtitleWrap: {
    marginTop: GHDS_SPACING.s45,
    paddingHorizontal: 6,
  },
  idleWrap: {
    marginTop: GHDS_SPACING.s45,
    gap: GHDS_SPACING.s35,
  },
  bottomSection: {
    gap: 10,
    marginTop: GHDS_SPACING.s35,
  },
  primaryActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  nextPrimaryBtn: {
    minWidth: 128,
  },
  borderlessOledPill: {
    borderWidth: 0,
  },
  belowFold: {
    paddingHorizontal: GHDS_SPACING.screenPadX,
    paddingTop: GHDS_SPACING.s35,
    paddingBottom: 34,
    gap: GHDS_SPACING.touchGapMin,
    backgroundColor: GHDS_COLORS.nightOled.bgPrimary,
  },
  belowRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  belowRowLargeFont: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  flexOne: {flex: 1, minWidth: 100},
  belowBtnLargeFont: {
    width: '100%',
    minHeight: GHDS_SPACING.touchElderPrimary,
    backgroundColor: GHDS_COLORS.nightOled.bgSecondary,
    paddingHorizontal: GHDS_SPACING.s4,
  },
});
