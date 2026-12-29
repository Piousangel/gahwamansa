import React, {useEffect, useMemo, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {STAGE_A_PHOTOS} from '../../data/stageADemoData';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {PERMANENT_FAMILY_PROMISES} from '../../shared/familyPromises';
import {createDefaultMonthlyMagazine} from '../../shared/magazineLayoutCore';
import {MagazineSpreadModal} from '../../ui/stageA/MagazineSpreadModal';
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
import {CHILD_STAGE_A_TABS, type ChildTabKey} from './ChildHome';

export interface ChildPrintStoreProps {
  readonly recordedStoryCount?: number;
  readonly monthlyPhotoCount?: number;
  readonly monthlyPhotoTarget?: number;
  readonly showStandaloneTabs?: boolean;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onSelectTab?: (tab: ChildTabKey) => void;
}

const BOOK_UNIT_SINGLE = 45000;
const BOOK_PAIR_SET = 84000;
const BOOK_EXTRA_COPY = 40000;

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
 * 100% 실물 우편 출판 전용 화면 (Apple 3.1.3(e) 정합 · 에디토리얼 매거진 커버 + 16쪽 진행률).
 * - 실물 우편 배송 상품 전용이며, 디지털 화면과 100% 물리 분리.
 * - 트랙 1: 월간 종이 소식지(첫 권 ₩2,900 · 매월 1일 우편 배송 ₩11,900 · 추가 1부 +₩7,900).
 * - 트랙 2: 연간 오트밀 린넨 양장 가족 연감(1권 ₩45,000 · 2권 선물 세트 ₩84,000 · +1권당 ₩40,000).
 */
export function ChildPrintStoreScreen({
  recordedStoryCount = 12,
  monthlyPhotoCount = 12,
  monthlyPhotoTarget = 18,
  showStandaloneTabs = false,
  syncAdapter,
  onSelectTab,
}: ChildPrintStoreProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [extraRecipient, setExtraRecipient] = useState(false);
  const [bookCopies, setBookCopies] = useState(2);
  const [requestNotice, setRequestNotice] = useState<string | null>(null);
  const [spreadPreviewOpen, setSpreadPreviewOpen] = useState(false);
  const [latestSundayText, setLatestSundayText] = useState(
    () => adapter.getSnapshot().sundayArchive[0]?.editedTranscript,
  );

  useEffect(() => {
    return adapter.subscribe(snap => {
      setLatestSundayText(snap.sundayArchive[0]?.editedTranscript);
    });
  }, [adapter]);

  const magazineDoc = useMemo(
    () => createDefaultMonthlyMagazine({sundayTranscript: latestSundayText}),
    [latestSundayText],
  );

  const lifetimePromise = PERMANENT_FAMILY_PROMISES[0];
  const privacyPromise = PERMANENT_FAMILY_PROMISES[2];
  const totalBookPrice = calculateAutobiographyPrice(bookCopies);
  const monthlyRegularTotal = 11900 + (extraRecipient ? 7900 : 0);

  const header = (
    <View style={styles.headerRow}>
      <StageAText role="childHeading" tone="walnut" accessibilityRole="header">
        종이 소식지와 가족 연감
      </StageAText>
      <StageAText role="childMeta" tone="pine">
        실물 우편 배송 전용
      </StageAText>
    </View>
  );

  const footer = showStandaloneTabs ? (
    <StageATabBar
      testID="child-print-tab-bar"
      tabs={CHILD_STAGE_A_TABS}
      activeKey="print"
      onSelect={key => onSelectTab?.(key as ChildTabKey)}
    />
  ) : undefined;

  return (
    <View style={styles.rootFlex}>
      <StageAScreen testID="child-print-store" header={header} footer={footer} contentPadding={18} gap={16}>
        <StageADivider />
        {/* 트랙 1 · 월간 종이 소식지 (에디토리얼 매거진 커버 감성 + 16쪽 진행률 12/18장) */}
        <StageACard tone="white" padding={18} gap={14} testID="print-monthly-magazine-card">
          <View style={styles.mastheadBadge} testID="print-issue-masthead">
            <StageAIcon name="newspaper" size={16} color={stageAColors.walnut} />
            <StageAText role="childMeta" tone="walnut">
              {`${magazineDoc.issueLabel} · 16쪽 A5 무광 코튼지`}
            </StageAText>
          </View>

          <View style={styles.titleRow}>
            <StageAText role="childHeading" tone="primary" serif>
              월간 종이 소식지
            </StageAText>
            <StageAText role="childPrice" tone="pine">
              첫 권 ₩2,900
            </StageAText>
          </View>

          <StageAPhoto
            testID="print-magazine-photo"
            source={STAGE_A_PHOTOS.monthlyPaperMagazineSpread}
            aspectRatio={16 / 10}
            accessibilityLabel="큰 글씨 무광 코튼지로 인쇄된 월간 종이 소식지 펼침 사진"
          />

          <View style={styles.progressBlock} testID="print-magazine-progress">
            <View style={styles.titleRow}>
              <StageAText role="childMeta" tone="pine">
                {`이번 호 사진 ${monthlyPhotoCount} / ${monthlyPhotoTarget}장 모임`}
              </StageAText>
              <StageAText role="childMeta" tone="walnut">
                16쪽 편집 준비 완료
              </StageAText>
            </View>
            <StageAProgressBar current={monthlyPhotoCount} total={monthlyPhotoTarget} />
          </View>

          <StageAText role="childBody" tone="primary">
            매월 1일 큰 글씨 16쪽 무광 코튼지 · 가족 사진 최대 24장 자동 편집 · 종이 위 음성 QR · 우체국 준등기
          </StageAText>

          <StageACard tone="paper" padding={12} gap={8}>
            <StageAText role="childMeta" tone="walnut">
              인쇄 전 16쪽 전체 펼침면과 종이 위 음성 QR을 직접 펼쳐 볼 수 있어요
            </StageAText>
            <StageAButton
              testID="print-open-spread-preview"
              label="16쪽 펼침면 미리보기"
              icon="book"
              variant="outline"
              minHeight={50}
              elder={false}
              onPress={() => setSpreadPreviewOpen(true)}
            />
          </StageACard>

          <StageACard tone="sage" padding={12} gap={4}>
            <StageAText role="childMeta" tone="pine">
              {extraRecipient
                ? '· 첫 권 체험 ₩2,900 (친정·시댁 추가 1부는 다음 달부터 +₩7,900 적용) · 첫 권 종이 탁상 거치대 동봉'
                : '· 첫 권 체험 ₩2,900 · 첫 권 종이 탁상 거치대 동봉'}
            </StageAText>
            <StageAText role="childMeta" tone="pine">
              {`· 첫 권 체험 후 매월 ${formatWon(monthlyRegularTotal)} 안전결제 · 배송지 입력 후 언제든 1탭 중단`}
            </StageAText>
          </StageACard>

          <StageAButton
            testID="print-extra-recipient-toggle"
            label={extraRecipient ? '친정·시댁 추가 1부 포함 (+₩7,900)' : '친정·시댁 추가 1부 함께 보내기 (+₩7,900)'}
            variant="paper"
            selected={extraRecipient}
            minHeight={46}
            elder={false}
            onPress={() => setExtraRecipient(v => !v)}
          />

          <StageAButton
            testID="print-magazine-cta"
            label="첫 권 ₩2,900 체험 신청하기"
            icon="newspaper"
            variant="pine"
            minHeight={54}
            elder={false}
            onPress={() => setRequestNotice('곧 우편 신청을 열어 드려요. 알림 신청을 남겨 주세요')}
          />
        </StageACard>

        <StageADivider />

        {/* 트랙 2 · 연간 오트밀 린넨 양장 가족 연감 */}
        <StageACard tone="white" padding={18} gap={14} testID="print-annual-autobiography-card">
          <View style={styles.titleRow}>
            <StageAText role="childHeading" tone="primary" serif>
              연간 오트밀 린넨 양장 가족 연감
            </StageAText>
          </View>

          <StageAPhoto
            testID="print-autobiography-photo"
            source={STAGE_A_PHOTOS.oatmealLinenAutobiography}
            aspectRatio={16 / 10}
            accessibilityLabel="오트밀 린넨 하드커버로 제본된 연간 가족 연감 사진"
          />

          <View style={styles.progressBlock} testID="print-story-progress">
            <StageAText role="childMeta" tone="pine">
              {`현재 ${recordedStoryCount}/52편 기록됨 (12편부터 미니 양장본 제작 가능)`}
            </StageAText>
            <StageAProgressBar current={recordedStoryCount} total={52} />
          </View>

          <StageAText role="childBody" tone="primary">
            부모님의 일요일 구술 이야기를 120~140쪽 120g 모조지 양장본으로 엮어 드립니다. 인쇄 전 최종 교열 후 합포장 무료 배송됩니다.
          </StageAText>

          <View style={styles.tierChoiceRow}>
            <StageAButton
              testID="print-book-1copy"
              label="1권 ₩45,000"
              variant={bookCopies === 1 ? 'pine' : 'paper'}
              selected={bookCopies === 1}
              minHeight={48}
              elder={false}
              onPress={() => setBookCopies(1)}
              style={styles.flexOne}
            />
            <StageAButton
              testID="print-book-2copies"
              label="2권 선물 세트 ₩84,000"
              variant={bookCopies === 2 ? 'pine' : 'paper'}
              selected={bookCopies === 2}
              minHeight={48}
              elder={false}
              onPress={() => setBookCopies(2)}
              style={styles.flexOne}
            />
          </View>

          <View style={styles.stepperRow} testID="print-book-stepper">
            <View style={styles.stepperLabelCol}>
              <StageAText role="childBody" tone="walnut">
                {`제작 수량 ${bookCopies}권`}
              </StageAText>
              <StageAText role="childMeta" tone="muted">
                추가 +1권당 ₩40,000
              </StageAText>
            </View>
            <View style={styles.stepperBtns}>
              <StageAButton
                testID="print-book-minus"
                label="−"
                variant="paper"
                minHeight={44}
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
                minHeight={44}
                elder={false}
                onPress={() => setBookCopies(c => Math.min(10, c + 1))}
                style={styles.stepBtn}
              />
            </View>
          </View>

          <StageACard tone="walnutSoft" padding={12} gap={4} testID="print-promises-box">
            <StageAText role="childMeta" tone="walnut">
              {`· ${lifetimePromise.shortBadge} · 멤버십 없이도 영구 보관`}
            </StageAText>
            <StageAText role="childMeta" tone="walnut">
              {`· ${privacyPromise.shortBadge}`}
            </StageAText>
          </StageACard>

          <StageAButton
            testID="print-book-cta"
            label={`${bookCopies}권 ${formatWon(totalBookPrice)} 안전결제로 신청하기`}
            icon="book"
            variant="walnut"
            minHeight={54}
            elder={false}
            onPress={() =>
              setRequestNotice('곧 우편 신청을 열어 드려요. 알림 신청을 남겨 주세요')
            }
          />

          {requestNotice ? (
            <StageAText role="childMeta" tone="pine" align="center" testID="print-request-notice">
              {requestNotice}
            </StageAText>
          ) : null}
        </StageACard>
      </StageAScreen>

      <MagazineSpreadModal
        visible={spreadPreviewOpen}
        document={magazineDoc}
        initialSpreadIndex={1}
        onClose={() => setSpreadPreviewOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rootFlex: {flex: 1},
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mastheadBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: stageAColors.walnutSoft,
    borderWidth: 1,
    borderColor: stageAColors.border,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  progressBlock: {gap: 6},
  tierChoiceRow: {flexDirection: 'row', gap: 8},
  flexOne: {flex: 1, paddingHorizontal: 10},
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepperLabelCol: {
    flex: 1,
    gap: 2,
  },
  stepperBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {minWidth: 44, paddingHorizontal: 12},
});
