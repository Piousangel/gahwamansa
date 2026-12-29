import React, {useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import type {SundayInterviewArchiveItem} from '../../data/stageADemoData';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {PERMANENT_FAMILY_PROMISES} from '../../shared/familyPromises';
import {
  StageAButton,
  StageACard,
  StageADivider,
  StageAIcon,
  StageAPhoto,
  StageAProgressBar,
  StageAScreen,
  StageATabBar,
  StageAText,
} from '../../ui/stageA/Primitives';
import {stageAColors} from '../../ui/stageA/stageATokens';
import {ChildDialectPolishSheet} from './ChildDialectPolishSheet';
import {ChildDigitalPassSheet} from './ChildDigitalPassSheet';
import {CHILD_STAGE_A_TABS, type ChildTabKey} from './ChildHome';

export interface ChildAlbumScreenProps {
  readonly showStandaloneTabs?: boolean;
  readonly initialPassOpen?: boolean;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onSelectTab?: (tab: ChildTabKey) => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenTerms?: () => void;
  readonly onOpenPrivacy?: () => void;
}

/**
 * 가족 앨범 탭 (v2 월별 연대기 리듬 · 52주 구술 아카이브 · 사투리 10초 교정 배지 직관화).
 * - 최대 8명 무료 멀티-가족 연대기 타임라인 + 일요일 인생 이야기 아카이브(실시간 교정 동기화).
 * - 하단 단독으로 순수 디지털 가화 가족 패스(Apple 3.1.1 IAP) 연결. 실물 출판·우편 배송 언급 0건.
 */
export function ChildAlbumScreen({
  showStandaloneTabs = false,
  initialPassOpen = false,
  syncAdapter,
  onSelectTab,
  onOpenSettings,
  onOpenTerms,
  onOpenPrivacy,
}: ChildAlbumScreenProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [snapshot, setSnapshot] = useState(() => adapter.getSnapshot());
  const [passOpen, setPassOpen] = useState(initialPassOpen);
  const [editingStory, setEditingStory] = useState<SundayInterviewArchiveItem | null>(null);

  useEffect(() => {
    setSnapshot(adapter.getSnapshot());
    return adapter.subscribe(setSnapshot);
  }, [adapter]);

  const header = (
    <View style={styles.headerRow}>
      <View style={styles.headerTitleCol}>
        <StageAText role="childHeading" tone="walnut" accessibilityRole="header">
          우리 가족 앨범
        </StageAText>
        <StageAText role="childMeta" tone="pine">
          최대 8명 평생 무료 · 가족 전용 공간
        </StageAText>
      </View>
      {onOpenSettings ? (
        <StageAButton
          testID="child-album-settings-btn"
          label="설정"
          variant="paper"
          minHeight={44}
          elder={false}
          onPress={onOpenSettings}
          style={styles.settingsBtn}
        />
      ) : null}
    </View>
  );

  const footer = showStandaloneTabs ? (
    <StageATabBar
      testID="child-album-tab-bar"
      tabs={CHILD_STAGE_A_TABS}
      activeKey="album"
      onSelect={key => onSelectTab?.(key as ChildTabKey)}
    />
  ) : undefined;

  return (
    <View style={styles.flexOne}>
      <StageAScreen testID="child-album-screen" header={header} footer={footer} contentPadding={18} gap={16}>
        <StageADivider />

        {/* 월별 연대기 헤더 (FamilyAlbum 영감 시간 리듬) */}
        <StageACard tone="paper" padding={16} gap={6} testID="child-album-chronicle-header">
          <StageAText role="childHeading" tone="primary" serif>
            {`2026년 12월 · 가족 이야기 ${snapshot.letters.length}편`}
          </StageAText>
          <StageAText role="childMeta" tone="muted">
            온 가족이 보낸 사진과 목소리가 한 달 연대기로 차곡차곡 모여요
          </StageAText>
        </StageACard>

        {snapshot.letters.map(item => (
          <StageACard key={item.id} tone="white" padding={16} gap={12}>
            <View style={styles.cardMetaRow}>
              <StageAText role="childMeta" tone="pine">
                {`${item.senderRoleLabel} ${item.senderName} · ${item.dateLabel}`}
              </StageAText>
              {item.voiceDurationSec > 0 ? (
                <View style={styles.voiceBadge}>
                  <StageAIcon name="volume" size={14} color={stageAColors.pine} />
                  <StageAText role="childMeta" tone="pine">
                    {`목소리 ${item.voiceDurationSec}초`}
                  </StageAText>
                </View>
              ) : null}
            </View>
            <StageAPhoto source={item.photo} aspectRatio={16 / 10} accessibilityLabel={item.photoAlt} />
            <StageAText role="childBody" tone="primary">
              {item.caption}
            </StageAText>
          </StageACard>
        ))}

        <StageADivider />

        {/* 일요일 52주 구술 아카이브 강조 + 10초 교정 배지 직관화 */}
        <StageACard tone="walnutSoft" padding={16} gap={10} testID="child-album-sunday-section">
          <View style={styles.cardMetaRow}>
            <StageAText role="childHeading" tone="walnut" serif>
              엄마 일요일 52주 인생 기록
            </StageAText>
            <StageAText role="childMeta" tone="walnut">
              {`${snapshot.sundayArchive.length} / 52주 모임`}
            </StageAText>
          </View>
          <StageAProgressBar current={snapshot.sundayArchive.length} total={52} />
          <StageAText role="childMeta" tone="muted">
            사투리나 옛 어휘를 10초만 다듬어 두면 온 가족이 오래 또렷하게 읽어요
          </StageAText>
        </StageACard>

        {snapshot.sundayArchive.map(story => (
          <StageACard key={story.week} tone="white" padding={16} gap={10} testID={`child-album-sunday-${story.week}`}>
            <View style={styles.cardMetaRow}>
              <StageAText role="childMeta" tone="pine">
                {`${story.chapterTitle} · ${story.recordedDate} · ${story.durationLabel}`}
              </StageAText>
              <View
                testID={`child-album-polish-badge-${story.week}`}
                style={[
                  styles.polishBadge,
                  story.reviewedByChild ? styles.polishBadgeDone : styles.polishBadgeNeed,
                ]}>
                <StageAIcon
                  name={story.reviewedByChild ? 'check' : 'edit'}
                  size={14}
                  color={story.reviewedByChild ? stageAColors.pine : stageAColors.walnut}
                />
                <StageAText role="childMeta" tone={story.reviewedByChild ? 'pine' : 'walnut'}>
                  {story.reviewedByChild ? '원고 다듬기 완료' : '10초 다듬기 필요'}
                </StageAText>
              </View>
            </View>
            <StageAText role="childTitle" tone="primary">
              {story.question}
            </StageAText>
            <StageAText role="childBody" tone="muted">
              {story.editedTranscript}
            </StageAText>
            <StageAButton
              testID={`child-album-polish-btn-${story.week}`}
              label={story.reviewedByChild ? '원고 다시 다듬기' : '10초 사투리 교정하기'}
              icon="edit"
              variant={story.reviewedByChild ? 'paper' : 'sage'}
              minHeight={44}
              elder={false}
              onPress={() => setEditingStory(story)}
            />
          </StageACard>
        ))}

        <StageACard tone="sage" padding={18} gap={12} testID="child-album-digital-pass-card">
          <StageAText role="childHeading" tone="pine" serif>
            가화 가족 패스 (디지털 전용)
          </StageAText>
          <StageAText role="childBody" tone="primary">
            월 ₩3,900 · 연 ₩29,000 · 8명 초과 대가족 초대, 원본 고화질 백업, 60초 음성 편지 확장
          </StageAText>
          <StageAText role="childMeta" tone="muted">
            {PERMANENT_FAMILY_PROMISES[0].shortBadge}
          </StageAText>
          <StageAButton
            testID="child-album-open-pass"
            label="디지털 가족 패스 보기"
            variant="pine"
            minHeight={50}
            elder={false}
            onPress={() => setPassOpen(true)}
          />
        </StageACard>
      </StageAScreen>

      <ChildDigitalPassSheet
        visible={passOpen}
        onClose={() => setPassOpen(false)}
        onOpenTerms={onOpenTerms}
        onOpenPrivacy={onOpenPrivacy}
      />

      {editingStory ? (
        <ChildDialectPolishSheet
          visible
          story={editingStory}
          syncAdapter={adapter}
          onClose={() => setEditingStory(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {flex: 1},
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTitleCol: {gap: 2},
  settingsBtn: {paddingHorizontal: 14},
  cardMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  voiceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: stageAColors.sage,
    borderWidth: 1,
    borderColor: stageAColors.sageBorder,
  },
  polishBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  polishBadgeDone: {
    backgroundColor: stageAColors.sage,
    borderColor: stageAColors.sageBorder,
  },
  polishBadgeNeed: {
    backgroundColor: stageAColors.walnutSoft,
    borderColor: stageAColors.borderStrong,
  },
});
