import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {STAGE_A_LIVING_FRAME_ENTRIES, type LivingFrameEntry} from '../../data/stageADemoData';
import {isKstNightQuietHour, kstClockLabel} from '../../lib/kstDate';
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
  StageAButton,
  StageACard,
  StageAIcon,
  StageAPhoto,
  StageAScreen,
  StageAText,
  StageAWaveform,
} from '../../ui/stageA/Primitives';
import {stageAColors, stageARadii} from '../../ui/stageA/stageATokens';

export interface StandByDeskFrameProps {
  readonly entries?: readonly LivingFrameEntry[];
  readonly initialIndex?: number;
  readonly initialControlsOpen?: boolean;
  readonly initialSlowClear?: boolean;
  readonly clockLabel?: string;
  /** 야간 숙면 모드 강제 지정(미지정 시 KST 23:00~06:30 자동 전환) */
  readonly nightModeOverride?: boolean;
  readonly onExitStandBy?: () => void;
}

const BURN_IN_SHIFTS: readonly {dx: number; dy: number}[] = [
  {dx: 0, dy: 0},
  {dx: 3, dy: 0},
  {dx: 3, dy: 3},
  {dx: 0, dy: 3},
  {dx: -3, dy: 3},
  {dx: -3, dy: 0},
  {dx: -3, dy: -3},
  {dx: 0, dy: -3},
];

/**
 * 충전 중 탁상 액자 + 시니어 청력 모드 (Apple StandBy Night Mode HIG v2).
 * - 원거리(2~3m) 판독 초대형 tabular-nums 시계(58px) + 번인 방지 60초 미세 시프트.
 * - 주간(#12100E) vs 야간(23:00~06:30 True Black OLED #000000 + 멜라토닌 보호 웜 앰버-레드 시프트).
 * - 0.85x 또렷 듣기 ON/OFF 3중 표기(색상 + 아이콘 + 보더 + 명시 상태 문구) · 1탭 즉시 일반 화면 복귀.
 */
