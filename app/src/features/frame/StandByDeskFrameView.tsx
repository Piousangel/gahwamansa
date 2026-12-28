import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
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
import {
  StageAButton,
  StageACard,
  StageAPhoto,
  StageAScreen,
  StageAText,
  StageAWaveform,
} from '../../ui/stageA/Primitives';

export interface StandByDeskFrameProps {
  readonly entries?: readonly LivingFrameEntry[];
  readonly initialIndex?: number;
  readonly initialControlsOpen?: boolean;
  readonly initialSlowClear?: boolean;
  readonly clockLabel?: string;
  readonly onExitStandBy?: () => void;
}

/**
 * 충전 중 탁상 액자 + 시니어 청력 모드 (FAMILY-ARCHIVE-BIBLE.md §1.2 해자 1).
 * - 대기 시 하단 컨트롤 숨김(OLED 번인 방지), 1탭 시 60~64px 청력 컨트롤 표시.
 * - 0.85x 또렷 듣기 · 23px 명조 자막(>= 15:1) · 밤 11시~아침 6시 반 자동 어두워짐.
 */
export function StandByDeskFrameView({
  entries = STAGE_A_LIVING_FRAME_ENTRIES,
  initialIndex = 0,
  initialControlsOpen = true,
  initialSlowClear = true,
  clockLabel,
  onExitStandBy,
}: StandByDeskFrameProps) {
  const safeList = entries.length > 0 ? entries : STAGE_A_LIVING_FRAME_ENTRIES;
  const [index, setIndex] = useState(Math.max(0, Math.min(safeList.length - 1, initialIndex)));
  const [controlsOpen, setControlsOpen] = useState(initialControlsOpen);
  const [slowClear, setSlowClear] = useState(initialSlowClear);
  const [playing, setPlaying] = useState(true);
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
    }, 30_000);
    return () => clearInterval(timer);
  }, [clockLabel]);

  const entry = safeList[index];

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
        variant="darkOutline"
        minHeight={52}
        elder
        onPress={onExitStandBy}
        style={styles.exitBtn}
      />
      <View style={styles.clockWrap}>
        <StageAText role="elderCounter" tone="onDark" testID="standby-clock">
          {liveClock}
        </StageAText>
      </View>
    </View>
  );

  return (
    <StageAScreen testID="parent-standby-frame" dark header={header} contentPadding={20} gap={16}>
      <View style={styles.metaRow}>
        <StageAText role="elderBody" tone="onDarkMuted">
          {`${entry.dateLabel} · ${entry.senderRoleLabel} ${entry.senderName}`}
        </StageAText>
      </View>

      <StageAPhoto
        testID="standby-photo"
        source={entry.photo}
        aspectRatio={4 / 3}
        dark
        accessibilityLabel={entry.photoAlt}
      />

      <View style={styles.navRow}>
        <StageAButton
          testID="standby-prev"
          label="이전"
          icon="chevronLeft"
          variant="darkOutline"
          minHeight={52}
          elder
          onPress={handlePrev}
          style={styles.navBtn}
        />
        <View style={styles.counterWrap}>
          <StageAText role="elderCounter" tone="onDark" align="center">
            {`${index + 1} / ${safeList.length}`}
          </StageAText>
        </View>
        <StageAButton
          testID="standby-next"
          label="다음"
          trailingIcon="chevronRight"
          variant="darkOutline"
          minHeight={52}
          elder
          onPress={handleNext}
          style={styles.navBtn}
        />
      </View>

      {controlsOpen ? (
        <StageACard tone="dark" padding={18} gap={14} testID="standby-hearing-panel">
          <View style={styles.hearingMetaRow}>
            <StageAText role="elderLabel" tone="onDark">
              큰글씨 자막과 함께 듣기
            </StageAText>
          </View>

          <StageAText role="elderSubtitle" tone="onDark" testID="standby-subtitle">
            {entry.voiceTranscript}
          </StageAText>

          <StageAWaveform active={playing} tone="dark" />

          <View style={styles.controlsStack}>
            <StageAButton
              testID="standby-slow-toggle"
              label={slowClear ? '0.85x 또렷 듣기 켜짐' : '0.85x 또렷 듣기 꺼짐'}
              icon="volume"
              variant="darkOutline"
              selected={slowClear}
              minHeight={60}
              elder
              onPress={handleToggleSlow}
            />
            <StageAButton
              testID="standby-play-btn"
              label={playing ? '목소리 잠시 멈추기' : '목소리 다시 듣기'}
              icon={playing ? 'pause' : 'volume'}
              variant="darkPine"
              minHeight={64}
              elder
              onPress={() => {
                handleTogglePlay().catch(() => {});
              }}
            />
            <StageAButton
              testID="standby-hide-controls"
              label="대기 화면으로 숨기기"
              variant="darkOutline"
              minHeight={52}
              elder
              onPress={() => setControlsOpen(false)}
            />
          </View>
        </StageACard>
      ) : (
        <StageACard tone="dark" padding={18} gap={12} testID="standby-idle-card">
          <StageAText role="elderCaption" tone="onDark">
            충전 중 탁상 액자 대기 상태예요
          </StageAText>
          <StageAButton
            testID="standby-reveal-btn"
            label="눌러서 소리·자막 열기"
            variant="darkOutline"
            minHeight={60}
            elder
            onPress={() => setControlsOpen(true)}
          />
        </StageACard>
      )}

      <View style={styles.safetyFooter} testID="standby-thermal-status">
        <StageAText role="elderBody" tone="onDarkMuted" align="center">
          밤 11시부터 아침 6시 반까지는 화면이 자동으로 어두워져요
        </StageAText>
      </View>
    </StageAScreen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  exitBtn: {paddingHorizontal: 14},
  clockWrap: {alignItems: 'flex-end', justifyContent: 'center'},
  metaRow: {gap: 4},
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  navBtn: {flex: 1, paddingHorizontal: 12},
  counterWrap: {minWidth: 64, alignItems: 'center', justifyContent: 'center'},
  hearingMetaRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  controlsStack: {gap: 12},
  safetyFooter: {paddingTop: 4, paddingBottom: 8},
});
