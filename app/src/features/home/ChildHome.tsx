import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View, type ImageSourcePropType} from 'react-native';
import type {VoicePlayer} from '../../audio/voicePlayer';
import {
  STAGE_A_FAMILY_RELAY,
  STAGE_A_LIVING_FRAME_ENTRIES,
  STAGE_A_QUICK_MISSIONS,
  STAGE_A_SUNDAY_ARCHIVE,
} from '../../data/stageADemoData';
import {SUNDAY_LIFE_QUESTIONS_52} from '../../data/sundayLifeQuestions52';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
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
  StageAButton,
  StageACard,
  StageADivider,
  StageAIcon,
  StageAInput,
  StageAPhoto,
  StageAPhotoTile,
  StageAScreen,
  StageATabBar,
  StageAText,
  StageATouchChip,
  StageAWaveform,
  type StageAIconName,
} from '../../ui/stageA/Primitives';
import {stageAColors, stageARadii} from '../../ui/stageA/stageATokens';
import {ChildDialectPolishSheet} from './ChildDialectPolishSheet';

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
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onSelectTab?: (tab: ChildTabKey) => void;
  readonly onInviteFamily?: () => void;
  readonly onOpenSettings?: () => void;
}

/**
 * 자녀 보내기 탭 (v2 에디토리얼 밀도 · 3초 퀵 미션 · 이번 주 일요일 인생 질문 1탭 프롬프트 연계).
 * ① 헤더(가화만사성 · 가족 4/8명 · 초대 + · 설정)
 * ② 도착 확인 안심 배지 + 엄마 목소리 답장 + 10초 오타 다듬기 + 8명 가족 릴레이
 * ③ 최근 사진 3장 1탭 피커 + 바로 보내는 안부 4종 + 이번 주 일요일 인생 질문 1탭 연계
 * ④ 선택 사진 + 통합 1줄 메모·음성 바
 * ⑤ 단일 채움 CTA(엄마 액자에 올리기)
 * ⑥ 하단 3탭(보내기 · 가족 앨범 · 종이 소식지)
 */
