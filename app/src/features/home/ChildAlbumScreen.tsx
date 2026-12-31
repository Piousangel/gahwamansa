import React, {useEffect, useMemo, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {PERMANENT_FAMILY_PROMISES} from '../../shared/familyPromises';
import type {FamilyCalendarSelection} from '../../shared/familySeasonalCalendar';
import {
  buildSundayChapterBookPreview,
  getSundayStoryMeta,
  SUNDAY_STORY_SEASONS,
  summarizeSundayShelfProgress,
} from '../../shared/sundayStoryEngine';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {
  HybridCapsule,
  HybridHairline,
  HybridPhotoMat,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {MagazineSpreadModal} from '../../ui/stageA/MagazineSpreadModal';
import {
  StageAScreen,
  StageATabBar,
} from '../../ui/stageA/Primitives';
import {ChildDigitalPassSheet} from './ChildDigitalPassSheet';
import {CHILD_STAGE_A_TABS, type ChildTabKey} from './ChildHome';
import {FamilySeasonalCalendarSection} from './FamilySeasonalCalendarSection';

export interface ChildAlbumScreenProps {
  readonly showStandaloneTabs?: boolean;
  readonly initialPassOpen?: boolean;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onSelectTab?: (tab: ChildTabKey) => void;
  readonly onOpenPrintWithSelection?: (selection: FamilyCalendarSelection) => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenTerms?: () => void;
  readonly onOpenPrivacy?: () => void;
}

/**
 * 가족 앨범 탭 — Gate 0 Option B 킨포크 코튼 한지 에디토리얼 톤 통일.
 * - 첫인상: 이번 달 가족 사진 + 52주 일요일 구술 무죄책감 책장 현황 + 1탭 16쪽 한지 책자 15쪽 미리보기.
 * - 하단: 52주 구술 아카이브 + 순수 디지털 가족 패스(Apple 3.1.1 물리 분리 유지).
 */
export function ChildAlbumScreen({
  showStandaloneTabs = false,
  initialPassOpen = false,
  syncAdapter,
  onSelectTab,
  onOpenPrintWithSelection,
  onOpenSettings,
  onOpenTerms,
  onOpenPrivacy,
}: ChildAlbumScreenProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [snapshot, setSnapshot] = useState(() => adapter.getSnapshot());
  const [passOpen, setPassOpen] = useState(initialPassOpen);
  const [bookPreviewOpen, setBookPreviewOpen] = useState(false);
  const [previewWeek, setPreviewWeek] = useState<number | undefined>(undefined);

  useEffect(() => {
    setSnapshot(adapter.getSnapshot());
    return adapter.subscribe(setSnapshot);
  }, [adapter]);

  const featuredLetter = snapshot.letters[0];
  const secondaryLetters = snapshot.letters.slice(1, 3);
  const shelfProgress = useMemo(
    () => summarizeSundayShelfProgress(snapshot.sundayArchive),
    [snapshot.sundayArchive],
  );
  const activeBookPreview = useMemo(
    () =>
      buildSundayChapterBookPreview(snapshot.sundayArchive, {
        selectedWeek: previewWeek,
      }),
    [snapshot.sundayArchive, previewWeek],
  );

  const openBookletPreview = (week?: number) => {
    setPreviewWeek(week);
    setBookPreviewOpen(true);
  };

  const header = (
    <View style={styles.headerRow}>
      <View style={styles.headerTitleCol}>
        <HybridText variant="eyebrow">최대 8명 가족 함께 무료</HybridText>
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
        <View style={styles.sectionHeadRow}>
          <HybridText variant="sectionHeading">이번 달 가족 사진</HybridText>
          <HybridText variant="cardMeta">{`${snapshot.letters.length}장 모임`}</HybridText>
        </View>

        {featuredLetter ? (
          <View style={styles.photoEntry}>
            <HybridPhotoMat
              source={featuredLetter.photo}
              height={186}
              radius={GHDS_RADIUS.photo}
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
                  radius={GHDS_RADIUS.sheet}
                  objectPosition="center 45%"
                  accessibilityLabel={item.photoAlt}
                />
                <HybridText variant="cardMeta" colorOverride={GHDS_COLORS.hanji.textPrimary}>
                  {`${item.senderRoleLabel} ${item.senderName} · ${item.thumbLabel}`}
                </HybridText>
              </View>
            ))}
          </View>
        ) : null}

        {/* 첫인상 핵심: 52주 일요일 구술 진행 현황(무죄책감 서사) + 1탭 16쪽 한지 책자 15쪽 미리보기 */}
        <HybridToneSurface testID="child-album-sunday-progress-card" padding={18} gap={12}>
          <HybridText variant="eyebrow">52주 일요일 구술 책장 · 16쪽 한지 책자 15쪽</HybridText>
          <HybridText variant="sectionHeading" testID="child-album-sunday-progress-headline">
            {shelfProgress.headline}
          </HybridText>
          <HybridText variant="cardBody">{shelfProgress.subline}</HybridText>

          <View style={styles.seasonGrid} testID="child-album-season-counts">
            {SUNDAY_STORY_SEASONS.map(season => (
              <View key={season.id} style={styles.seasonChip}>
                <HybridText variant="eyebrow">{season.shortLabel}</HybridText>
                <HybridText variant="cardMeta">
                  {`${shelfProgress.bySeason[season.id]}편`}
                </HybridText>
              </View>
            ))}
          </View>

          <HybridHairline />

          <View style={styles.chapterPreviewMeta}>
            <HybridText variant="eyebrow">
              {`15쪽 수록 챕터 · ${activeBookPreview.bookletChapterTitle} · ${activeBookPreview.holidayTag}`}
            </HybridText>
            <HybridText variant="cardTitle">{activeBookPreview.question}</HybridText>
            <HybridText variant="cardMeta">{activeBookPreview.voiceQrLabel}</HybridText>
            <HybridText variant="cardMeta">{activeBookPreview.singleCopyOrderNotice}</HybridText>
          </View>

          <HybridCapsule
            testID="child-album-open-p15-preview"
            variant="espresso"
            icon="book"
            label="16쪽 한지 책자 15쪽 미리보기"
            onPress={() => openBookletPreview(undefined)}
          />
        </HybridToneSurface>

        {/* 우리 집 계절 달력 & 월간 15쪽 A5 면지 소책자 자동 큐레이션 */}
        <FamilySeasonalCalendarSection
          mode="album"
          syncAdapter={adapter}
          onOpenPrintStore={selection => {
            if (onOpenPrintWithSelection) {
              onOpenPrintWithSelection(selection);
            } else {
              onSelectTab?.('print');
            }
          }}
        />

        <View style={styles.oralHeaderBlock}>
          <HybridText variant="eyebrow">52주 구술 아카이브</HybridText>
          <HybridText variant="sectionHeading">엄마 일요일 인생 이야기 기록</HybridText>
        </View>

        {snapshot.sundayArchive.map(story => {
          const meta = getSundayStoryMeta(story.week);
          return (
            <HybridToneSurface key={story.week} padding={16} gap={8}>
              <HybridText variant="eyebrow">
                {`${meta.seasonLabel} · ${meta.holidayTag} · ${story.recordedDate} · ${story.durationLabel}`}
              </HybridText>
              <HybridText variant="cardTitle">{story.question}</HybridText>
              <HybridText variant="cardBody">{story.editedTranscript}</HybridText>
              <HybridCapsule
                testID={`child-album-story-preview-${story.week}`}
                variant="ghostWax"
                icon="book"
                iconSize={19}
                label="15쪽 책자 펼침면 보기"
                onPress={() => openBookletPreview(story.week)}
                style={styles.alignStart}
              />
            </HybridToneSurface>
          );
        })}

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

      <MagazineSpreadModal
        visible={bookPreviewOpen}
        document={activeBookPreview.magazineDocument}
        initialSpreadIndex={7}
        onClose={() => setBookPreviewOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {flex: 1, backgroundColor: GHDS_COLORS.hanji.bgPrimary},
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: GHDS_SPACING.touchChildMin,
  },
  headerTitleCol: {gap: 2},
  sectionHeadRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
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
  seasonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  seasonChip: {
    flex: 1,
    minWidth: 70,
    alignItems: 'center',
    paddingVertical: GHDS_SPACING.s2,
    paddingHorizontal: 6,
    borderRadius: GHDS_RADIUS.sheet,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    gap: 2,
  },
  chapterPreviewMeta: {gap: 4},
  alignStart: {alignSelf: 'flex-start'},
  oralHeaderBlock: {marginTop: 4, gap: 2},
  passBtnGap: {marginTop: 4},
});
