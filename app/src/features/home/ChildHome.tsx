import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View, type ImageSourcePropType} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {
  STAGE_A_FAMILY_RELAY,
  STAGE_A_LIVING_FRAME_ENTRIES,
  STAGE_A_QUICK_MISSIONS,
  STAGE_A_SUNDAY_ARCHIVE,
} from '../../data/stageADemoData';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {copyText} from '../../ui/clipboard';
import {buildChildInviteShareMessage} from '../../shared/inviteCodeFlow';
import {
  cancelStageARecording,
  createSafeStageAPlayer,
  pickStageAFamilyPhoto,
  playStageAVoice,
  releaseStageAVoice,
  startStageARecording,
  stopStageARecording,
  stopStageAVoice,
} from '../../shared/stageAMedia';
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
import {useResolvedReduceMotion} from '../../ui/motion';
import {
  StageAInput,
  StageAPhoto,
  StageAPhotoTile,
  StageAScreen,
  StageATabBar,
  StageAText,
  StageAWaveform,
  type StageAIconName,
} from '../../ui/stageA/Primitives';
import {ChildDialectPolishSheet} from './ChildDialectPolishSheet';
import {WarmSealCelebrationBanner} from '../../ui/tactile/WarmSealCelebrationBanner';

export type ChildTabKey = 'send' | 'album' | 'print';
export type ChildPresenceState = 'active' | 'quiet_48h';

export const CHILD_STAGE_A_TABS: readonly {key: ChildTabKey; label: string; icon: StageAIconName}[] = [
  {key: 'send', label: '보내기', icon: 'send'},
  {key: 'album', label: '가족 앨범', icon: 'users'},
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
  readonly onOpenSettings?: () => void;
  readonly onSwitchToParent?: () => void;
}

let childLetterSubmitSeq = 0;

