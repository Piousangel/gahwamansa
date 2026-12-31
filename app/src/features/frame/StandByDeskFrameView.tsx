import React, {useEffect, useRef, useState} from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {NightMoon} from '../../components/icons/HybridEditorialIcons';
import {STAGE_A_LIVING_FRAME_ENTRIES, type LivingFrameEntry} from '../../data/stageADemoData';
import {kstClockLabel} from '../../lib/kstDate';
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
import {GHDS_COLORS, GHDS_DURATIONS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {roundScale} from '../../ui/bigText';
import {
  HybridCapsule,
  HybridPhotoMat,
  HybridText,
} from '../../ui/hybrid/HybridPrimitives';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {ElderCalmArrivalFrame} from '../../ui/tactile/ElderCalmArrivalCue';

const STANDBY_PHOTO_DEFAULT_H = 318;
const STANDBY_PHOTO_LARGE_FONT_H = 256;
const STANDBY_PHOTO_XL_FONT_H = 220;
const STANDBY_COMPACT_MAX_W = 520;

export interface StandByDeskFrameProps {
  readonly entries?: readonly LivingFrameEntry[];
  readonly initialIndex?: number;
  readonly initialControlsOpen?: boolean;
  readonly initialSlowClear?: boolean;
  readonly clockLabel?: string;
  readonly onExitStandBy?: () => void;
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
 * 야간 탁상 액자 — Gate 0 Option A3 True Black OLED 1:1 실코드 이식.
 */
export function StandByDeskFrameView({
  entries = STAGE_A_LIVING_FRAME_ENTRIES,
  initialIndex = 1,
  initialControlsOpen = true,
  initialSlowClear = true,
  clockLabel,
  onExitStandBy,
}: StandByDeskFrameProps) {
  const {width: winW, height: winH, fontScale: rawFontScale} = useWindowDimensions();
  const fontScale = roundScale(rawFontScale);
  const isCompactPhone = winW > 0 && winW < STANDBY_COMPACT_MAX_W;
  const isLargeFont = fontScale >= 1.5 && isCompactPhone;
  const isExtraLargeFont = fontScale >= 1.8 && isCompactPhone;
  const insets = useSafeInsetsOptional();
  const safeList = entries.length > 0 ? entries : STAGE_A_LIVING_FRAME_ENTRIES;
  const clampedInit = Math.max(0, Math.min(safeList.length - 1, initialIndex));
  const [index, setIndex] = useState(clampedInit);
  const [controlsOpen, setControlsOpen] = useState(initialControlsOpen);
  const [slowClear, setSlowClear] = useState(initialSlowClear);
  const [playing, setPlaying] = useState(false);
  const [liveClock, setLiveClock] = useState(() => clockLabel ?? kstClockLabel());
  const playerRef = useRef<VoicePlayer | null>(null);
  const clarityRef = useRef<AudioClarityController | null>(null);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    clarityRef.current = createAudioClarityController({
      playbackRate: initialSlowClear ? 0.85 : 1.0,
      consonantBoostDb: initialSlowClear ? 4 : 0,
      speakerphone: true,
    });
    return () => {
      releaseStageAVoice(playerRef.current).catch(() => {});
      clarityRef.current?.release().catch(() => {});
      playerRef.current = null;
      clarityRef.current = null;
    };
  }, [initialSlowClear]);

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
    setSlowClear(prev => {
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

  return (
    <ScrollView
      testID="parent-standby-frame"
      style={styles.root}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" />
      <View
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
            <View style={styles.modeTag} accessible={false}>
              <NightMoon
                size={16}
                color={GHDS_COLORS.nightOled.textSecondary}
                accentColor={GHDS_COLORS.nightOled.accentPrimary}
              />
              <HybridText variant="a3ModeTag">야간 액자</HybridText>
            </View>
          </View>

          <View style={styles.clockWrap}>
            <View style={styles.clockLine} accessible accessibilityLabel={liveClock}>
              {meridiem ? <HybridText variant="a3Meridiem">{meridiem}</HybridText> : null}
              <HybridText testID="standby-clock" variant="a3Clock">
                {meridiem ? digits : liveClock}
              </HybridText>
            </View>
            <HybridText variant="a3Date" style={styles.dateGap}>
              {`${entry.dateLabel} · ${entry.senderRoleLabel} ${entry.senderName} · ${safeIndex + 1} / ${safeList.length}`}
            </HybridText>
          </View>

          <ElderCalmArrivalFrame testID="standby-photo-arrival" transitionKey={safeIndex}>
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
          </ElderCalmArrivalFrame>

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
              />
            </View>
          )}
        </View>

        <View style={styles.bottomSection}>
          {controlsOpen ? (
            <HybridCapsule
              testID="standby-slow-toggle"
              variant={slowClear ? 'oled' : 'oledMuted'}
              icon="ear"
              selected={slowClear}
              label={slowClear ? '0.85x 또렷 듣기 · 켜짐' : '1.0x 보통 속도 · 꺼짐'}
              onPress={handleToggleSlow}
            />
          ) : null}
          <HybridText testID="standby-thermal-status" variant="a3Bedside">
            밤 11시부터 아침 6시 반까지 눈부심을 부드럽게 낮춥니다
          </HybridText>
        </View>
      </View>

      <View style={[styles.belowFold, {paddingBottom: safeBottomPad}]}>
        <HybridCapsule
          testID="standby-play-btn"
          variant="oled"
          icon={playing ? 'pause' : 'wave'}
          label={playing ? '목소리 잠시 멈추기' : '목소리 다시 듣기'}
          onPress={() => {
            handleTogglePlay().catch(() => {});
          }}
        />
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
          <HybridCapsule
            testID="standby-next"
            variant={isLargeFont ? 'oledMuted' : 'oledGhost'}
            label="다음 사진"
            trailingIcon="next"
            onPress={handleNext}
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
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  modeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s1,
    paddingHorizontal: GHDS_SPACING.s2,
    paddingVertical: GHDS_SPACING.s1,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.nightOled.bgSecondary,
    flexShrink: 1,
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
    borderColor: GHDS_COLORS.nightOled.inkTrack,
    paddingHorizontal: GHDS_SPACING.s4,
  },
});
