import React, {useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {PERMANENT_FAMILY_PROMISES} from '../../shared/familyPromises';
import {
  StageAButton,
  StageACard,
  StageADivider,
  StageAPhoto,
  StageAScreen,
  StageATabBar,
  StageAText,
} from '../../ui/stageA/Primitives';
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
 * 가족 앨범 탭 (FAMILY-ARCHIVE-BIBLE.md §2.2 · §5.1).
 * - 최대 8명 무료 멀티-가족 타임라인 + 일요일 인생 이야기 아카이브(실시간 교정 동기화).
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
          최대 8명 평생 무료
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
        <StageAText role="childHeading" tone="primary" serif>
          최근 주고받은 가족 사진
        </StageAText>

        {snapshot.letters.slice(0, 3).map(item => (
          <StageACard key={item.id} tone="white" padding={16} gap={12}>
            <StageAText role="childMeta" tone="pine">
              {`${item.senderRoleLabel} ${item.senderName} · ${item.dateLabel}`}
            </StageAText>
            <StageAPhoto source={item.photo} aspectRatio={16 / 10} accessibilityLabel={item.photoAlt} />
            <StageAText role="childBody" tone="primary">
              {item.caption}
            </StageAText>
          </StageACard>
        ))}

        <StageADivider />

        <StageAText role="childHeading" tone="primary" serif>
          엄마 일요일 인생 이야기 기록
        </StageAText>

        {snapshot.sundayArchive.map(story => (
          <StageACard key={story.week} tone="white" padding={16} gap={8}>
            <StageAText role="childMeta" tone="pine">
              {`${story.chapterTitle} · ${story.recordedDate} · ${story.durationLabel}`}
            </StageAText>
            <StageAText role="childTitle" tone="primary">
              {story.question}
            </StageAText>
            <StageAText role="childBody" tone="muted">
              {story.editedTranscript}
            </StageAText>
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
});