export function StandByDeskFrameView({
  entries = STAGE_A_LIVING_FRAME_ENTRIES,
  initialIndex = 0,
  initialControlsOpen = true,
  initialSlowClear = true,
  clockLabel,
  nightModeOverride,
  onExitStandBy,
}: StandByDeskFrameProps) {
  const safeList = entries.length > 0 ? entries : STAGE_A_LIVING_FRAME_ENTRIES;
  const [index, setIndex] = useState(Math.max(0, Math.min(safeList.length - 1, initialIndex)));
  const [controlsOpen, setControlsOpen] = useState(initialControlsOpen);
  const [slowClear, setSlowClear] = useState(initialSlowClear);
  const [playing, setPlaying] = useState(true);
  const [liveClock, setLiveClock] = useState(() => clockLabel ?? kstClockLabel());
  const [isNight, setIsNight] = useState<boolean>(() =>
    nightModeOverride !== undefined ? nightModeOverride : isKstNightQuietHour(),
  );
  const [shiftStep, setShiftStep] = useState(0);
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
      if (nightModeOverride === undefined) {
        setIsNight(isKstNightQuietHour());
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [clockLabel, nightModeOverride]);

  useEffect(() => {
    const shiftTimer = setInterval(() => {
      setShiftStep(prev => (prev + 1) % BURN_IN_SHIFTS.length);
    }, 60_000);
    return () => clearInterval(shiftTimer);
  }, []);

  const entry = safeList[index];
  const shift = BURN_IN_SHIFTS[shiftStep];
  const primaryTone = isNight ? 'nightAmber' : 'onDark';
  const mutedTone = isNight ? 'nightAmberMuted' : 'onDarkMuted';
  const outlineVariant = isNight ? 'nightOutline' : 'darkOutline';
  const primaryVariant = isNight ? 'nightSolid' : 'darkPine';
  const cardTone = isNight ? 'night' : 'dark';
  const accentColor = isNight ? stageAColors.standbyNightInk : stageAColors.onDark;

  const handlePrev = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setIndex(i => (i <= 0 ? safeList.length - 1 : i - 1));
  };

  const handleNext = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setIndex(i => (i >= safeList.length - 1 ? 0 : i + 1));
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

  const header = (
    <View style={styles.topBar}>
      <StageAButton
        testID="standby-exit-btn"
        label="일반 화면"
        icon="chevronLeft"
        variant={outlineVariant}
        minHeight={54}
        elder
        onPress={onExitStandBy}
        style={styles.exitBtn}
      />
      <StageAButton
        testID="standby-night-toggle"
        label={isNight ? '야간 숙면 모드' : '주간 액자 모드'}
        icon={isNight ? 'moon' : 'sun'}
        variant={outlineVariant}
        selected={isNight}
        minHeight={54}
        elder
        onPress={() => setIsNight(v => !v)}
        style={styles.modeBtn}
      />
    </View>
  );

  return (
    <StageAScreen
      testID="parent-standby-frame"
      dark={!isNight}
      night={isNight}
      header={header}
      contentPadding={20}
      gap={16}>
      {/* 원거리(2~3m) 판독 초대형 tabular-nums 시계 + OLED 번인 방지 미세 시프트 */}
      <View
        testID="standby-clock-hero"
        style={[
          styles.clockHero,
          {transform: [{translateX: shift.dx}, {translateY: shift.dy}]},
        ]}>
        <StageAText role="standbyClock" tone={primaryTone} align="center" testID="standby-clock">
          {liveClock}
        </StageAText>
        <StageAText role="elderBody" tone={mutedTone} align="center" testID="standby-meta-line">
          {`${entry.dateLabel} · ${entry.senderRoleLabel} ${entry.senderName}`}
        </StageAText>
      </View>

      <StageAPhoto
        testID="standby-photo"
        source={entry.photo}
        aspectRatio={4 / 3}
        dark={!isNight}
        night={isNight}
        accessibilityLabel={entry.photoAlt}
      />

      <View style={styles.navRow}>
        <StageAButton
          testID="standby-prev"
          label="이전"
          icon="chevronLeft"
          variant={outlineVariant}
          minHeight={54}
          elder
          onPress={handlePrev}
          style={styles.navBtn}
        />
        <View style={styles.counterWrap}>
          <StageAText role="elderCounter" tone={primaryTone} align="center" testID="standby-counter">
            {`${index + 1} / ${safeList.length}`}
          </StageAText>
        </View>
        <StageAButton
          testID="standby-next"
          label="다음"
          trailingIcon="chevronRight"
          variant={outlineVariant}
          minHeight={54}
          elder
          onPress={handleNext}
          style={styles.navBtn}
        />
      </View>

      {controlsOpen ? (
        <StageACard tone={cardTone} padding={18} gap={14} testID="standby-hearing-panel">
          <View style={styles.hearingMetaRow}>
            <StageAText role="elderLabel" tone={primaryTone}>
              큰글씨 자막과 함께 듣기
            </StageAText>
            <View
              testID="standby-slow-status"
              style={[
                styles.statusBadge,
                {
                  borderColor: slowClear ? accentColor : isNight ? stageAColors.standbyNightBorder : stageAColors.standbyBorder,
                  backgroundColor: isNight ? stageAColors.standbyNightActiveBg : stageAColors.standbyBg,
                },
              ]}>
              <StageAIcon name={slowClear ? 'check' : 'volume'} size={18} color={accentColor} />
              <StageAText role="elderLabel" tone={primaryTone}>
                {slowClear ? '켜짐 · 또렷하게' : '보통 속도'}
              </StageAText>
            </View>
          </View>

          <StageAText role="elderSubtitle" tone={primaryTone} testID="standby-subtitle">
            {entry.voiceTranscript}
          </StageAText>

          <StageAWaveform active={playing} tone={isNight ? 'night' : 'dark'} />

          <View style={styles.controlsStack}>
            <StageAButton
              testID="standby-slow-toggle"
              label={slowClear ? '0.85x 또렷 듣기 켜짐 · 또렷하게' : '0.85x 또렷 듣기 꺼짐 · 보통 속도'}
              icon={slowClear ? 'check' : 'volume'}
              variant={slowClear ? primaryVariant : outlineVariant}
              selected={slowClear}
              minHeight={60}
              elder
              onPress={handleToggleSlow}
            />
            <StageAButton
              testID="standby-play-btn"
              label={playing ? '목소리 잠시 멈추기' : '목소리 다시 듣기'}
              icon={playing ? 'pause' : 'volume'}
              variant={primaryVariant}
              minHeight={64}
              elder
              onPress={() => {
                handleTogglePlay().catch(() => {});
              }}
            />
            <StageAButton
              testID="standby-hide-controls"
              label="대기 화면으로 숨기기"
              variant={outlineVariant}
              minHeight={54}
              elder
              onPress={() => setControlsOpen(false)}
            />
          </View>
        </StageACard>
      ) : (
        <StageACard tone={cardTone} padding={18} gap={12} testID="standby-idle-card">
          <StageAText role="elderCaption" tone={primaryTone}>
            충전 중 탁상 액자 대기 상태예요
          </StageAText>
          <StageAText role="elderBody" tone={mutedTone}>
            위쪽 일반 화면 버튼을 누르면 언제든 가족 액자로 바로 돌아가요
          </StageAText>
          <StageAButton
            testID="standby-reveal-btn"
            label="눌러서 소리·자막 열기"
            variant={outlineVariant}
            minHeight={60}
            elder
            onPress={() => setControlsOpen(true)}
          />
        </StageACard>
      )}

      <View style={styles.safetyFooter} testID="standby-thermal-status">
        <StageAText role="elderBody" tone={mutedTone} align="center">
          밤 11시부터 아침 6시 반까지는 화면이 자동으로 어두워져요
        </StageAText>
        <StageAText role="elderBody" tone={mutedTone} align="center">
          위쪽 일반 화면을 누르면 바로 원래 화면으로 돌아가요
        </StageAText>
      </View>
    </StageAScreen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  exitBtn: {paddingHorizontal: 14},
  modeBtn: {paddingHorizontal: 14},
  clockHero: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  navBtn: {flex: 1, paddingHorizontal: 12},
  counterWrap: {minWidth: 72, alignItems: 'center', justifyContent: 'center'},
  hearingMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: stageARadii.pill,
    borderWidth: 1.5,
  },
  controlsStack: {gap: 12},
  safetyFooter: {paddingTop: 4, paddingBottom: 8, gap: 4},
});