/**
 * 자녀 6단 경량 홈 & 멀티-가족 릴레이 — Gate 0 Option B 킨포크 코튼 한지 전면 통일.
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
  onOpenSettings,
  onSwitchToParent,
}: ChildHomeProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const resolvedReduceMotion = useResolvedReduceMotion();
  const [playingReply, setPlayingReply] = useState(false);
  const [polishSheetOpen, setPolishSheetOpen] = useState(initialEditorOpen);
  const [transcriptSaved, setTranscriptSaved] = useState(false);
  const [outboxQueuedCount, setOutboxQueuedCount] = useState(
    () => adapter.getOutboxEntries().filter(e => e.state === 'queued').length,
  );
  const [parentSentHeart, setParentSentHeart] = useState(
    () => adapter.getSnapshot().presenceEvents[0]?.eventType === 'sent_heart',
  );

  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [pickedPhotoSource, setPickedPhotoSource] = useState<ImageSourcePropType | null>(null);
  const [selectedMissionId, setSelectedMissionId] = useState<string>('one_year_ago');
  const [memo, setMemo] = useState('서촌 돌담길 걸으며 찍은 사진 올려요');
  const [voiceAttached, setVoiceAttached] = useState(true);
  const [recordedVoiceUri, setRecordedVoiceUri] = useState<string | undefined>(undefined);
  const [recordedVoiceSec, setRecordedVoiceSec] = useState<number>(15);
  const [recordingMemo, setRecordingMemo] = useState(false);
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
    setOutboxQueuedCount(initialSnap.outbox.filter(e => e.state === 'queued').length);
    setParentSentHeart(initialSnap.presenceEvents[0]?.eventType === 'sent_heart');
    const unsub = adapter.subscribe(snap => {
      setOutboxQueuedCount(snap.outbox.filter(e => e.state === 'queued').length);
      setParentSentHeart(snap.presenceEvents[0]?.eventType === 'sent_heart');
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
  const activePhotoSource = pickedPhotoSource ?? chosenEntry.photo;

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
    const picked = await pickStageAFamilyPhoto();
    if (picked) {
      setPickedPhotoSource({uri: picked.uri});
      setSentNotice(null);
      setUploadSealVisible(false);
      return;
    }
    const nextIdx = (selectedPhotoIdx + 1) % recentPhotos.length;
    setSelectedPhotoIdx(nextIdx);
    setPickedPhotoSource(null);
    setMemo(recentPhotos[nextIdx].caption.replace(/\n/g, ' '));
    setSentNotice('가족 사진첩에서 다음 사진을 골랐어요');
    setUploadSealVisible(false);
  };

  const handleTogglePlayReply = async () => {
    if (playingReply) {
      await stopStageAVoice(playerRef.current);
      setPlayingReply(false);
      return;
    }
    setPlayingReply(true);
    await playStageAVoice(playerRef.current, chosenEntry.voiceUri, 11, 1.0);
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
    const res = await startStageARecording(15_000);
    if (res.mode === 'native') {
      setRecordingMemo(true);
    } else {
      setVoiceAttached(true);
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
        familyId: 'family-gahwa-1',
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
        setSentNotice('오프라인 대기열에 안전하게 담겼어요. 연결되면 엄마 액자에 바로 올라가요');
        setUploadSealSeq(seq => seq + 1);
        setUploadSealVisible(true);
        return;
      }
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

  const handleInvite = () => {
    let copied = false;
    if (inviteCode) {
      const shareText = buildChildInviteShareMessage({
        code: inviteCode,
        parentTitle,
      });
      if (shareText && copyText(shareText)) {
        copied = true;
        setInviteCopied(true);
        if (inviteTimerRef.current) {
          clearTimeout(inviteTimerRef.current);
        }
        inviteTimerRef.current = setTimeout(() => {
          setInviteCopied(false);
          inviteTimerRef.current = null;
        }, GHDS_DURATIONS.copyFeedbackMs);
      }
    }
    if (!inviteCode || copied) {
      setInviteBannerSeq(seq => seq + 1);
      setInviteBannerVisible(true);
    }
    onInviteFamily?.();
  };

  const header = (
    <View style={styles.tierHeader} testID="child-home-header">
      <View>
        <HybridText variant="sectionHeading" accessibilityRole="header">
          가화만사성
        </HybridText>
        <HybridText variant="b1BrandSub">오늘의 가족 소식 보내기</HybridText>
      </View>
      <View style={styles.headerActions}>
        <HybridCapsule
          testID="child-home-invite-btn"
          variant="pill"
          label={inviteCopied ? '초대 링크 복사됨' : '가족 4/8명 · 초대 +'}
          onPress={handleInvite}
        />
        {onOpenSettings ? (
          <HybridCapsule
            testID="child-home-settings-btn"
            variant="ghost"
            icon="settings"
            label="설정"
            accessibilityLabel="설정"
            onPress={onOpenSettings}
          />
        ) : null}
      </View>
    </View>
  );

  const footer = showStandaloneTabs ? (
    <StageATabBar
      testID="child-home-tab-bar"
      tabs={CHILD_STAGE_A_TABS}
      activeKey="send"
      onSelect={key => onSelectTab?.(key as ChildTabKey)}
    />
  ) : undefined;

  return (
    <View style={styles.flexOne}>
      <StageAScreen
        testID="child-home-screen"
        header={header}
        footer={footer}
        contentPadding={20}
        gap={16}>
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
        {/* ② 엄마 목소리 답장 + 정직 소식 사실 + 10초 오타 다듬기 + 가족 릴레이 */}
        <HybridToneSurface testID="child-home-presence-card" padding={14} gap={10}>
          <View style={styles.presenceTop}>
            <View style={styles.rowBetween}>
              <HybridText variant="eyebrow">엄마 액자 소식</HybridText>
              <HybridText testID="child-home-outbox-status" variant="cardMeta">
                {outboxQueuedCount > 0 ? `전송 대기 ${outboxQueuedCount}건` : '가족 액자 동기화 완료'}
              </HybridText>
            </View>
            <HybridText testID="child-home-presence-fact" variant="cardTitle">
              {presenceState === 'quiet_48h'
                ? '최근 액자 확인 2일 전 · 외출 중이시거나 충전 전에는 소식이 잠시 쉬어요'
                : parentSentHeart
                  ? '방금 전 · 엄마가 사진에 따뜻한 마음을 보내셨어요'
                  : '오늘 오전 9:12 · 엄마가 서촌 돌담길 사진을 2번 보셨어요'}
            </HybridText>
          </View>

          <HybridHairline />

          <View style={styles.voiceReplyRow}>
            <View style={styles.voiceReplyText}>
              <HybridText variant="eyebrow">엄마 목소리 답장 · 0:11</HybridText>
              <HybridText variant="cardBody" colorOverride={GHDS_COLORS.hanji.textPrimary}>
                서준이 많이 컸구나. 잘 봤다, 고맙다
              </HybridText>
            </View>
            <HybridCapsule
              testID="child-home-play-reply"
              variant="waxMini"
              icon={playingReply ? 'pause' : 'wave'}
              iconSize={19}
              label={playingReply ? '멈춤' : '듣기'}
              onPress={() => {
                handleTogglePlayReply().catch(() => {});
              }}
            />
          </View>

          {playingReply ? <StageAWaveform active tone="pine" /> : null}
        </HybridToneSurface>

        {/* 가족 릴레이 & 10초 오타 다듬기 컴팩트 스트립 */}
        <View style={styles.compactMetaStrip}>
          <View style={styles.relayRow} testID="child-home-family-relay">
            {STAGE_A_FAMILY_RELAY.map(member => (
              <View key={member.id} style={styles.relayChip}>
                <HybridText
                  variant={member.isNextTurn ? 'eyebrow' : 'cardMeta'}
                  colorOverride={
                    member.isNextTurn
                      ? GHDS_COLORS.hanji.textAccent
                      : GHDS_COLORS.hanji.textSecondary
                  }>
                  {`${member.name} ${member.statusText}`}
                </HybridText>
              </View>
            ))}
          </View>

          <HybridToneSurface
            testID="child-home-dialect-section"
            padding={12}
            gap={4}
            style={styles.dialectRow}>
            <HybridText variant="cardMeta">
              {transcriptSaved
                ? '일요일 이야기 1주 · 원고 다듬기 완료'
                : '일요일 이야기 1주 · 10초 원고 확인'}
            </HybridText>
            <HybridCapsule
              testID="child-home-dialect-toggle"
              variant="ghostWax"
              icon="edit"
              iconSize={19}
              label="엄마 목소리 들으며 오타 다듬기"
              onPress={() => setPolishSheetOpen(true)}
              style={styles.alignStart}
            />
          </HybridToneSurface>
        </View>

        {/* ③ 최근 사진 3장 1탭 피커 + 바로 보내는 소식 4종 */}
        <View style={styles.openSection} testID="child-home-picker-card">
          <View style={styles.rowBetween}>
            <HybridText variant="sectionHeading">최근 사진 1탭 고르기</HybridText>
            <HybridCapsule
              testID="child-home-pick-photo-btn"
              variant="ghost"
              icon="camera"
              iconSize={19}
              label="사진첩"
              onPress={() => {
                handlePickCustomPhoto().catch(() => {});
              }}
            />
          </View>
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

          <HybridText variant="eyebrow">바로 보내는 소식</HybridText>
          <View style={styles.missionGrid}>
            {STAGE_A_QUICK_MISSIONS.map(m => (
              <HybridCapsule
                key={m.id}
                testID={`child-home-mission-${m.id}`}
                variant={selectedMissionId === m.id ? 'waxMini' : 'pill'}
                selected={selectedMissionId === m.id}
                label={m.title}
                onPress={() => handleSelectMission(m.id)}
                style={styles.missionCell}
              />
            ))}
          </View>
        </View>

        {/* ④ 선택 사진 + 통합 1줄 메모·음성 바 */}
        <HybridToneSurface testID="child-home-compose-card" padding={18} gap={12}>
          <View style={styles.selectedPreviewRow}>
            <View style={styles.selectedThumbWrap}>
              <StageAPhoto
                source={activePhotoSource}
                aspectRatio={1}
                radius={GHDS_RADIUS.sheet}
                accessibilityLabel={chosenEntry.photoAlt}
              />
            </View>
            <View style={styles.composeMeta}>
              <HybridText variant="cardTitle">엄마 액자에 올릴 한 줄</HybridText>
              <HybridText variant="cardMeta">
                {recordingMemo
                  ? '15초 목소리를 녹음하고 있어요'
                  : voiceAttached
                    ? '15초 목소리 함께 담김 (큰글씨 자막 자동 변환)'
                    : '글 메모만 보내기'}
              </HybridText>
            </View>
          </View>

          <StageAInput
            testID="child-home-memo-input"
            value={memo}
            onChangeText={setMemo}
            flat
            accessibilityLabel="엄마 액자 한 줄 메모"
          />

          <HybridCapsule
            testID="child-home-voice-toggle"
            variant={voiceAttached ? 'ghostWax' : 'ghost'}
            icon="mic"
            iconSize={20}
            selected={voiceAttached}
            label={
              recordingMemo
                ? '목소리 녹음 마침'
                : voiceAttached
                  ? '15초 목소리 함께 보내기 켜짐'
                  : '15초 목소리 함께 담기'
            }
            onPress={() => {
              handleToggleVoiceMemo().catch(() => {});
            }}
            style={styles.alignStart}
          />
        </HybridToneSurface>

        {/* ⑤ 단일 채움 조각형 CTA (58px) + 따뜻한 한지 인장 확인 리본 및 1탭 부모님 액자 안내 */}
        <View style={styles.ctaWrap}>
          <HybridCapsule
            testID="child-home-submit-btn"
            variant="espresso"
            icon="send"
            label="엄마 액자에 올리기"
            onPress={() => {
              handleUploadToFrame().catch(() => {});
            }}
          />
          {uploadSealVisible ? (
            <HybridToneSurface
              testID="child-home-upload-confirmation"
              padding={GHDS_SPACING.s35}
              gap={GHDS_SPACING.s3}>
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
                    label="부모님 액자 화면으로 바꾸기"
                    onPress={onSwitchToParent}
                  />
                </View>
              ) : null}
            </HybridToneSurface>
          ) : (
            <>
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
                <HybridCapsule
                  testID="child-home-switch-parent-btn"
                  variant="ghost"
                  icon="book"
                  label="부모님 액자 화면으로 바꾸기"
                  onPress={onSwitchToParent}
                />
              ) : null}
            </>
          )}
        </View>
      </StageAScreen>

      <ChildDialectPolishSheet
        visible={polishSheetOpen}
        story={STAGE_A_SUNDAY_ARCHIVE[0]}
        syncAdapter={adapter}
        onClose={() => setPolishSheetOpen(false)}
        onSaved={() => {
          setTranscriptSaved(true);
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  openSection: {gap: 12},
  presenceTop: {gap: 5},
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  voiceReplyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  voiceReplyText: {flex: 1, gap: 2},
  compactMetaStrip: {gap: 8},
  dialectRow: {gap: 2},
  alignStart: {alignSelf: 'flex-start'},
  relayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  relayChip: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: GHDS_SPACING.s1,
  },
  thumbGrid: {flexDirection: 'row', gap: 8},
  missionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  missionCell: {
    width: '48%',
    flexGrow: 0,
  },
  selectedPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  selectedThumbWrap: {width: 56, minHeight: 56},
  composeMeta: {flex: 1, gap: 2},
  ctaWrap: {gap: 10, paddingTop: 2},
  switchParentHighlight: {gap: GHDS_SPACING.s2},
});
