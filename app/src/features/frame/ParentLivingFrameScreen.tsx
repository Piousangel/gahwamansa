import React, {useEffect, useRef, useState} from 'react';
import {Image, StyleSheet, View} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {STAGE_A_LIVING_FRAME_ENTRIES, type LivingFrameEntry} from '../../data/stageADemoData';
import {SUNDAY_LIFE_QUESTIONS_52} from '../../data/sundayLifeQuestions52';
import {withSubjectParticle} from '../../lib/josa';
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
import {
  StageAButton,
  StageACard,
  StageADivider,
  StageAPhoto,
  StageAScreen,
  StageAText,
  StageAWaveform,
} from '../../ui/stageA/Primitives';

export interface ParentLivingFrameProps {
  readonly entries?: readonly LivingFrameEntry[];
  readonly initialIndex?: number;
  readonly onOpenStandBy?: (entry: LivingFrameEntry, index: number) => void;
  readonly onOpenVoiceReply?: (entry: LivingFrameEntry) => void;
  readonly onOpenSundayInterview?: () => void;
  readonly onOpenSettings?: () => void;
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
 * 부모님 통합 가족 액자 (FAMILY-ARCHIVE-BIBLE.md §1.3 약속 2 · §2.2).
 * - 앨범 전환 탭 0건, 댓글창 0건, 광고·결제 0건, 사진 위 텍스트 오버레이 0건.
 * - 전 텍스트 >= 20px, 터치 타깃 52~64px, WCAG AAA >= 8.77:1.
 */
export function ParentLivingFrameScreen({
  entries = STAGE_A_LIVING_FRAME_ENTRIES,
  initialIndex = 0,
  onOpenStandBy,
  onOpenVoiceReply,
  onOpenSundayInterview,
  onOpenSettings,
}: ParentLivingFrameProps) {
  const safeList = entries.length > 0 ? entries : STAGE_A_LIVING_FRAME_ENTRIES;
  const [index, setIndex] = useState(Math.max(0, Math.min(safeList.length - 1, initialIndex)));
  const [playing, setPlaying] = useState(false);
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

  const entry = safeList[index];
  const relationSpec = getRelationQuickReplies(entry.relation);
  const senderSubject = withSubjectParticle(entry.senderName, relationSpec.useFriendlyNameSuffix);
  const thisWeekQuestion = SUNDAY_LIFE_QUESTIONS_52[0];
  const entryPhotoUri = extractPhotoUri(entry.photo);

  useEffect(() => {
    syncFamilyWidgetSnapshot({
      senderLabel: `${entry.senderRoleLabel} ${senderSubject} 보낸 사진`,
      caption: entry.caption,
      dateLabel: entry.dateLabel,
      hasVoice: entry.voiceDurationSec > 0,
      photoUri: entryPhotoUri,
    }).catch(() => {});
  }, [entry.caption, entry.dateLabel, entry.senderRoleLabel, entry.voiceDurationSec, entryPhotoUri, senderSubject]);

  const handlePrev = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setPlaying(false);
    setIndex(i => (i <= 0 ? safeList.length - 1 : i - 1));
  };