export function ChildHome({
  presenceState = 'active',
  initialEditorOpen = false,
  showStandaloneTabs = false,
  syncAdapter,
  onSelectTab,
  onInviteFamily,
  onOpenSettings,
}: ChildHomeProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [playingReply, setPlayingReply] = useState(false);
  const [polishSheetOpen, setPolishSheetOpen] = useState(initialEditorOpen);
  const [transcriptSaved, setTranscriptSaved] = useState(false);
  const [sundayPromptApplied, setSundayPromptApplied] = useState(false);
  const [outboxQueuedCount, setOutboxQueuedCount] = useState(
    () => adapter.getOutboxEntries().filter(e => e.state === 'queued').length,
  );
  const submitSeqRef = useRef(0);

  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [pickedPhotoSource, setPickedPhotoSource] = useState<ImageSourcePropType | null>(null);
  const [selectedMissionId, setSelectedMissionId] = useState<string>('one_year_ago');
  const [memo, setMemo] = useState('은행나무 공원에서 서준이가 낙엽을 주웠어요');
  const [voiceAttached, setVoiceAttached] = useState(true);
  const [recordingMemo, setRecordingMemo] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const playerRef = useRef<VoicePlayer | null>(null);

  useEffect(() => {
    playerRef.current = createSafeStageAPlayer();
    const unsub = adapter.subscribe(snap => {
      setOutboxQueuedCount(snap.outbox.filter(e => e.state === 'queued').length);
    });
    return () => {
      unsub();
      cancelStageARecording().catch(() => {});
      releaseStageAVoice(playerRef.current).catch(() => {});
      playerRef.current = null;
    };
  }, [adapter]);

  const recentPhotos = STAGE_A_LIVING_FRAME_ENTRIES.slice(0, 3);
  const chosenEntry = recentPhotos[selectedPhotoIdx] ?? recentPhotos[0];
  const activePhotoSource = pickedPhotoSource ?? chosenEntry.photo;
  const activeMission = STAGE_A_QUICK_MISSIONS.find(m => m.id === selectedMissionId) ?? STAGE_A_QUICK_MISSIONS[0];
  const thisWeekSunday = SUNDAY_LIFE_QUESTIONS_52[0];

  const handleSelectMission = (missionId: string) => {
    const found = STAGE_A_QUICK_MISSIONS.find(m => m.id === missionId);
    if (!found) {
      return;
    }
    setSelectedMissionId(found.id);
    setSelectedPhotoIdx(found.photoIndex);
    setPickedPhotoSource(null);
    setMemo(found.defaultMemo);
    setSundayPromptApplied(false);
    setSentNotice(null);
  };

  const handleApplySundayPrompt = () => {
    setMemo(`엄마, "${thisWeekSunday.parentQuestion}" 이번 일요일에 꼭 들려주세요`);
    setSundayPromptApplied(true);
    setSentNotice(null);
  };

  const handlePickCustomPhoto = async () => {
    const picked = await pickStageAFamilyPhoto();
    if (picked) {
      setPickedPhotoSource({uri: picked.uri});
      setSentNotice(null);
    }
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
      await stopStageARecording();
      setRecordingMemo(false);
      setVoiceAttached(true);
      return;
    }
    if (voiceAttached) {
      setVoiceAttached(false);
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
    submitSeqRef.current += 1;
    const key = `child-letter-${selectedPhotoIdx}-${submitSeqRef.current}`;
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
      caption: memo.trim() || chosenEntry.caption,
      hasVoice: voiceAttached,
      voiceDurationSec: voiceAttached ? 15 : undefined,
      localPhotoUri,
    });
    if (res.status === 'queued') {
      setSentNotice('오프라인 대기열에 안전하게 담겼어요. 연결되면 엄마 액자에 바로 올라가요');
      return;
    }
    setSentNotice(
      voiceAttached
        ? '엄마 거실 액자에 사진과 15초 목소리를 올렸어요'
        : '엄마 거실 액자에 사진과 한 줄 메모를 올렸어요',
    );
  };

  const handleInvite = () => {
    setInviteCopied(true);
    onInviteFamily?.();
  };

  const header = (
    <View style={styles.tierHeader} testID="child-home-header">
      <StageAText role="childBrand" tone="walnut" accessibilityRole="header">
        가화만사성
      </StageAText>
      <View style={styles.headerActions}>
        <StageAButton
          testID="child-home-invite-btn"
          label={inviteCopied ? '초대 링크 복사됨' : '가족 4/8명 · 초대 +'}
          variant="sage"
          minHeight={44}
          elder={false}
          onPress={handleInvite}
          style={styles.headerBtn}
        />
        {onOpenSettings ? (
          <StageAButton
            testID="child-home-settings-btn"
            label="설정"
            variant="paper"
            minHeight={44}
            elder={false}
            onPress={onOpenSettings}
            style={styles.settingsBtn}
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
        contentPadding={18}
        gap={14}>
        {/* ② 도착 확인 상태 + 엄마 목소리 답장 + 10초 오타 다듬기 + 가족 릴레이 */}
        <StageACard tone="white" padding={18} gap={14} testID="child-home-presence-card">
          <View style={styles.presenceTop}>
            <View style={styles.rowBetween}>
              <View style={styles.arrivalBadge} testID="child-home-arrival-badge">
                <StageAIcon name="check" size={16} color={stageAColors.pine} />
                <StageAText role="childMeta" tone="pine">
                  {presenceState === 'quiet_48h' ? '최근 확인 2일 전' : '도착 확인 · 엄마 액자'}
                </StageAText>
              </View>
              <StageAText role="childMeta" tone="muted" testID="child-home-outbox-status">
                {outboxQueuedCount > 0 ? `전송 대기 ${outboxQueuedCount}건` : '가족 액자 동기화 완료'}
              </StageAText>
            </View>
            <StageAText role="childBody" tone="primary" testID="child-home-presence-fact">
              {presenceState === 'quiet_48h'
                ? '최근 액자 확인 2일 전 · 외출 중이시거나 충전 전에는 소식이 잠시 쉬어요'
                : '오늘 오전 9:12 · 엄마가 은행나무 공원 사진을 2번 보셨어요'}
            </StageAText>
          </View>

          <View style={styles.voiceReplyRow}>
            <View style={styles.voiceReplyText}>
              <StageAText role="childMeta" tone="pine">
                엄마 목소리 답장 · 0:11
              </StageAText>
              <StageAText role="childBody" tone="primary">
                서준이 많이 컸구나. 잘 봤다, 고맙다
              </StageAText>
            </View>
            <StageAButton
              testID="child-home-play-reply"
              label={playingReply ? '멈춤' : '듣기'}
              icon={playingReply ? 'pause' : 'volume'}
              variant="pine"
              minHeight={44}
              elder={false}
              onPress={() => {
                handleTogglePlayReply().catch(() => {});
              }}
              style={styles.compactBtn}
            />
          </View>

          {playingReply ? <StageAWaveform active tone="pine" /> : null}

          <StageADivider />

          <View style={styles.dialectBox} testID="child-home-dialect-section">
            <View style={styles.rowBetween}>
              <StageAText role="childMeta" tone="walnut">
                {transcriptSaved
                  ? '일요일 이야기 1주 · 원고 다듬기 완료'
                  : '일요일 이야기 1주 · 10초 원고 확인'}
              </StageAText>
              <StageAButton
                testID="child-home-dialect-toggle"
                label="엄마 목소리 들으며 오타 다듬기"
                icon="edit"
                variant="sage"
                minHeight={44}
                elder={false}
                onPress={() => setPolishSheetOpen(true)}
                style={styles.smallInlineBtn}
              />
            </View>
          </View>

          <StageADivider />

          <View style={styles.relayRow} testID="child-home-family-relay">
            {STAGE_A_FAMILY_RELAY.map(member => (
              <View
                key={member.id}
                style={[styles.relayPill, member.isNextTurn ? styles.relayPillActive : null]}>
                <StageAText role="childMeta" tone={member.isNextTurn ? 'pine' : 'primary'}>
                  {`${member.name} · ${member.statusText}`}
                </StageAText>
              </View>
            ))}
          </View>
        </StageACard>

        {/* 이번 주 일요일 인생 질문 1탭 프롬프트 연계 */}
        <StageACard tone="walnutSoft" padding={16} gap={10} testID="child-home-sunday-prompt">
          <View style={styles.rowBetween}>
            <StageAText role="childMeta" tone="walnut">
              {`이번 주 일요일 인생 질문 · ${thisWeekSunday.week}주차`}
            </StageAText>
            <StageAText role="childMeta" tone="walnut">
              1탭 안부 연계
            </StageAText>
          </View>
          <StageAText role="childHeading" tone="primary" serif>
            {thisWeekSunday.parentQuestion}
          </StageAText>
          <StageAText role="childMeta" tone="muted">
            {`이야기 실마리: ${thisWeekSunday.hint}`}
          </StageAText>
          <StageAButton
            testID="child-home-sunday-prompt-btn"
            label={sundayPromptApplied ? '이번 주 질문 메모에 담김' : '이 질문으로 안부 메모 채우기'}
            icon={sundayPromptApplied ? 'check' : 'book'}
            variant={sundayPromptApplied ? 'pine' : 'paper'}
            selected={sundayPromptApplied}
            minHeight={46}
            elder={false}
            onPress={handleApplySundayPrompt}
          />
        </StageACard>

        {/* ③ 최근 사진 3장 1탭 피커 + 3초 퀵 미션 4종 */}
        <StageACard tone="white" padding={16} gap={12} testID="child-home-picker-card">
          <View style={styles.rowBetween}>
            <StageAText role="childTitle" tone="primary">
              최근 사진 1탭 고르기
            </StageAText>
            <StageAButton
              testID="child-home-pick-photo-btn"
              label="사진첩에서 고르기"
              icon="camera"
              variant="paper"
              minHeight={44}
              elder={false}
              onPress={() => {
                handlePickCustomPhoto().catch(() => {});
              }}
              style={styles.smallInlineBtn}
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
                    setMemo(item.caption);
                    setSundayPromptApplied(false);
                    setSentNotice(null);
                  }}
                />
              );
            })}
          </View>

          <View style={styles.missionHeader}>
            <StageAText role="childMeta" tone="walnut">
              바로 보내는 안부
            </StageAText>
            <StageAText role="childMeta" tone="muted">
              {activeMission.subtitle}
            </StageAText>
          </View>
          <View style={styles.missionGrid}>
            {STAGE_A_QUICK_MISSIONS.map(m => (
              <StageATouchChip
                key={m.id}
                testID={`child-home-mission-${m.id}`}
                label={m.title}
                selected={selectedMissionId === m.id}
                minHeight={44}
                onPress={() => handleSelectMission(m.id)}
                style={styles.missionCell}
              />
            ))}
          </View>
        </StageACard>

        {/* ④ 선택 사진 + 통합 1줄 메모·음성 바 */}
        <StageACard tone="paper" padding={16} gap={12} testID="child-home-compose-card">
          <View style={styles.selectedPreviewRow}>
            <View style={styles.selectedThumbWrap}>
              <StageAPhoto
                source={activePhotoSource}
                aspectRatio={1}
                radius={10}
                accessibilityLabel={chosenEntry.photoAlt}
              />
            </View>
            <View style={styles.composeMeta}>
              <StageAText role="childTitle" tone="primary">
                엄마 액자에 올릴 한 줄
              </StageAText>
              <StageAText role="childMeta" tone="muted">
                {recordingMemo
                  ? '15초 목소리를 녹음하고 있어요'
                  : voiceAttached
                    ? '15초 목소리 함께 담김 (큰글씨 자막 자동 변환)'
                    : '글 메모만 보내기'}
              </StageAText>
            </View>
          </View>

          <StageAInput
            testID="child-home-memo-input"
            value={memo}
            onChangeText={setMemo}
            accessibilityLabel="엄마 액자 한 줄 메모"
          />

          <View style={styles.voiceAttachRow}>
            <StageAButton
              testID="child-home-voice-toggle"
              label={
                recordingMemo
                  ? '목소리 녹음 마침'
                  : voiceAttached
                    ? '15초 목소리 함께 보내기 켜짐'
                    : '15초 목소리 함께 담기'
              }
              icon={recordingMemo ? 'check' : 'mic'}
              variant={recordingMemo ? 'record' : 'sage'}
              selected={voiceAttached}
              minHeight={46}
              elder={false}
              onPress={() => {
                handleToggleVoiceMemo().catch(() => {});
              }}
              style={styles.flexOne}
            />
          </View>
        </StageACard>

        {/* ⑤ 단일 채움 CTA */}
        <View style={styles.ctaWrap}>
          <StageAButton
            testID="child-home-submit-btn"
            label="엄마 액자에 올리기"
            icon="send"
            variant="pine"
            minHeight={56}
            elder={false}
            onPress={() => {
              handleUploadToFrame().catch(() => {});
            }}
          />
          {sentNotice ? (
            <StageAText role="childMeta" tone="pine" align="center" testID="child-home-sent-notice">
              {sentNotice}
            </StageAText>
          ) : null}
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
  tierHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 8,
    rowGap: 8,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerBtn: {paddingHorizontal: 12},
  settingsBtn: {paddingHorizontal: 12},
  presenceTop: {gap: 8},
  arrivalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: stageAColors.sage,
    borderWidth: 1,
    borderColor: stageAColors.sageBorder,
  },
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
    backgroundColor: stageAColors.sage,
    borderRadius: stageARadii.pill,
    padding: 12,
  },
  voiceReplyText: {flex: 1, gap: 2},
  compactBtn: {paddingHorizontal: 14},
  smallInlineBtn: {paddingHorizontal: 12},
  dialectBox: {gap: 8},
  relayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  relayPill: {
    backgroundColor: stageAColors.paperSoft,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  relayPillActive: {
    backgroundColor: stageAColors.sage,
    borderWidth: 1,
    borderColor: stageAColors.pine,
  },
  thumbGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  missionHeader: {gap: 2},
  missionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  missionCell: {
    width: '47.5%',
    flexGrow: 1,
  },
  selectedPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  selectedThumbWrap: {width: 56, minHeight: 56},
  composeMeta: {flex: 1, gap: 2},
  voiceAttachRow: {flexDirection: 'row'},
  flexOne: {flex: 1},
  ctaWrap: {gap: 8, paddingTop: 2},
});
