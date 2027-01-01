import React, {useEffect, useMemo, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {PERMANENT_FAMILY_PROMISES} from '../../shared/familyPromises';
import type {FamilyCalendarSelection} from '../../shared/familySeasonalCalendar';
import {selectFamilyTruthSummary} from '../../shared/familyTruthSelectors';
import {
  buildSundayChapterBookPreview,
  getSundayStoryMeta,
  summarizeSundayShelfProgress,
} from '../../shared/sundayStoryEngine';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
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

export type ChildAlbumSegment = 'photos' | 'calendar';

export interface ChildAlbumScreenProps {
  readonly showStandaloneTabs?: boolean;
  readonly initialPassOpen?: boolean;
  readonly initialSegment?: ChildAlbumSegment;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onSelectTab?: (tab: ChildTabKey) => void;
  readonly onOpenPrintWithSelection?: (selection: FamilyCalendarSelection) => void;
  readonly onOpenSundayInbox?: (week?: number) => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenTerms?: () => void;
  readonly onOpenPrivacy?: () => void;
}

/**
 * 가족 앨범 탭 — GHDS v2.0 (G3-06).
 * - 상단 반복 홍보 문구("최대 8명 가족 함께 무료") 및 이중 서브헤더 제거.
 * - 사진첩 | 계절 달력 2분절 무테 세그먼트로 직관적 분리, 탭바 위 잘린 카드 0px.
 * - Apple 3.1.1 순수 디지털 가족 패스 물리 분리 100% 보존.
 */
export function ChildAlbumScreen({
  showStandaloneTabs = false,
  initialPassOpen = false,
  initialSegment = 'photos',
  syncAdapter,
  onSelectTab,
  onOpenPrintWithSelection,
  onOpenSundayInbox,
  onOpenSettings,
  onOpenTerms,
  onOpenPrivacy,
}: ChildAlbumScreenProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [snapshot, setSnapshot] = useState(() => adapter.getSnapshot());
  const [segment, setSegment] = useState<ChildAlbumSegment>(initialSegment);
  const [calendarCuratedPages, setCalendarCuratedPages] = useState<number | null>(null);
  const [passOpen, setPassOpen] = useState(initialPassOpen);
  const [bookPreviewOpen, setBookPreviewOpen] = useState(false);
  const [previewWeek, setPreviewWeek] = useState<number | undefined>(undefined);

  useEffect(() => {
    setSegment(initialSegment);
  }, [initialSegment]);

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
  const truthSummary = useMemo(() => selectFamilyTruthSummary(snapshot), [snapshot]);
  const isDay0Empty =
    snapshot.letters.length === 0 &&
    snapshot.sundayArchive.length === 0 &&
    snapshot.familyMode !== 'demo_tour';
  const activeFamilyName = snapshot.familyProfile?.familyName ?? '우리 집 가족';
  const activeBookPreview = useMemo(
    () =>
      buildSundayChapterBookPreview(snapshot.sundayArchive, {
        selectedWeek: previewWeek,
        familyName: activeFamilyName,
        ...(snapshot.letters.length > 0 ? {photos: snapshot.letters} : {}),
      }),
    [snapshot.sundayArchive, previewWeek, snapshot.letters, activeFamilyName],
  );

  const openBookletPreview = (week?: number) => {
    setPreviewWeek(week);
    setBookPreviewOpen(true);
  };

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.headerRow}>
        <View style={styles.headerTitleCol}>
          <HybridText variant="sectionHeading" accessibilityRole="header">
            우리 집 앨범
          </HybridText>
          <HybridText testID="child-album-masthead-meta" variant="cardMeta">
            {truthSummary.albumMastheadLabel}
          </HybridText>
          <HybridText testID="child-album-booklet-pages-truth" variant="eyebrow">
            {segment === 'calendar' && calendarCuratedPages !== null
              ? `16쪽 중 ${calendarCuratedPages}쪽 구성됨`
              : truthSummary.bookletPagesLabel}
          </HybridText>
        </View>
        {onOpenSettings ? (
          <HybridCapsule
            testID="child-album-settings-btn"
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

      <View style={styles.segmentRow} testID="child-album-segments">
        <GhdsPressable
          testID="child-album-seg-photos"
          accessibilityRole="tab"
          accessibilityState={{selected: segment === 'photos'}}
          onPress={() => setSegment('photos')}
          style={styles.segmentBtn}>
          <HybridText
            variant={segment === 'photos' ? 'tabOn' : 'tabOff'}
            colorOverride={
              segment === 'photos'
                ? GHDS_COLORS.hanji.textPrimary
                : GHDS_COLORS.hanji.textSecondary
            }>
            사진첩
          </HybridText>
          <View
            style={[
              styles.segmentIndicator,
              segment === 'photos' ? styles.segmentIndicatorActive : null,
            ]}
          />
        </GhdsPressable>

        <GhdsPressable
          testID="child-album-seg-calendar"
          accessibilityRole="tab"
          accessibilityState={{selected: segment === 'calendar'}}
          onPress={() => setSegment('calendar')}
          style={styles.segmentBtn}>
          <HybridText
            variant={segment === 'calendar' ? 'tabOn' : 'tabOff'}
            colorOverride={
              segment === 'calendar'
                ? GHDS_COLORS.hanji.textPrimary
                : GHDS_COLORS.hanji.textSecondary
            }>
            계절 달력
          </HybridText>
          <View
            style={[
              styles.segmentIndicator,
              segment === 'calendar' ? styles.segmentIndicatorActive : null,
            ]}
          />
        </GhdsPressable>
      </View>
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
        hideBottomSafeGuard={!showStandaloneTabs}
        contentPadding={GHDS_SPACING.screenPadX}
        gap={GHDS_SPACING.s45}>
        {segment === 'calendar' ? (
          <FamilySeasonalCalendarSection
            mode="album"
            syncAdapter={adapter}
            onCurationChange={setCalendarCuratedPages}
            onOpenPrintStore={selection => {
              if (onOpenPrintWithSelection) {
                onOpenPrintWithSelection(selection);
              } else {
                onSelectTab?.('print');
              }
            }}
          />
        ) : (
          <>
            {isDay0Empty ? (
              <HybridToneSurface
                testID="child-album-day0-empty"
                tone="pressed"
                padding={GHDS_SPACING.s5}
                gap={GHDS_SPACING.s3}>
                <HybridText variant="sectionHeading" accessibilityRole="header">
                  우리 집 앨범이 비어 있어요
                </HybridText>
                <HybridText variant="cardBody">
                  보내기 탭에서 첫 사진과 목소리를 올리면 계절별 앨범과 16쪽 한지 소식지가 자동으로 채워져요
                </HybridText>
                <HybridCapsule
                  testID="child-album-empty-send-btn"
                  variant="espresso"
                  icon="camera"
                  label="첫 사진 올리러 가기"
                  onPress={() => onSelectTab?.('send')}
                />
              </HybridToneSurface>
            ) : null}

            {featuredLetter ? (
              <View style={styles.photoEntry}>
                <HybridPhotoMat
                  source={featuredLetter.photo}
                  height={188}
                  radius={GHDS_RADIUS.photo}
                  objectPosition="center 46%"
                  accessibilityLabel={featuredLetter.photoAlt}
                />
                <View style={styles.entryCaptionWrap}>
                  <HybridText variant="cardTitle">
                    {featuredLetter.caption.replace(/\n/g, ' ')}
                  </HybridText>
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
                      height={104}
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

            {/* 52주 일요일 구술 책장 (중복 4계절 숫자 그리드 제거) */}
            <HybridToneSurface
              testID="child-album-sunday-progress-card"
              padding={GHDS_SPACING.s45}
              gap={GHDS_SPACING.s3}>
              <HybridText variant="eyebrow">52주 일요일 구술 책장</HybridText>
              <HybridText variant="sectionHeading" testID="child-album-sunday-progress-headline">
                {shelfProgress.headline}
              </HybridText>
              <HybridText variant="cardBody">{shelfProgress.subline}</HybridText>

              <HybridHairline />

              <View style={styles.chapterPreviewMeta}>
                <HybridText variant="eyebrow">
                  {`수록 챕터 · ${activeBookPreview.bookletChapterTitle} · ${activeBookPreview.holidayTag}`}
                </HybridText>
                <HybridText variant="cardTitle">{activeBookPreview.question}</HybridText>
                <HybridText variant="cardMeta">{activeBookPreview.voiceQrLabel}</HybridText>
              </View>

              <HybridCapsule
                testID="child-album-open-p15-preview"
                variant="espresso"
                icon="book"
                label="16쪽 한지 책자 15쪽 미리보기"
                onPress={() => openBookletPreview(undefined)}
              />
            </HybridToneSurface>

            <View style={styles.oralHeaderBlock}>
              <HybridText variant="eyebrow">52주 구술 아카이브</HybridText>
              <HybridText variant="sectionHeading">엄마 일요일 인생 이야기 기록</HybridText>
              {onOpenSundayInbox ? (
                <HybridCapsule
                  testID="child-album-open-sunday-inbox"
                  variant="hanjiPill"
                  icon="edit"
                  label="일요 구술 도착함 & 오타 다듬기"
                  onPress={() => onOpenSundayInbox(snapshot.sundayArchive[0]?.week)}
                  style={styles.alignStart}
                />
              ) : null}
            </View>

            {snapshot.sundayArchive.map((story, idx) => {
              const meta = getSundayStoryMeta(story.week);
              return (
                <View key={story.week} style={styles.archiveLedgerItem}>
                  {idx > 0 ? <HybridHairline /> : null}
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
                </View>
              );
            })}

            <HybridToneSurface
              testID="child-album-digital-pass-card"
              padding={GHDS_SPACING.s5}
              gap={GHDS_SPACING.s3}>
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
          </>
        )}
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
        syncAdapter={adapter}
        initialSpreadIndex={7}
        onClose={() => setBookPreviewOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {flex: 1, backgroundColor: GHDS_COLORS.hanji.bgPrimary},
  headerBlock: {
    gap: GHDS_SPACING.s2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: GHDS_SPACING.touchChildMin,
  },
  headerTitleCol: {gap: 2},
  segmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s5,
  },
  segmentBtn: {
    minHeight: GHDS_SPACING.touchChildMin,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: GHDS_SPACING.s1,
  },
  segmentIndicator: {
    minWidth: 28,
    minHeight: 2,
    borderRadius: GHDS_RADIUS.edgeCue,
  },
  segmentIndicatorActive: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  photoEntry: {gap: GHDS_SPACING.s2},
  entryCaptionWrap: {gap: 2, paddingHorizontal: 2},
  twoUpGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  twoUpItem: {
    flex: 1,
    gap: 6,
  },
  chapterPreviewMeta: {gap: 4},
  archiveLedgerItem: {
    gap: GHDS_SPACING.s2,
    paddingVertical: GHDS_SPACING.s2,
  },
  alignStart: {alignSelf: 'flex-start'},
  oralHeaderBlock: {marginTop: 4, gap: 2},
  passBtnGap: {marginTop: 4},
});