  const handleNext = () => {
    stopStageAVoice(playerRef.current).catch(() => {});
    clarityRef.current?.stop().catch(() => {});
    setPlaying(false);
    setIndex(i => (i >= safeList.length - 1 ? 0 : i + 1));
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
      playbackRate: 1.0,
      consonantBoostDb: 4,
      speakerphone: true,
    });
    if (clarityStatus?.mode !== 'native') {
      await playStageAVoice(playerRef.current, entry.voiceUri, entry.voiceDurationSec, 1.0);
    }
  };

  const header = (
    <View style={styles.topBar}>
      <View style={styles.brandCol}>
        <StageAText role="elderBrand" tone="walnut" accessibilityRole="header">
          가화만사성
        </StageAText>
      </View>
      <View style={styles.topActions}>
        <StageAButton
          testID="living-frame-standby-btn"
          label="탁상 액자"
          icon="frame"
          variant="sage"
          minHeight={52}
          elder
          onPress={() => onOpenStandBy?.(entry, index)}
          style={styles.topBtn}
        />
        {onOpenSettings ? (
          <StageAButton
            testID="living-frame-settings-btn"
            label="설정"
            variant="paper"
            minHeight={52}
            elder
            onPress={onOpenSettings}
            style={styles.topBtn}
          />
        ) : null}
      </View>
    </View>
  );

  return (
    <StageAScreen testID="parent-living-frame" header={header} contentPadding={20} gap={16}>
      <StageADivider />
      <View style={styles.senderBlock}>
        <StageAText role="elderLabel" tone="pine" testID="living-frame-sender">
          {`${entry.senderRoleLabel} ${senderSubject} 보낸 사진`}
        </StageAText>
        <StageAText role="elderBody" tone="muted">
          {entry.dateLabel}
        </StageAText>
      </View>

      <StageAPhoto
        testID="living-frame-photo"
        source={entry.photo}
        aspectRatio={4 / 3}
        accessibilityLabel={entry.photoAlt}
      />

      <View style={styles.navRow} testID="living-frame-photo-nav">
        <StageAButton
          testID="living-frame-prev"
          label="이전 사진"
          icon="chevronLeft"
          variant="paper"
          minHeight={52}
          elder
          onPress={handlePrev}
          style={styles.navBtn}
        />
        <View style={styles.counterWrap}>
          <StageAText role="elderCounter" tone="walnut" align="center" testID="living-frame-counter">
            {`${index + 1} / ${safeList.length}`}
          </StageAText>
        </View>
        <StageAButton
          testID="living-frame-next"
          label="다음 사진"
          trailingIcon="chevronRight"
          variant="paper"
          minHeight={52}
          elder
          onPress={handleNext}
          style={styles.navBtn}
        />
      </View>

      <StageACard tone="white" padding={18} gap={12}>
        <StageAText role="elderCaption" tone="primary" testID="living-frame-caption">
          {entry.caption}
        </StageAText>
        {playing ? (
          <View style={styles.playingBox} testID="living-frame-playing">
            <StageAWaveform active tone="pine" />
            <StageAText role="elderBody" tone="pine">
              {entry.voiceTranscript}
            </StageAText>
          </View>
        ) : null}
      </StageACard>

      <View style={styles.ctaStack}>
        <StageAButton
          testID="living-frame-listen-btn"
          label={playing ? '잠시 멈추기' : `목소리 듣기 (${formatSec(entry.voiceDurationSec)})`}
          icon={playing ? 'pause' : 'volume'}
          variant="pine"
          minHeight={64}
          elder
          onPress={() => {
            handleTogglePlay().catch(() => {});
          }}
        />
        <StageAButton
          testID="living-frame-reply-btn"
          label="목소리로 답장하기"
          icon="mic"
          variant="outline"
          minHeight={60}
          elder
          onPress={() => onOpenVoiceReply?.(entry)}
        />
      </View>

      <StageACard tone="sage" padding={18} gap={12} testID="living-frame-sunday-card">
        <StageAText role="elderLabel" tone="pine">
          이번 주 일요일 이야기
        </StageAText>
        <StageAText role="elderCaption" tone="primary">
          {thisWeekQuestion.parentQuestion}
        </StageAText>
        <StageAText role="elderBody" tone="muted">
          편하게 3분까지 들려주세요. 가족 모두가 오래 간직해요
        </StageAText>
        <StageAButton
          testID="living-frame-sunday-btn"
          label="일요일 이야기 남기기"
          icon="book"
          variant="pine"
          minHeight={56}
          elder
          onPress={() => onOpenSundayInterview?.()}
        />
      </StageACard>
    </StageAScreen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 10,
    rowGap: 8,
  },
  brandCol: {flexShrink: 1},
  topActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  topBtn: {paddingHorizontal: 14},
  senderBlock: {gap: 2},
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  navBtn: {flex: 1, paddingHorizontal: 10},
  counterWrap: {minWidth: 56, alignItems: 'center', justifyContent: 'center'},
  playingBox: {gap: 10, paddingTop: 4},
  ctaStack: {gap: 12},
});
