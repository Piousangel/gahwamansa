import React, {useEffect, useMemo, useState} from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {HYBRID_ASSETS, STAGE_A_PHOTOS} from '../../data/stageADemoData';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {PERMANENT_FAMILY_PROMISES} from '../../shared/familyPromises';
import {
  CALENDAR_SEASONS,
  type FamilyCalendarSelection,
} from '../../shared/familySeasonalCalendar';
import type {MonthlyMagazineDocument} from '../../shared/magazineLayoutCore';
import {
  applyMilestoneCoverToMagazine,
  type MilestoneBookletCoverSpec,
} from '../../shared/milestoneBookletCovers';
import type {PgPolicyTabId} from '../../shared/pgPolicyContent';
import type {HanjiTransitionDirection} from '../../shared/tactileStaging';
import {
  buildSundayChapterBookPreview,
  summarizeSundayShelfProgress,
} from '../../shared/sundayStoryEngine';
import {GHDS_COLORS, GHDS_SPACING} from '../../design-system';
import {
  HybridCapsule,
  HybridHairline,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {V4FamilyBookMockup} from '../../ui/hybrid/V4FamilyBookMockup';
import {V4PrintSpecStrip} from '../../ui/hybrid/V4PrintSpecStrip';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {MagazineSpreadModal} from '../../ui/stageA/MagazineSpreadModal';
import {HanjiSpreadTransitionView} from '../../ui/tactile/HanjiSpreadTransitionView';
import {
  StageAButton,
  StageAPhoto,
  StageAProgressBar,
  StageATabBar,
  StageAText,
} from '../../ui/stageA/Primitives';
import {CHILD_STAGE_A_TABS, type ChildTabKey} from './ChildHome';
import {MilestoneCoverShowcase} from './MilestoneCoverShowcase';

export interface ChildPrintStoreProps {
  readonly recordedStoryCount?: number;
  readonly collectedPhotoCount?: number;
  readonly showStandaloneTabs?: boolean;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly initialCalendarSelection?: FamilyCalendarSelection;
  readonly onSelectTab?: (tab: ChildTabKey) => void;
  readonly onBackToAlbum?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenPgPolicy?: (tab?: PgPolicyTabId) => void;
}

const BOOK_UNIT_SINGLE = 45000;
const BOOK_PAIR_SET = 84000;
const BOOK_EXTRA_COPY = 40000;
const SINGLE_ISSUE_PRICE = 14900;
const EXTRA_RECIPIENT_PRICE = 8000;
const TARGET_ISSUE_PHOTOS = 18;
const STANDALONE_HERO_PHOTO_H = 296;
const FULL_HERO_PHOTO_H = 308;

export function calculateAutobiographyPrice(copies: number): number {
  const safe = Math.max(1, Math.trunc(copies));
  if (safe === 1) {
    return BOOK_UNIT_SINGLE;
  }
  if (safe === 2) {
    return BOOK_PAIR_SET;
  }
  return BOOK_PAIR_SET + (safe - 2) * BOOK_EXTRA_COPY;
}

function formatWon(amount: number): string {
  return `₩${amount.toLocaleString('ko-KR')}`;
}

/**
 * 100% 실물 우편 출판 전용 화면 — Gate 0 Option B3 킨포크 종이 소식지 1:1 실코드 이식.
 */
export function ChildPrintStoreScreen({
  recordedStoryCount,
  collectedPhotoCount,
  showStandaloneTabs = false,
  syncAdapter,
  initialCalendarSelection,
  onSelectTab,
  onBackToAlbum: _onBackToAlbum,
  onOpenSettings,
  onOpenPgPolicy,
}: ChildPrintStoreProps) {
  const insets = useSafeInsetsOptional();
  const {height: winH, fontScale} = useWindowDimensions();
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [extraRecipient, setExtraRecipient] = useState(false);
  const [bookCopies, setBookCopies] = useState(2);
  const [requestNotice, setRequestNotice] = useState<string | null>(null);
  const [spreadPreviewOpen, setSpreadPreviewOpen] = useState(false);
  const [spreadStartIndex, setSpreadStartIndex] = useState(0);
  const [customMagazineDoc, setCustomMagazineDoc] = useState<MonthlyMagazineDocument | null>(null);
  const [sundayPreviewIdx, setSundayPreviewIdx] = useState(0);
  const [chapterDirection, setChapterDirection] = useState<HanjiTransitionDirection>('open');
  const [snapshot, setSnapshot] = useState(() => adapter.getSnapshot());

  useEffect(() => {
    setSnapshot(adapter.getSnapshot());
    return adapter.subscribe(setSnapshot);
  }, [adapter]);

  const sundayArchive = snapshot.sundayArchive;
  const safeChapterIdx =
    sundayArchive.length > 0 ? Math.min(sundayPreviewIdx, sundayArchive.length - 1) : 0;
  const selectedChapterWeek = sundayArchive[safeChapterIdx]?.week;
  const shelfProgress = useMemo(
    () => summarizeSundayShelfProgress(sundayArchive),
    [sundayArchive],
  );
  const sundayBookPreview = useMemo(
    () =>
      buildSundayChapterBookPreview(sundayArchive, {
        ...(selectedChapterWeek !== undefined ? {selectedWeek: selectedChapterWeek} : {}),
        ...(snapshot.letters.length > 0 ? {photos: snapshot.letters} : {}),
      }),
    [sundayArchive, selectedChapterWeek, snapshot.letters],
  );
  const magazineDoc = sundayBookPreview.magazineDocument;

  const handlePrevChapterStory = () => {
    if (sundayArchive.length <= 1) {
      return;
    }
    setChapterDirection('prev');
    setSundayPreviewIdx(idx => (idx <= 0 ? sundayArchive.length - 1 : idx - 1));
  };

  const handleNextChapterStory = () => {
    if (sundayArchive.length <= 1) {
      return;
    }
    setChapterDirection('next');
    setSundayPreviewIdx(idx => (idx >= sundayArchive.length - 1 ? 0 : idx + 1));
  };

  const handleOpenMilestoneBooklet = (coverSpec: MilestoneBookletCoverSpec) => {
    const styledDoc = applyMilestoneCoverToMagazine(magazineDoc, coverSpec);
    setCustomMagazineDoc(styledDoc);
    setSpreadStartIndex(0);
    setSpreadPreviewOpen(true);
  };

  const lifetimePromise = PERMANENT_FAMILY_PROMISES[0];
  const privacyPromise = PERMANENT_FAMILY_PROMISES[2];
  const totalBookPrice = calculateAutobiographyPrice(bookCopies);
  const singleOrderTotal = SINGLE_ISSUE_PRICE + (extraRecipient ? EXTRA_RECIPIENT_PRICE : 0);
  const resolvedStoryCount = recordedStoryCount ?? shelfProgress.recordedCount;
  const resolvedPhotoCount = collectedPhotoCount ?? snapshot.letters.length;
  const clampedPhotos = Math.max(0, Math.min(TARGET_ISSUE_PHOTOS, resolvedPhotoCount));
  const remainingPhotos = Math.max(0, TARGET_ISSUE_PHOTOS - clampedPhotos);
  const safeTopPad = Math.max(GHDS_SPACING.s35, insets.top + GHDS_SPACING.s2);
  const safeBottomPad = Math.max(GHDS_SPACING.s8, insets.bottom + GHDS_SPACING.s6);
  const topBarEstH = safeTopPad + GHDS_SPACING.touchChildMin + GHDS_SPACING.s2 + 1;
  const tabBarEstH = GHDS_SPACING.tabBarHeight + insets.bottom;
  const viewportMinHeight =
    fontScale < 1.3 && winH > 0
      ? Math.max(580, Math.round(winH - topBarEstH - tabBarEstH))
      : undefined;
  const activeIssueMasthead = useMemo(() => {
    if (!initialCalendarSelection) {
      return '2026년 12월호 · 제1권';
    }
    const selYear = initialCalendarSelection.year ?? new Date().getFullYear();
    if (initialCalendarSelection.scope === 'season') {
      const seasonLabel =
        CALENDAR_SEASONS.find(s => s.id === initialCalendarSelection.seasonId)?.label ?? '계절';
      return initialCalendarSelection.seasonId === 'winter'
        ? `${selYear}–${selYear + 1}년 겨울호 · 계절 묶음`
        : `${selYear}년 ${seasonLabel}호 · 계절 묶음`;
    }
    return `${selYear}년 ${initialCalendarSelection.month}월호 · 선택 책자`;
  }, [initialCalendarSelection]);
  const activeBookTitle = useMemo(() => {
    if (!initialCalendarSelection) {
      return '우리 집 겨울 사진책';
    }
    const seasonLabel =
      CALENDAR_SEASONS.find(s => s.id === initialCalendarSelection.seasonId)?.label ?? '계절';
    return `우리 집 ${seasonLabel} 사진책`;
  }, [initialCalendarSelection]);

  // v4.1c P2-5: 첫 화면 스톡 책자 사진(photoPhotobookStill) 제외, 실제 가족 사진 2장 차별화
  const bookMockupPair = useMemo(() => {
    const familyLetters = snapshot.letters.filter(
      item => item.photo !== HYBRID_ASSETS.photoPhotobookStill,
    );
    const leftEntry = familyLetters[0];
    const rightEntry = familyLetters.find(item => item.photo !== leftEntry?.photo);
    return {
      leftPhoto: leftEntry?.photo ?? HYBRID_ASSETS.photoSeochonFilm,
      leftPhotoAlt:
        leftEntry?.photoAlt ?? '서촌 한옥 돌담길을 어머니와 딸이 나란히 걷는 가족 사진',
      leftCaption: leftEntry
        ? `${leftEntry.thumbLabel} · ${leftEntry.senderRoleLabel} ${leftEntry.senderName}`
        : '서촌 · 막내 지은',
      rightPhoto: rightEntry?.photo ?? HYBRID_ASSETS.photoTangerineFilm,
      rightPhotoAlt:
        rightEntry?.photoAlt ?? '겨울 햇살 아래 할머니와 손자가 귤을 나누며 웃는 가족 사진',
      rightCaption: rightEntry
        ? rightEntry.caption.replace(/\n/g, ' ')
        : '겨울 귤 까먹으며 할머니와 웃던 오후',
      rightMeta: rightEntry
        ? `${rightEntry.senderRoleLabel} ${rightEntry.senderName} · 음성 QR 수록`
        : '큰딸 수진 · 음성 QR 수록',
    };
  }, [snapshot.letters]);

  return (
    <View style={styles.rootFlex} testID="child-print-store">
      <View
        testID="print-top-safe-bar"
        style={[styles.topSafeBar, {paddingTop: safeTopPad}]}>
        <View style={styles.topRow}>
          <HybridText variant="sectionHeading" accessibilityRole="header">
            종이 소식지
          </HybridText>
          {onOpenSettings ? (
            <HybridCapsule
              testID="print-settings-btn"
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
        <View
          testID="print-top-safe-divider"
          accessible={false}
          style={styles.topSafeDivider}
        />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* 첫 화면: 가용 뷰포트 높이 보장(하단 반 잘림 0px) + 자연스러운 수직 밀도(빈 베이지 구멍 해소) */}
        <View
          testID="print-first-fold"
          style={[
            styles.firstFold,
            viewportMinHeight !== undefined ? {minHeight: viewportMinHeight} : null,
          ]}>
          <View>
            <View style={styles.masthead}>
              <HybridText variant="b3Eyebrow" testID="print-active-issue-label">
                {activeIssueMasthead}
              </HybridText>
              <HybridText variant="b3Title" accessibilityRole="header" style={styles.titleGap}>
                {activeBookTitle}
              </HybridText>
            </View>

            <V4FamilyBookMockup
              testID="print-magazine-photo"
              issueLabel={activeIssueMasthead}
              bookTitle={activeBookTitle}
              leftPhoto={bookMockupPair.leftPhoto}
              leftPhotoAlt={bookMockupPair.leftPhotoAlt}
              leftCaption={bookMockupPair.leftCaption}
              rightPhoto={bookMockupPair.rightPhoto}
              rightPhotoAlt={bookMockupPair.rightPhotoAlt}
              rightCaption={bookMockupPair.rightCaption}
              rightMeta={bookMockupPair.rightMeta}
              height={showStandaloneTabs ? STANDALONE_HERO_PHOTO_H : FULL_HERO_PHOTO_H}
              style={styles.heroGap}
            />

            <View style={styles.progressBlock}>
              <View style={styles.progressHead}>
                <HybridText variant="b3ProgressLabel">이번 호에 모인 가족의 순간</HybridText>
                <HybridText testID="print-photo-progress-count" variant="b3ProgressCount">
                  {`${clampedPhotos} / ${TARGET_ISSUE_PHOTOS}장 모임`}
                </HybridText>
              </View>
              <View style={styles.progressTrackWrap}>
                <StageAProgressBar current={clampedPhotos} total={TARGET_ISSUE_PHOTOS} />
              </View>
              <HybridText
                testID="print-photo-progress-note"
                variant="b3Note"
                style={styles.progressNoteGap}>
                {remainingPhotos > 0
                  ? `사진 ${remainingPhotos}장만 더 모이면 16쪽 코튼 한지 책자로 엮어 드립니다`
                  : '16쪽 코튼 한지 책자로 바로 엮을 수 있는 사진이 모두 모였습니다'}
              </HybridText>
            </View>

            <View style={styles.specInlineGap}>
              <V4PrintSpecStrip testID="print-spec-inline" priceText={formatWon(SINGLE_ISSUE_PRICE)} />
            </View>
          </View>

          <View style={styles.bottomCta}>
            <HybridCapsule
              testID="print-open-spread-preview"
              variant="espresso"
              icon="book"
              label="16쪽 펼침면 미리보기"
              onPress={() => {
                setCustomMagazineDoc(null);
                setSpreadStartIndex(0);
                setSpreadPreviewOpen(true);
              }}
            />
            <HybridText variant="b3Notice" style={styles.noticePad}>
              원하실 때 한 권씩 인쇄해 우편으로 보내드리는 순수 실물 책자입니다
            </HybridText>
          </View>
        </View>

        {/* 아래 스크롤 영역: 4대 기념일 특별 한지 표지 + 15쪽 일요일 구술 챕터 미리보기 + 단권 주문형 코튼 한지 책자 + 연간 가족 연감 */}
        <View style={[styles.belowFold, {paddingBottom: safeBottomPad}]}>
          <MilestoneCoverShowcase
            familyName={magazineDoc.familyName}
            onOpenMilestoneBooklet={handleOpenMilestoneBooklet}
          />

          <HanjiSpreadTransitionView
            testID="print-store-hanji-transition"
            transitionKey={`${activeIssueMasthead}-${selectedChapterWeek ?? 0}-${safeChapterIdx}`}
            direction={chapterDirection}
            pageIndex={safeChapterIdx}
            totalPages={Math.max(1, sundayArchive.length)}>
            <HybridToneSurface testID="print-sunday-chapter-summary" padding={18} gap={10}>
              <HybridText variant="eyebrow">
                {`16쪽 한지 책자 15쪽 · ${sundayBookPreview.bookletChapterTitle} · ${sundayBookPreview.holidayTag}`}
              </HybridText>
              <HybridText variant="sectionHeading" testID="print-sunday-chapter-question">
                {sundayBookPreview.question}
              </HybridText>
              <HybridText variant="cardBody">{`“${sundayBookPreview.largePrintSummary}”`}</HybridText>
              <HybridText variant="cardMeta">{sundayBookPreview.voiceQrLabel}</HybridText>
              <HybridText variant="cardMeta">{sundayBookPreview.singleCopyOrderNotice}</HybridText>
              {sundayArchive.length > 1 ? (
                <View style={styles.chapterPagerRow}>
                  <HybridCapsule
                    testID="print-chapter-prev"
                    variant="hanjiPill"
                    icon="back"
                    iconSize={19}
                    label="이전 기록"
                    onPress={handlePrevChapterStory}
                    style={styles.chapterPagerBtn}
                  />
                  <HybridCapsule
                    testID="print-chapter-next"
                    variant="hanjiPill"
                    trailingIcon="next"
                    iconSize={19}
                    label="다음 기록"
                    onPress={handleNextChapterStory}
                    style={styles.chapterPagerBtn}
                  />
                </View>
              ) : null}
              <HybridCapsule
                testID="print-open-sunday-p15-preview"
                variant="espresso"
                icon="book"
                label="15쪽 일요일 구술 미리보기"
                onPress={() => {
                  setCustomMagazineDoc(null);
                  setSpreadStartIndex(7);
                  setSpreadPreviewOpen(true);
                }}
              />
            </HybridToneSurface>
          </HanjiSpreadTransitionView>

          {/* [P1-6] Tab 2 계절 달력 단일 소유: 중복 내장 제거 → 1줄 링크로 치환 */}
          <View style={styles.seasonalLinkRow}>
            <HybridCapsule
              testID="print-open-seasonal-calendar-link"
              variant="ghostWax"
              trailingIcon="next"
              iconSize={16}
              label="계절별 기록 보기"
              onPress={() => {
                if (onSelectTab) {
                  onSelectTab('album');
                } else {
                  _onBackToAlbum?.();
                }
              }}
              style={styles.alignStart}
            />
          </View>

          <HybridToneSurface testID="print-monthly-magazine-card" padding={18} gap={12}>
            <View style={styles.panelTitleRow}>
              <HybridText variant="sectionHeading">16쪽 코튼 한지 책자</HybridText>
              <HybridText variant="price">1권 ₩14,900</HybridText>
            </View>
            <HybridText variant="cardBody">
              큰 글씨 16쪽 무광 코튼지 · 가족 사진 최대 24장 자동 편집 · 종이 위 음성 QR · 국내 일반 지역 무료배송
            </HybridText>
            <HybridHairline />
            <View style={styles.editorialNotes}>
              <HybridText variant="cardMeta">
                · 원하실 때 한 권씩 제작 · 1권 ₩14,900 · 2권 합배송 세트 ₩22,900 (+₩8,000) · 정기 청구 없음
              </HybridText>
              <HybridText variant="cardMeta">
                {extraRecipient
                  ? `· 이번 단권 주문 합계 ${formatWon(singleOrderTotal)} (2권 합배송 세트 · 반복 청구 없음)`
                  : '· 첫 주문 시 종이 탁상 거치대 동봉 · 반복 청구 없는 1회 단권 주문'}
              </HybridText>
            </View>
            <HybridCapsule
              testID="print-extra-recipient-toggle"
              variant={extraRecipient ? 'ghostWax' : 'ghost'}
              icon={extraRecipient ? 'check' : 'send'}
              iconSize={19}
              selected={extraRecipient}
              label={
                extraRecipient
                  ? '2권 가족 합배송 세트 선택됨 (+₩8,000)'
                  : '2권 가족 합배송 세트 함께 보내기 (+₩8,000)'
              }
              onPress={() => setExtraRecipient(v => !v)}
              style={styles.alignStart}
            />
            <HybridCapsule
              testID="print-magazine-cta"
              variant="wax"
              icon="magazine"
              label={`코튼 한지 책자 ${formatWon(singleOrderTotal)} 단권 신청하기`}
              onPress={() => setRequestNotice('곧 우편 신청을 열어 드려요. 알림 신청을 남겨 주세요')}
            />
          </HybridToneSurface>

          <HybridToneSurface testID="print-annual-autobiography-card" padding={18} gap={12}>
            <HybridText variant="sectionHeading">연간 가족 문집 (합배송)</HybridText>

            <StageAPhoto
              testID="print-autobiography-photo"
              source={STAGE_A_PHOTOS.oatmealLinenAutobiography}
              aspectRatio={16 / 10}
              accessibilityLabel="오트밀 린넨 커버로 제본된 연간 가족 문집 사진"
            />

            <View style={styles.storyProgress} testID="print-story-progress">
              <HybridText variant="eyebrow">
                {`현재 ${resolvedStoryCount}/52편 기록됨 (12편부터 미니 책자 제작 가능)`}
              </HybridText>
              <StageAProgressBar current={resolvedStoryCount} total={52} />
            </View>

            <HybridText variant="cardBody">
              부모님의 일요일 구술 이야기를 64쪽 무선 제본 소프트커버 연감 1권과 기념일 16쪽 A5 별책 1권으로 엮어 1회 합배송 무료배송으로 보내드립니다. 인쇄 전 최종 교열 후 정성껏 포장해 발송합니다.
            </HybridText>

            <View style={styles.tierChoiceRow}>
              <StageAButton
                testID="print-book-1copy"
                label="1권 ₩45,000"
                variant={bookCopies === 1 ? 'espresso' : 'paper'}
                selected={bookCopies === 1}
                minHeight={GHDS_SPACING.touchChildMin}
                elder={false}
                onPress={() => setBookCopies(1)}
                style={styles.flexOne}
              />
              <StageAButton
                testID="print-book-2copies"
                label="2권 선물 세트 ₩84,000"
                variant={bookCopies === 2 ? 'espresso' : 'paper'}
                selected={bookCopies === 2}
                minHeight={GHDS_SPACING.touchChildMin}
                elder={false}
                onPress={() => setBookCopies(2)}
                style={styles.flexOne}
              />
            </View>

            <View style={styles.stepperRow} testID="print-book-stepper">
              <View style={styles.stepperLabelCol}>
                <HybridText variant="b3ProgressLabel">{`제작 수량 ${bookCopies}권`}</HybridText>
                <HybridText variant="cardMeta">추가 +1권당 ₩40,000</HybridText>
              </View>
              <View style={styles.stepperBtns}>
                <StageAButton
                  testID="print-book-minus"
                  label="−"
                  variant="paper"
                  minHeight={GHDS_SPACING.touchChildMin}
                  elder={false}
                  disabled={bookCopies <= 1}
                  onPress={() => setBookCopies(c => Math.max(1, c - 1))}
                  style={styles.stepBtn}
                />
                <StageAText role="childTitle" tone="primary" testID="print-book-count">
                  {`${bookCopies}권`}
                </StageAText>
                <StageAButton
                  testID="print-book-plus"
                  label="+"
                  variant="paper"
                  minHeight={GHDS_SPACING.touchChildMin}
                  elder={false}
                  onPress={() => setBookCopies(c => Math.min(10, c + 1))}
                  style={styles.stepBtn}
                />
              </View>
            </View>

            <HybridHairline />
            <View style={styles.editorialNotes} testID="print-promises-box">
              <HybridText variant="cardMeta">
                {`· ${lifetimePromise.shortBadge} · 멤버십 없이도 영구 보관`}
              </HybridText>
              <HybridText variant="cardMeta">{`· ${privacyPromise.shortBadge}`}</HybridText>
            </View>

            <StageAButton
              testID="print-book-cta"
              label={`${bookCopies}권 ${formatWon(totalBookPrice)} 안전결제로 신청하기`}
              icon="book"
              variant="espresso"
              minHeight={GHDS_SPACING.touchChildPrimary}
              elder={false}
              onPress={() =>
                setRequestNotice('곧 우편 신청을 열어 드려요. 알림 신청을 남겨 주세요')
              }
            />

            {requestNotice ? (
              <HybridText testID="print-request-notice" variant="eyebrow" align="center">
                {requestNotice}
              </HybridText>
            ) : null}
          </HybridToneSurface>

          {onOpenPgPolicy ? (
            <HybridToneSurface testID="print-pg-policy-card" padding={18} gap={12}>
              <HybridText variant="eyebrow">전자상거래 소비자 보호 · 토스페이먼츠 안내</HybridText>
              <HybridText variant="sectionHeading">교환·환불·배송 및 사업자 정책 안내</HybridText>
              <HybridText variant="cardBody">
                인쇄 착수 전 100% 취소, 파손·오인쇄·음성 QR 불량 100% 무료 재인쇄 및 환불, 제작 2~4영업일 배송 기준을 바로 확인하실 수 있습니다.
              </HybridText>
              <View style={styles.policyBtnRow}>
                <HybridCapsule
                  testID="print-open-pg-policy-btn"
                  variant="espresso"
                  icon="book"
                  label="환불·배송·사업자 정책 안내"
                  onPress={() => onOpenPgPolicy('refund')}
                  style={styles.policyBtn}
                />
                <HybridCapsule
                  testID="print-open-shipping-policy-btn"
                  variant="hanjiPill"
                  label="제작·배송 기준"
                  onPress={() => onOpenPgPolicy('shipping')}
                  style={styles.policyBtn}
                />
              </View>
            </HybridToneSurface>
          ) : null}
        </View>
      </ScrollView>

      {showStandaloneTabs ? (
        <StageATabBar
          testID="child-print-tab-bar"
          tabs={CHILD_STAGE_A_TABS}
          activeKey="print"
          onSelect={key => onSelectTab?.(key as ChildTabKey)}
        />
      ) : null}

      <MagazineSpreadModal
        visible={spreadPreviewOpen}
        document={customMagazineDoc ?? magazineDoc}
        initialSpreadIndex={spreadStartIndex}
        onClose={() => {
          setSpreadPreviewOpen(false);
          setCustomMagazineDoc(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rootFlex: {flex: 1, backgroundColor: GHDS_COLORS.hanji.bgPrimary},
  scroll: {flex: 1, backgroundColor: GHDS_COLORS.hanji.bgPrimary},
  scrollContent: {flexGrow: 1},
  topSafeBar: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    paddingHorizontal: GHDS_SPACING.screenPadX,
    zIndex: 2,
  },
  topSafeDivider: {
    minHeight: 1,
    alignSelf: 'stretch',
    backgroundColor: GHDS_COLORS.hanji.inkTrack,
    opacity: 0.45,
    marginTop: GHDS_SPACING.s2,
  },
  firstFold: {
    paddingTop: GHDS_SPACING.s35,
    paddingBottom: GHDS_SPACING.s6,
    paddingHorizontal: GHDS_SPACING.screenPadX,
    gap: GHDS_SPACING.s4,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
  topRow: {
    minHeight: GHDS_SPACING.touchChildMin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  masthead: {marginTop: 2},
  titleGap: {marginTop: 4},
  heroGap: {marginTop: 14},
  progressBlock: {marginTop: 14},
  progressHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  progressTrackWrap: {marginTop: 10},
  progressNoteGap: {marginTop: 9},
  specInlineGap: {marginTop: GHDS_SPACING.s3},
  bottomCta: {marginTop: GHDS_SPACING.s3, gap: 10},
  noticePad: {paddingHorizontal: 6},
  belowFold: {
    paddingHorizontal: GHDS_SPACING.screenPadX,
    paddingTop: GHDS_SPACING.s35,
    paddingBottom: GHDS_SPACING.s8,
    gap: GHDS_SPACING.s4,
  },
  panelTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  editorialNotes: {gap: 4, paddingVertical: 2},
  alignStart: {alignSelf: 'flex-start'},
  seasonalLinkRow: {paddingVertical: GHDS_SPACING.s1},
  storyProgress: {gap: 8},
  tierChoiceRow: {flexDirection: 'row', gap: 8},
  flexOne: {flex: 1, paddingHorizontal: 10},
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepperLabelCol: {flex: 1, gap: 2},
  stepperBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {minWidth: GHDS_SPACING.touchChildMin, paddingHorizontal: GHDS_SPACING.s3},
  chapterPagerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  chapterPagerBtn: {
    flex: 1,
    minWidth: 120,
  },
  policyBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.touchGapMin,
  },
  policyBtn: {
    flexGrow: 1,
    minWidth: 132,
  },
});
