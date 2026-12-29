import React, {useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {PERMANENT_FAMILY_PROMISES} from '../../shared/familyPromises';
import {hybridColors, hybridRadii} from '../../theme/hybridTokens';
import {
  HybridCapsule,
  HybridPhotoMat,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {
  StageAScreen,
  StageATabBar,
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
 * 가족 앨범 탭 — Gate 0 Option B 킨포크 코튼 한지 에디토리얼 톤 통일.
 * - 대표 가족 사진 + 2열 소형 갤러리 + 52주 일요일 구술 아카이브 + 하단 순수 디지털 패스.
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

  const featuredLetter = snapshot.letters[0];
  const secondaryLetters = snapshot.letters.slice(1, 3);

  const header = (
    <View style={styles.headerRow}>
      <View style={styles.headerTitleCol}>
        <HybridText variant="eyebrow">최대 8명 평생 무료</HybridText>
        <HybridText variant="sectionHeading" accessibilityRole="header">
          우리 가족 앨범
        </HybridText>
      </View>
      {onOpenSettings ? (
        <HybridCapsule
          testID="child-album-settings-btn"
          variant="ghost"
          icon="settings"
          label="설정"
          onPress={onOpenSettings}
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
      <StageAScreen
        testID="child-album-screen"
        header={header}
        footer={footer}
        contentPadding={20}
        gap={14}>
        <HybridText variant="sectionHeading">최근 주고받은 가족 사진</HybridText>

        {featuredLetter ? (
          <View style={styles.photoEntry}>
            <HybridPhotoMat
              source={featuredLetter.photo}
              height={186}
              radius={hybridRadii.photo}
              objectPosition="center 46%"
              accessibilityLabel={featuredLetter.photoAlt}
            />
            <View style={styles.entryCaptionWrap}>
              <HybridText variant="cardTitle">{featuredLetter.caption.replace(/\n/g, ' ')}</HybridText>
              <HybridText variant="cardMeta">
                {`${featuredLetter.senderRoleLabel} ${featuredLetter.senderName} · ${featuredLetter.dateLabel}`}
              </HybridText>
            </View>
          </View>
        ) : null}

        {secondaryLetters.length > 0 ? (
          <View style={styles.twoUpGrid}>
            {secondaryLetters.map(item => (
              <View key={item.id} style={styles.twoUpItem}>
                <HybridPhotoMat
                  source={item.photo}
                  height={108}
                  radius={12}
                  objectPosition="center 45%"
                  accessibilityLabel={item.photoAlt}
                />
                <HybridText variant="cardMeta" colorOverride={hybridColors.espresso}>
                  {`${item.senderRoleLabel} ${item.senderName} · ${item.thumbLabel}`}
                </HybridText>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.oralHeaderBlock}>
          <HybridText variant="eyebrow">52주 구술 아카이브</HybridText>
          <HybridText variant="sectionHeading">엄마 일요일 인생 이야기 기록</HybridText>
        </View>

        {snapshot.sundayArchive.map(story => (
          <HybridToneSurface key={story.week} padding={16} gap={6}>
            <HybridText variant="eyebrow">
              {`${story.chapterTitle} · ${story.recordedDate} · ${story.durationLabel}`}
            </HybridText>
            <HybridText variant="cardTitle">{story.question}</HybridText>
            <HybridText variant="cardBody">{story.editedTranscript}</HybridText>
          </HybridToneSurface>
        ))}

        <HybridToneSurface testID="child-album-digital-pass-card" padding={20} gap={10}>
          <HybridText variant="eyebrow">디지털 전용 멤버십</HybridText>
          <HybridText variant="sectionHeading">가화 가족 패스 (디지털 전용)</HybridText>
          <HybridText variant="cardBody">
            월 ₩3,900 · 연 ₩29,000 · 8명 초과 대가족 초대, 원본 고화질 백업, 60초 음성 편지 확장
          </HybridText>
          <HybridText variant="cardMeta">{PERMANENT_FAMILY_PROMISES[0].shortBadge}</HybridText>
          <HybridCapsule
            testID="child-album-open-pass"
            variant="espresso"
            icon="family"
            label="디지털 가족 패스 보기"
            onPress={() => setPassOpen(true)}
            style={styles.passBtnGap}
          />
        </HybridToneSurface>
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
  flexOne: {flex: 1, backgroundColor: hybridColors.cottonHanji},
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 48,
  },
  headerTitleCol: {gap: 2},
  photoEntry: {gap: 8},
  entryCaptionWrap: {gap: 2, paddingHorizontal: 2},
  twoUpGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  twoUpItem: {
    flex: 1,
    gap: 6,
  },
  oralHeaderBlock: {marginTop: 4, gap: 2},
  passBtnGap: {marginTop: 4},
});
