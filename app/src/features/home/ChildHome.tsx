import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View, type ImageSourcePropType} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {
  STAGE_A_LIVING_FRAME_ENTRIES,
  STAGE_A_QUICK_MISSIONS,
  STAGE_A_SUNDAY_ARCHIVE,
  type SundayInterviewArchiveItem,
} from '../../data/stageADemoData';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {selectFamilyTruthSummary} from '../../shared/familyTruthSelectors';
import {
  cancelStageARecording,
  createSafeStageAPlayer,
  pickStageAFamilyPhotoDetailed,
  playStageAVoice,
  releaseStageAVoice,
  startStageARecording,
  stopStageARecording,
  stopStageAVoice,
} from '../../shared/stageAMedia';
import {ElderPermissionGuideCard} from '../../ui/stageA/ElderPermissionGuideCard';
import {
  GHDS_COLORS,
  GHDS_DURATIONS,
  GHDS_RADIUS,
  GHDS_SPACING,
} from '../../design-system';
import {
  HybridCapsule,
  HybridHairline,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
import {V4MemoComposer} from '../../ui/hybrid/V4MemoComposer';
import {V4TopicChipRail} from '../../ui/hybrid/V4TopicChipRail';
import {VoiceWaveformBars} from '../../ui/hybrid/VoiceWaveformBars';
import {useResolvedReduceMotion} from '../../ui/motion';
import {
  StageAPhotoTile,
  StageAScreen,
  StageATabBar,
  StageAText,
  type StageAIconName,
} from '../../ui/stageA/Primitives';
import {ChildDialectPolishSheet} from './ChildDialectPolishSheet';
import {ChildFamilyInviteSheet} from './ChildFamilyInviteSheet';
import {triggerTactileHaptic} from '../../ui/tactile/tactileHaptics';
import {WarmSealCelebrationBanner} from '../../ui/tactile/WarmSealCelebrationBanner';

export type ChildTabKey = 'send' | 'album' | 'print';
export type ChildPresenceState = 'active' | 'quiet_48h';

export const CHILD_STAGE_A_TABS: readonly {key: ChildTabKey; label: string; icon: StageAIconName}[] = [
  {key: 'send', label: '보내기', icon: 'send'},
  {key: 'album', label: '가족 앨범', icon: 'album'},
  {key: 'print', label: '종이 소식지', icon: 'newspaper'},
] as const;

export interface ChildHomeProps {
  readonly presenceState?: ChildPresenceState;
  readonly initialEditorOpen?: boolean;
  readonly showStandaloneTabs?: boolean;
  readonly inviteCode?: string;
  readonly parentTitle?: string;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onSelectTab?: (tab: ChildTabKey) => void;
  readonly onInviteFamily?: () => void;
  readonly onOpenRoomSetup?: () => void;
  readonly onOpenSundayInbox?: (week?: number) => void;
  readonly onOpenFamilyMemoryBook?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onSwitchToParent?: () => void;
}

let childLetterSubmitSeq = 0;

/**
 * 자녀 탭 1 · 보내기 — v4 6대 UI/모션 크래프트 전면 재건.
 * - `10초 목소리`를 주제 칩에서 분리해 `#FCF9F3` 스쿼클 컴포저 인라인 툴바로 승격.
 * - 슬림 주제 칩(36px · radius 12 · 1px 림) + 우측 다단 `#F5EFE6` 페이드 마스크로 칩 수직 절단 0%.
 * - 엄마 목소리 답장 카드에 60fps Reanimated 미니 파형 + Phosphor Play/Pause 스쿼클 버튼 적용.
 */
export function ChildHome({
  presenceState = 'active',
  initialEditorOpen = false,
  showStandaloneTabs = false,
  inviteCode,
  parentTitle,
  syncAdapter,
  onSelectTab,
  onInviteFamily,
  onOpenRoomSetup,
  onOpenSundayInbox,
  onOpenFamilyMemoryBook,
  onOpenSettings,
  onSwitchToParent,
}: ChildHomeProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const resolvedReduceMotion = useResolvedReduceMotion();
  const [snapshot, setSnapshot] = useState(() => adapter.getSnapshot());
  const [playingReply, setPlayingReply] = useState(false);
  const [replyElapsedSec, setReplyElapsedSec] = useState(0);
  const [polishSheetOpen, setPolishSheetOpen] = useState(initialEditorOpen);
  const [polishingStory, setPolishingStory] = useState<SundayInterviewArchiveItem | null>(null);
  const [inviteSheetOpen, setInviteSheetOpen] = useState(false);
  const [sundayArchive, setSundayArchive] = useState(() => adapter.getSnapshot().sundayArchive);
  const [members, setMembers] = useState(() => adapter.getSnapshot().members);
  const [latestParentReply, setLatestParentReply] = useState(
    () => adapter.getSnapshot().latestParentReply,
  );
  const [outboxQueuedCount, setOutboxQueuedCount] = useState(
    () => adapter.getOutboxEntries().filter(e => e.state === 'queued').length,
  );
  const [retryingOutbox, setRetryingOutbox] = useState(false);
  const [parentSentHeart, setParentSentHeart] = useState(
    () => adapter.getSnapshot().presenceEvents[0]?.eventType === 'sent_heart',
  );

  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [pickedPhotoSource, setPickedPhotoSource] = useState<ImageSourcePropType | null>(null);
  const [selectedMissionId, setSelectedMissionId] = useState<string>('one_year_ago');
  const [memo, setMemo] = useState(() =>
    adapter.getSnapshot().letters.length === 0 && adapter.getSnapshot().familyMode !== 'demo_tour'
      ? ''
      : '서촌 돌담길 걸으며 찍은 사진 올려요',
  );
  const [voiceAttached, setVoiceAttached] = useState(true);
  const [recordedVoiceUri, setRecordedVoiceUri] = useState<string | undefined>(undefined);
  const [recordedVoiceSec, setRecordedVoiceSec] = useState<number>(15);
  const [recordingMemo, setRecordingMemo] = useState(false);
  const [galleryPermissionDenied, setGalleryPermissionDenied] = useState(false);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [uploadSealVisible, setUploadSealVisible] = useState(false);
  const [uploadSealSeq, setUploadSealSeq] = useState(0);
  const uploadingRef = useRef(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const inviteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [inviteBannerVisible, setInviteBannerVisible] = useState(false);
  const [inviteBannerSeq, setInviteBannerSeq] = useState(0);
  const playerRef = useRef<VoicePlayer | null>(null);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    const initialSnap = adapter.getSnapshot();
    setSnapshot(initialSnap);
    setOutboxQueuedCount(initialSnap.outbox.filter(e => e.state === 'queued').length);
    setParentSentHeart(initialSnap.presenceEvents[0]?.eventType === 'sent_heart');
    setLatestParentReply(initialSnap.latestParentReply);
    setSundayArchive(initialSnap.sundayArchive);
    setMembers(initialSnap.members);
    const unsub = adapter.subscribe(snap => {
      setSnapshot(snap);
      setOutboxQueuedCount(snap.outbox.filter(e => e.state === 'queued').length);
      setParentSentHeart(snap.presenceEvents[0]?.eventType === 'sent_heart');
      setLatestParentReply(snap.latestParentReply);
      setSundayArchive(snap.sundayArchive);
      setMembers(snap.members);
    });
    return () => {
      unsub();
      if (inviteTimerRef.current) {
        clearTimeout(inviteTimerRef.current);
        inviteTimerRef.current = null;
      }
      cancelStageARecording().catch(() => {});
      releaseStageAVoice(playerRef.current).catch(() => {});
      playerRef.current = null;
    };
  }, [adapter]);

  const recentPhotos = STAGE_A_LIVING_FRAME_ENTRIES.slice(0, 3);
  const chosenEntry = recentPhotos[selectedPhotoIdx] ?? recentPhotos[0];
  const unreviewedStories = sundayArchive.filter(s => !s.reviewedByChild);
  const activeUnreviewedStory = unreviewedStories[0] ?? null;

  const handleSelectMission = (missionId: string) => {
    const found = STAGE_A_QUICK_MISSIONS.find(m => m.id === missionId);
    if (!found) {
      return;
    }
    setSelectedMissionId(found.id);
    setSelectedPhotoIdx(found.photoIndex);
    setPickedPhotoSource(null);
    setMemo(found.defaultMemo);
    setSentNotice(null);
    setUploadSealVisible(false);
  };

  const handlePickCustomPhoto = async () => {
    setGalleryPermissionDenied(false);
    const result = await pickStageAFamilyPhotoDetailed();
    if (result.status === 'permission_denied') {
      setGalleryPermissionDenied(true);
      return;
    }
    if (result.status === 'picked') {
      setPickedPhotoSource({uri: result.photo.uri});
      setSentNotice(null);
      setUploadSealVisible(false);
      return;
    }
    if (result.status === 'cancelled') {
      return;
    }
    if (isDay0Empty) {
      setSentNotice('사진첩에서 가족 사진을 골라 올려 보세요');
      return;
    }
    const nextIdx = (selectedPhotoIdx + 1) % recentPhotos.length;
    setSelectedPhotoIdx(nextIdx);
    setPickedPhotoSource(null);
    setMemo(recentPhotos[nextIdx].caption.replace(/\n/g, ' '));
    setSentNotice('가족 사진첩에서 다음 사진을 골랐어요');
    setUploadSealVisible(false);
  };

  const replyDurationSec = latestParentReply?.durationSec ?? 11;
  const replyDurationLabel = `0:${String(Math.min(59, Math.max(1, replyDurationSec))).padStart(2, '0')}`;
  const replyQuoteText = latestParentReply
    ? `“${latestParentReply.text}”`
    : '“서준이 많이 컸구나.\n잘 봤다, 고맙다”';

  useEffect(() => {
    if (!playingReply) {
      return undefined;
    }
    const timer = setInterval(() => {
      setReplyElapsedSec(prev => {
        if (prev + 1 >= replyDurationSec) {
          setPlayingReply(false);
          return 0;
        }
        return prev + 1;
      });
    }, GHDS_DURATIONS.interviewTickMs);
    return () => clearInterval(timer);
  }, [playingReply, replyDurationSec]);

  const handleTogglePlayReply = async () => {
    if (playingReply) {
      await stopStageAVoice(playerRef.current);
      setPlayingReply(false);
      setReplyElapsedSec(0);
      return;
    }
    setReplyElapsedSec(0);
    setPlayingReply(true);
    await playStageAVoice(
      playerRef.current,
      latestParentReply?.voiceUri ?? chosenEntry.voiceUri,
      replyDurationSec,
      1.0,
    );
  };

  const handleToggleVoiceMemo = async () => {
    if (recordingMemo) {
      const stopped = await stopStageARecording();
      if (stopped.mode === 'native') {
        setRecordedVoiceUri(stopped.uri);
        if (stopped.durationSec) {
          setRecordedVoiceSec(stopped.durationSec);
        }
      }
      setRecordingMemo(false);
      setVoiceAttached(true);
      return;
    }
    if (voiceAttached) {
      setVoiceAttached(false);
      setRecordedVoiceUri(undefined);
      return;
    }
    setMicPermissionDenied(false);
    const res = await startStageARecording(15_000);
    if (res.mode === 'permission_denied') {
      setMicPermissionDenied(true);
      return;
    }
    if (res.mode === 'native') {
      setRecordingMemo(true);
    } else {
      setVoiceAttached(true);
    }
  };

  const handleRetryOutbox = async () => {
    if (retryingOutbox) {
      return;
    }
    setRetryingOutbox(true);
    try {
      const result = await adapter.flushOutbox(Date.now() + 600_000);
      if (result.synced > 0) {
        setSentNotice(`대기 중이던 소식 ${result.synced}건을 엄마 액자에 모두 보냈어요`);
      }
    } finally {
      setRetryingOutbox(false);
    }
  };

  const handleUploadToFrame = async () => {
    if (uploadingRef.current) {
      return;
    }
    uploadingRef.current = true;
    try {
      childLetterSubmitSeq += 1;
      const key = `child-letter-${selectedPhotoIdx}-${Date.now()}-${childLetterSubmitSeq}`;
      const localPhotoUri =
        pickedPhotoSource &&
        typeof pickedPhotoSource === 'object' &&
        !Array.isArray(pickedPhotoSource) &&
        'uri' in pickedPhotoSource &&
        typeof pickedPhotoSource.uri === 'string'
          ? pickedPhotoSource.uri
          : undefined;
      const res = await adapter.sendFamilyLetter({
        idempotencyKey: key,
        familyId: snapshot.familyProfile?.familyId ?? 'family-gahwa-1',
        senderName: '수진',
        senderRoleLabel: '큰딸',
        caption: memo.trim() || chosenEntry.caption.replace(/\n/g, ' '),
        hasVoice: voiceAttached,
        voiceDurationSec: voiceAttached ? recordedVoiceSec : undefined,
        voiceUri: voiceAttached ? recordedVoiceUri ?? chosenEntry.voiceUri : undefined,
        bundledPhotoIndex: localPhotoUri ? undefined : selectedPhotoIdx,
        localPhotoUri,
      });
      if (res.status === 'queued') {
        triggerTactileHaptic('recordSave', {reduceMotion: Boolean(resolvedReduceMotion)});
        setSentNotice('연결되면 자동으로 보낼게요 · 로컬 대기열에 안전하게 보관됐어요');
        setUploadSealSeq(seq => seq + 1);
        setUploadSealVisible(true);
        return;
      }
      triggerTactileHaptic('recordSave', {reduceMotion: Boolean(resolvedReduceMotion)});
      setSentNotice(
        voiceAttached
          ? `엄마 거실 액자에 사진과 ${recordedVoiceSec}초 목소리를 올렸어요`
          : '엄마 거실 액자에 사진과 한 줄 메모를 올렸어요',
      );
      setUploadSealSeq(seq => seq + 1);
      setUploadSealVisible(true);
    } finally {
      uploadingRef.current = false;
    }
  };

  const handleInviteCopied = () => {
    setInviteCopied(true);
    if (inviteTimerRef.current) {
      clearTimeout(inviteTimerRef.current);
    }
    inviteTimerRef.current = setTimeout(() => {
      setInviteCopied(false);
      inviteTimerRef.current = null;
    }, GHDS_DURATIONS.copyFeedbackMs);
    setInviteBannerSeq(seq => seq + 1);
    setInviteBannerVisible(true);
  };

  const handleInvite = () => {
    setInviteSheetOpen(true);
  };

  const header = (
    <View style={styles.tierHeader} testID="child-home-header">
      <View style={styles.headerBrandRow}>
        <BrandSymbol size={30} />
        <HybridText variant="sectionHeading" accessibilityRole="header">
          가화만사성
        </HybridText>
      </View>
      <View style={styles.headerActions}>
        <HybridCapsule
          testID="child-home-invite-btn"
          variant="childTopPill"
          icon="invite"
          iconWeight="regular"
          iconSize={16}
          label={inviteCopied ? '초대 링크 복사됨' : `초대 ${members.length}/8`}
          onPress={handleInvite}
        />
        {onOpenSettings ? (
          <HybridCapsule
            testID="child-home-settings-btn"
            variant="childTopPill"
            icon="settings"
            iconWeight="regular"
            iconSize={16}
            label="설정"
            accessibilityLabel="설정"
            onPress={onOpenSettings}
          />
        ) : null}
      </View>
    </View>
  );

  const stickyFooterCta = (
    <View testID="child-home-sticky-footer" style={styles.stickyFooterShell}>
      <HybridHairline tone="chrome" />
      <View testID="child-home-cta-wrap" style={styles.ctaWrap}>
          <HybridCapsule
            testID="child-home-submit-btn"
            variant="espresso"
            icon="send"
            iconWeight="fill"
            label="엄마 액자에 올리기"
            onPress={() => {
              handleUploadToFrame().catch(() => {});
            }}
          />
          {uploadSealVisible ? (
            <View testID="child-home-upload-confirmation" style={styles.uploadConfirmFlat}>
              <WarmSealCelebrationBanner
                testID="child-home-upload-seal-banner"
                kind="letter_sent"
                visible
                triggerKey={uploadSealSeq}
                reduceMotionOverride={resolvedReduceMotion ?? undefined}
              />
              {sentNotice ? (
                <StageAText
                  role="childMeta"
                  tone="pine"
                  align="center"
                  testID="child-home-sent-notice">
                  {sentNotice}
                </StageAText>
              ) : null}
              {onSwitchToParent ? (
                <View style={styles.switchParentHighlight}>
                  <HybridText
                    testID="child-home-switch-parent-guide"
                    variant="cardMeta"
                    align="center">
                    방금 올린 사진이 부모님 액자에 어떻게 보이는지 한 번에 확인해 보세요
                  </HybridText>
                  <HybridCapsule
                    testID="child-home-switch-parent-btn"
                    variant="wax"
                    icon="book"
                    label="어르신 액자에서 확인하기"
                    onPress={onSwitchToParent}
                  />
                </View>
              ) : null}
            </View>
          ) : sentNotice ? (
            <StageAText
              role="childMeta"
              tone="pine"
              align="center"
              testID="child-home-sent-notice">
              {sentNotice}
            </StageAText>
          ) : null}
        </View>
      {showStandaloneTabs ? (
        <StageATabBar
          testID="child-home-tab-bar"
          tabs={CHILD_STAGE_A_TABS}
          activeKey="send"
          onSelect={key => onSelectTab?.(key as ChildTabKey)}
        />
      ) : null}
    </View>
  );

  const footer = stickyFooterCta;

  const isDay0Empty = snapshot.letters.length === 0 && snapshot.familyMode !== 'demo_tour';
  const truthSummary = selectFamilyTruthSummary(snapshot);
  const participantNames =
    members.length > 0 ? members.map(m => m.name).slice(0, 4).join(' · ') : '가족 합류 대기 중';

  const presenceLine =
    presenceState === 'quiet_48h'
      ? '최근 액자 확인 2일 전 · 외출 중이시거나 충전 전에는 소식이 잠시 쉬어요'
      : parentSentHeart
        ? '엄마가 방금 마음을 보냈어요'
        : isDay0Empty
          ? '우리 가족 방이 열렸어요 · 첫 사진 한 장과 15초 목소리를 보내 보세요'
          : '오늘 오전 9:12 · 엄마가 서촌 돌담길 사진을 2번 보셨어요';

  return (
    <View style={styles.flexOne}>
      <StageAScreen
        testID="child-home-screen"
        header={header}
        footer={footer}
        hideBottomSafeGuard={!showStandaloneTabs}
        contentPadding={GHDS_SPACING.screenPadX}
        gap={GHDS_SPACING.s2}>
        {inviteBannerVisible ? (
          <WarmSealCelebrationBanner
            testID="child-home-invite-seal-banner"
            kind="invite_ready"
            visible
            triggerKey={inviteBannerSeq}
            reduceMotionOverride={resolvedReduceMotion ?? undefined}
            onSettled={() => setInviteBannerVisible(false)}
          />
        ) : null}

        {/* C-3: 둘러보기 체험 상태에서도 내 가족 방 만들기(FamilyRoomSetup) 상시 진입 배너 */}
        {snapshot.familyMode === 'demo_tour' && onOpenRoomSetup ? (
          <HybridToneSurface
            testID="child-home-demo-banner"
            tone="pressed"
            padding={GHDS_SPACING.s2}
            gap={GHDS_SPACING.s1}>
            <View style={styles.rowBetween}>
              <HybridText variant="cardMeta">둘러보기 체험 중</HybridText>
              <HybridCapsule
                testID="child-home-demo-create-room-btn"
                variant="waxMini"
                icon="family"
                label="내 가족 방 만들기"
                onPress={onOpenRoomSetup}
              />
            </View>
          </HybridToneSurface>
        ) : null}

        {galleryPermissionDenied ? (
          <ElderPermissionGuideCard
            permission="gallery"
            onRetry={() => {
              setGalleryPermissionDenied(false);
              handlePickCustomPhoto().catch(() => {});
            }}
            onDismiss={() => setGalleryPermissionDenied(false)}
          />
        ) : null}

        {micPermissionDenied ? (
          <ElderPermissionGuideCard
            permission="microphone"
            onRetry={() => {
              setMicPermissionDenied(false);
              handleToggleVoiceMemo().catch(() => {});
            }}
            onDismiss={() => setMicPermissionDenied(false)}
          />
        ) : null}

        {/* ① 엄마의 최근 마음 & 목소리 답장 (전폭 24바 고대비 60fps Reanimated 파형 + 스쿼클 재생 버튼) */}
        <HybridToneSurface
          testID="child-home-presence-card"
          padding={GHDS_SPACING.s35}
          gap={GHDS_SPACING.s2}>
          <View style={styles.presenceTop}>
            <HybridText
              testID="child-home-presence-fact"
              variant="eyebrow"
              colorOverride={GHDS_COLORS.hanji.textAccent}>
              {presenceLine}
            </HybridText>
            {outboxQueuedCount > 0 ? (
              <View style={styles.outboxRow}>
                <HybridText testID="child-home-outbox-status" variant="cardMeta">
                  {`전송 대기 ${outboxQueuedCount}건 · 연결되면 자동으로 보낼게요`}
                </HybridText>
                <HybridCapsule
                  testID="child-home-outbox-retry-btn"
                  variant="hanjiPill"
                  label={retryingOutbox ? '보내는 중' : '다시 보내기'}
                  disabled={retryingOutbox}
                  onPress={() => {
                    handleRetryOutbox().catch(() => {});
                  }}
                />
              </View>
            ) : null}
          </View>

          <HybridHairline />

          {isDay0Empty ? (
            <View testID="child-home-day0-empty" style={styles.day0EmptyBox}>
              <HybridText variant="cardTitle">
                첫 사진 1장과 15초 목소리로 어르신 액자를 시작해 보세요
              </HybridText>
              <View style={styles.day0EmptyActions}>
                {onOpenRoomSetup ? (
                  <HybridCapsule
                    testID="child-home-open-room-setup"
                    variant="espresso"
                    icon="family"
                    label="가족 방 설정 · 초대 코드"
                    onPress={onOpenRoomSetup}
                  />
                ) : null}
                <HybridCapsule
                  testID="child-home-enter-demo-tour"
                  variant="hanjiPill"
                  icon="book"
                  label="둘러보기 체험"
                  onPress={() => adapter.enterDemoTourMode?.()}
                />
              </View>
            </View>
          ) : (
            <View testID="child-home-reply-meta-wave" style={styles.replyMetaWaveRow}>
              <View testID="child-home-reply-top-row" style={styles.voiceReplyRow}>
                <View style={styles.voiceReplyText}>
                  <HybridText
                    testID="child-home-reply-quote"
                    variant="cardTitle"
                    colorOverride={GHDS_COLORS.hanji.textPrimary}>
                    {replyQuoteText}
                  </HybridText>
                  <HybridText variant="cardMeta">{`엄마 목소리 답장 · ${replyDurationLabel}`}</HybridText>
                </View>
                <HybridCapsule
                  testID="child-home-play-reply"
                  variant="waxMini"
                  icon={playingReply ? 'pause' : 'play'}
                  iconWeight="fill"
                  iconSize={16}
                  label={playingReply ? '멈춤' : '듣기'}
                  onPress={() => {
                    handleTogglePlayReply().catch(() => {});
                  }}
                />
              </View>
              <VoiceWaveformBars
                testID="child-home-reply-waveform"
                active={playingReply}
                barCount={24}
                progressRatio={
                  playingReply ? Math.max(0.16, replyElapsedSec / replyDurationSec) : 0
                }
                maxHeight={14}
                tone="linen"
                reduceMotionOverride={resolvedReduceMotion ?? undefined}
              />
            </View>
          )}
        </HybridToneSurface>

        {/* 주간 가족 요약 카드 (이번 주 사진/목소리/구술 수 + 참여 가족 + 다자녀 합류 초대 배지) */}
        <HybridToneSurface
          testID="child-home-weekly-summary-card"
          padding={GHDS_SPACING.s3}
          gap={GHDS_SPACING.s2}>
          <View style={styles.rowBetween}>
            <HybridText variant="eyebrow">이번 주 우리 가족 요약</HybridText>
            <HybridText variant="cardMeta">{`참여 가족 ${members.length}명`}</HybridText>
          </View>
          <HybridText variant="cardMeta">
            {`사진 ${truthSummary.photoCount}장 · 목소리 ${truthSummary.voiceLetterCount}편 · 일요 구술 ${truthSummary.sundayStoryCount}편 · ${participantNames}`}
          </HybridText>
          {onOpenFamilyMemoryBook ? (
            <HybridCapsule
              testID="child-home-memory-book-btn"
              variant="ghostWax"
              icon="book"
              trailingIcon="next"
              iconSize={16}
              label="가족 추억록 열기"
              onPress={onOpenFamilyMemoryBook}
              style={styles.alignStart}
            />
          ) : null}
        </HybridToneSurface>

        {/* ② 미검수 일요 구술 1줄 리본 */}
        {activeUnreviewedStory ? (
          <HybridToneSurface
            testID="child-home-dialect-section"
            padding={GHDS_SPACING.s2}
            gap={0}
            style={styles.dialectRibbon}>
            <HybridCapsule
              testID="child-home-dialect-toggle"
              variant="ghostWax"
              icon="edit"
              trailingIcon="next"
              iconSize={16}
              label={`엄마 일요일 이야기 ${unreviewedStories.length}편 · 오타 다듬기`}
              onPress={() => {
                if (onOpenSundayInbox) {
                  onOpenSundayInbox(activeUnreviewedStory.week);
                  return;
                }
                setPolishingStory(activeUnreviewedStory);
                setPolishSheetOpen(true);
              }}
              style={styles.alignStart}
            />
          </HybridToneSurface>
        ) : null}

        {/* ③ 오늘 사진 고르기 */}
        <View style={styles.openSection} testID="child-home-picker-card">
          <View style={styles.rowBetween}>
            <HybridText variant="sectionHeading">최근 사진</HybridText>
            <HybridCapsule
              testID="child-home-pick-photo-btn"
              variant="ghost"
              icon="camera"
              iconSize={19}
              label="사진첩 열기"
              onPress={() => {
                handlePickCustomPhoto().catch(() => {});
              }}
            />
          </View>
          {isDay0Empty ? (
            <HybridToneSurface
              testID="child-home-day0-photo-empty"
              tone="pressed"
              padding={GHDS_SPACING.s35}
              gap={GHDS_SPACING.s2}>
              <HybridText variant="cardMeta">
                첫 가족 사진을 기다리고 있어요. 위 사진첩 열기를 눌러 사진을 골라 보세요
              </HybridText>
            </HybridToneSurface>
          ) : (
            <View style={styles.thumbGrid}>
              {recentPhotos.map((item, idx) => {
                const active = !pickedPhotoSource && idx === selectedPhotoIdx;
                return (
                  <StageAPhotoTile
                    key={item.id}
                    testID={`child-home-thumb-${idx}`}
                    source={item.photo}
                    accessibilityLabel={`${item.photoAlt} 선택`}
                    selected={active}
                    compact
                    caption={item.thumbLabel}
                    onPress={() => {
                      setSelectedPhotoIdx(idx);
                      setPickedPhotoSource(null);
                      setMemo(item.caption.replace(/\n/g, ' '));
                      setSentNotice(null);
                      setUploadSealVisible(false);
                    }}
                  />
                );
              })}
            </View>
          )}
        </View>

        {/* ④ 코튼 스쿼클 컴포저(인라인 10초 목소리·사진첩 툴바) & 슬림 주제 칩 + 우측 페이드 */}
        <View style={styles.composeSection} testID="child-home-compose-card">
          <V4MemoComposer
            value={memo}
            onChangeText={setMemo}
            voiceAttached={voiceAttached}
            recordingMemo={recordingMemo}
            onToggleVoice={() => {
              handleToggleVoiceMemo().catch(() => {});
            }}
          />

          <V4TopicChipRail
            testID="child-home-mission-row"
            items={STAGE_A_QUICK_MISSIONS}
            selectedId={selectedMissionId}
            onSelect={handleSelectMission}
          />
        </View>
      </StageAScreen>

      <ChildFamilyInviteSheet
        visible={inviteSheetOpen}
        members={members}
        inviteCode={inviteCode}
        parentTitle={parentTitle}
        onClose={() => setInviteSheetOpen(false)}
        onCopiedInvite={handleInviteCopied}
        onOpenInviteFlow={() => {
          setInviteBannerSeq(seq => seq + 1);
          setInviteBannerVisible(true);
          onInviteFamily?.();
        }}
      />

      <ChildDialectPolishSheet
        visible={polishSheetOpen}
        story={polishingStory ?? activeUnreviewedStory ?? sundayArchive[0] ?? STAGE_A_SUNDAY_ARCHIVE[0]}
        syncAdapter={adapter}
        onClose={() => {
          setPolishSheetOpen(false);
          setPolishingStory(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {flex: 1, backgroundColor: GHDS_COLORS.hanji.bgPrimary},
  tierHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
    minHeight: GHDS_SPACING.touchChildMin,
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
  },
  openSection: {gap: GHDS_SPACING.s2},
  presenceTop: {gap: GHDS_SPACING.s1},
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  voiceReplyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  voiceReplyText: {flex: 1, gap: 3},
  replyMetaWaveRow: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 6,
  },
  dialectRibbon: {
    borderRadius: GHDS_RADIUS.tile,
    paddingVertical: GHDS_SPACING.s1,
    paddingHorizontal: GHDS_SPACING.s2,
  },
  alignStart: {alignSelf: 'flex-start'},
  thumbGrid: {flexDirection: 'row', gap: GHDS_SPACING.s2},
  composeSection: {gap: GHDS_SPACING.s2},
  stickyFooterShell: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
  ctaWrap: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    paddingHorizontal: GHDS_SPACING.screenPadX,
    paddingTop: GHDS_SPACING.s3,
    paddingBottom: 22,
    gap: GHDS_SPACING.s2,
  },
  uploadConfirmFlat: {gap: GHDS_SPACING.s3},
  switchParentHighlight: {gap: GHDS_SPACING.s2},
  outboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  day0EmptyBox: {
    gap: GHDS_SPACING.s3,
  },
  day0EmptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
});
