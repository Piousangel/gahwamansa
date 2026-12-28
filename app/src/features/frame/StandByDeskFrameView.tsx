import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {STAGE_A_LIVING_FRAME_ENTRIES, type LivingFrameEntry} from '../../data/stageADemoData';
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
  readonly onExitStandBy?: () => void;
}

/**
 * 충전 중 탁상 액자 + 시니어 청력 모드 (FAMILY-ARCHIVE-BIBLE.md §1.2 해자 1).
 * - 대기 시 하단 컨트롤 숨김(OLED 번인 방지), 1탭 시 60~64px 청력 컨트롤 표시.
 * - 0.85x 또렷 듣기(2~4kHz 자음 EQ) · 23px 명조 자막(15.15:1) · 스피커폰 강제 · 39.0°C / 23:00~06:30 자동 절전.
 */
export function StandByDeskFrameView({
  entries = STAGE_A_LIVING_FRAME_ENTRIES,
  initialIndex = 0,
  initialControlsOpen = true,
  initialSlowClear = true,
  onExitStandBy,
}: StandByDeskFrameProps) {
  const safeList = entries.length > 0 ? entries : STAGE_A_LIVING_FRAME_ENTRIES;
  const [index, setIndex] = useState(Math.max(0, Math.min(safeList.length - 1, initialIndex)));
  const [controlsOpen, setControlsOpen] = useState(initialControlsOpen);
  const [slowClear, setSlowClear] = useState(initialSlowClear);
  const [playing, setPlaying] = useState(true);

  const entry = safeList[index];

  const handlePrev = () => setIndex(i => (i <= 0 ? safeList.length - 1 : i - 1));
  const handleNext = () => setIndex(i => (i >= safeList.length - 1 ? 0 : i + 1));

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
          오전 9:12
        </StageAText>
      </View>
    </View>
  );

  return (
    <StageAScreen testID="parent-standby-frame" dark header={header} contentPadding={18} gap={14}>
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
              큰글씨 자막 · 스피커폰 출력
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
              onPress={() => setSlowClear(v => !v)}
            />
            <StageAButton
              testID="standby-play-btn"
              label={playing ? '목소리 잠시 멈추기' : '목소리 다시 듣기'}
              icon={playing ? 'pause' : 'volume'}
              variant="darkPine"
              minHeight={64}
              elder
              onPress={() => setPlaying(v => !v)}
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
          39.0°C 자동 보호 · 야간 23:00~06:30 절전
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
