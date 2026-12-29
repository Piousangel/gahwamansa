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
  StageAIcon,
  StageAPhoto,
  StageAScreen,
  StageAText,
  StageAWaveform,
} from '../../ui/stageA/Primitives';
import {stageAColors, stageARadii} from '../../ui/stageA/stageATokens';

export interface ParentLivingFrameProps {
  readonly entries?: readonly LivingFrameEntry[];
  readonly initialIndex?: number;
  readonly onOpenStandBy?: (entry: LivingFrameEntry, index: number) => void;
  readonly onOpenVoiceReply?: (entry: LivingFrameEntry) => void;
  readonly onOpenSundayInterview?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onSendWarmHeart?: (entry: LivingFrameEntry, active: boolean) => void;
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
 * 부모님 통합 가족 액자 (v2 에디토리얼 매거진 + Skylight 1탭 따뜻한 마음 반응).
 * - 앨범 전환 탭 0건, 댓글창 0건, 광고·결제 0건, 사진 위 텍스트 오버레이 0건.
 * - 전 텍스트 >= 20px, 노안 자간(+0.3~0.35px)·행간(1.55~1.6x), 버튼 52~64px, WCAG AAA >= 8.8:1.
 */
export function ParentLivingFrameScreen({
  entries = STAGE_A_LIVING_FRAME_ENTRIES,
  initialIndex = 0,
  onOpenStandBy,
  onOpenVoiceReply,
  onOpenSundayInterview,
  onOpenSettings,
  onSendWarmHeart,
}: ParentLivingFrameProps) {
  const safeList = entries.length > 0 ? entries : STAGE_A_LIVING_FRAME_ENTRIES;
  const [index, setIndex] = useState(Math.max(0, Math.min(safeList.length - 1, initialIndex)));
  const [playing, setPlaying] = useState(false);
  const [heartedIds, setHeartedIds] = useState<Record<string, boolean>>({});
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
  const isHearted = Boolean(heartedIds[entry.id]);
  const relationSpec = getRelationQuickReplies(entry.relation);
  const senderSubject = withSubjectParticle(entry.senderName, relationSpec.useFriendlyNameSuffix);
  const thisWeekQuestion = SUNDAY_LIFE_QUESTIONS_52[0];
  const entryPhotoUri = extractPhotoUri(entry.photo);
  const dateDisplay = entry.relativeTimeLabel
    ? `${entry.relativeTimeLabel} · ${entry.dateLabel}`
    : entry.dateLabel;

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

  const handleToggleHeart = () => {
    const next = !isHearted;
    setHeartedIds(prev => ({...prev, [entry.id]: next}));
    onSendWarmHeart?.(entry, next);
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

      <View style={styles.senderHeaderRow}>
        <View style={styles.senderBlock}>
          <StageAText role="elderLabel" tone="pine" testID="living-frame-sender">
            {`${entry.senderRoleLabel} ${senderSubject} 보낸 사진`}
          </StageAText>
          <StageAText role="elderBody" tone="muted" testID="living-frame-date">
            {dateDisplay}
          </StageAText>
        </View>
      </View>

      {/* 사진 위 텍스트·배지 오버레이 0건 엄수 */}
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
          minHeight={54}
          elder
          onPress={handlePrev}
          style={styles.navBtn}
        />
        <View style={styles.counterPill}>
          <StageAText role="elderCounter" tone="walnut" align="center" testID="living-frame-counter">
            {`${index + 1} / ${safeList.length}`}
          </StageAText>
        </View>
        <StageAButton
          testID="living-frame-next"
          label="다음 사진"
          trailingIcon="chevronRight"
          variant="paper"
          minHeight={54}
          elder
          onPress={handleNext}
          style={styles.navBtn}
        />
      </View>

      {/* 에디토리얼 캡션 + 1탭 따뜻한 마음 보내기 (비오버레이 · 색상+아이콘+문구 3중 표기) */}
      <StageACard tone="white" padding={20} gap={14}>
        <StageAText role="elderCaption" tone="primary" testID="living-frame-caption">
          {entry.caption}
        </StageAText>

        {playing ? (
          <View style={styles.playingBox} testID="living-frame-playing">
            <View style={styles.playingStatusRow}>
              <StageAIcon name="volume" size={20} color={stageAColors.pine} />
              <StageAText role="elderLabel" tone="pine">
                목소리 재생 중 · 아래 버튼으로 멈출 수 있어요
              </StageAText>
            </View>
            <StageAWaveform active tone="pine" />
            <StageAText role="elderBody" tone="primary">
              {entry.voiceTranscript}
            </StageAText>
          </View>
        ) : null}

        <StageADivider />

        <View style={styles.heartBlock}>
          <StageAButton
            testID="living-frame-heart-btn"
            label={isHearted ? '따뜻해요 보냄 · 취소' : '따뜻해요 · 마음 보내기'}
            icon={isHearted ? 'heartFilled' : 'heart'}
            variant={isHearted ? 'heartActive' : 'heart'}
            selected={isHearted}
            minHeight={58}
            elder
            onPress={handleToggleHeart}
          />
          {isHearted ? (
            <View style={styles.heartFeedbackBox} testID="living-frame-heart-feedback">
              <StageAIcon name="heartFilled" size={20} color={stageAColors.heart} />
              <StageAText role="elderBody" tone="heart" style={styles.flexOne}>
                {`${entry.senderName}님께 따뜻한 마음을 전했어요`}
              </StageAText>
            </View>
          ) : null}
        </View>
      </StageACard>

      <View style={styles.ctaStack}>
        <StageAButton
          testID="living-frame-listen-btn"
          label={playing ? '재생 중 · 잠시 멈추기' : `목소리 듣기 (${formatSec(entry.voiceDurationSec)})`}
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

      <StageACard tone="sage" padding={20} gap={14} testID="living-frame-sunday-card">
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
          minHeight={58}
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
  senderHeaderRow: {gap: 4},
  senderBlock: {gap: 4},
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  navBtn: {flex: 1, paddingHorizontal: 10},
  counterPill: {
    minWidth: 70,
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: stageARadii.pill,
    borderWidth: 1.5,
    borderColor: stageAColors.borderStrong,
    backgroundColor: stageAColors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playingBox: {
    gap: 10,
    padding: 14,
    borderRadius: stageARadii.pill,
    borderWidth: 1.5,
    borderColor: stageAColors.sageBorder,
    backgroundColor: stageAColors.sage,
  },
  playingStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heartBlock: {gap: 10},
  heartFeedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: stageARadii.pill,
    borderWidth: 1.5,
    borderColor: stageAColors.heartBorder,
    backgroundColor: stageAColors.heartSoft,
  },
  flexOne: {flex: 1},
  ctaStack: {gap: 12},
});
