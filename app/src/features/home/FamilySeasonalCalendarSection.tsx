import React, {useEffect, useMemo, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {
  buildCuratedMagazineDocument,
  buildFamilySeasonalCalendar,
  buildMonthlyBookletCuration,
  type BookletCurationScope,
  type CalendarSeasonId,
  type FamilyCalendarSeasonSummary,
  type FamilyCalendarSelection,
} from '../../shared/familySeasonalCalendar';
import type {MonthlyMagazineDocument} from '../../shared/magazineLayoutCore';
import type {HanjiTransitionDirection} from '../../shared/tactileStaging';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {
  HybridCapsule,
  HybridHairline,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {StageAProgressBar} from '../../ui/stageA/Primitives';
import {HanjiSpreadTransitionView} from '../../ui/tactile/HanjiSpreadTransitionView';

function pickPreferredSeasonMonth(
  season: FamilyCalendarSeasonSummary | undefined,
  fallbackMonth?: number,
): number {
  if (!season || season.months.length === 0) {
    return fallbackMonth ?? 12;
  }
  if (fallbackMonth !== undefined) {
    const exact = season.months.find(m => m.month === fallbackMonth);
    if (exact && exact.totalMoments > 0) {
      return exact.month;
    }
  }
  const preferred =
    season.months.find(m => m.photoCount > 0 && m.sundayStoryCount > 0) ??
    season.months.find(m => m.totalMoments > 0) ??
    season.months[0];
  return preferred.month;
}

export interface FamilySeasonalCalendarSectionProps {
  readonly mode?: 'album' | 'print';
  readonly syncAdapter?: FamilySyncAdapter;
  readonly referenceNowMs?: number;
  readonly familyName?: string;
  readonly initialSelection?: FamilyCalendarSelection;
  readonly onOpenPrintStore?: (selection: FamilyCalendarSelection) => void;
  readonly onOpenCuratedSpread?: (document: MonthlyMagazineDocument) => void;
}

/**
 * 우리 집 계절 달력 & 월간 15쪽 A5 면지 소책자 자동 큐레이션 섹션 (자녀 전용).
 * - 4계절(봄·여름·가을·겨울) 및 12개월 통합 집계와 15쪽 자동 배치를 죄책감·압박 없이 보여준다.
 * - 가족 동기화 어댑터를 연결해 부모의 새 일요일 구술이나 가족 기록이 저장되면 즉시 반영한다.
 */
export function FamilySeasonalCalendarSection({
  mode = 'album',
  syncAdapter,
  referenceNowMs,
  familyName = '박영자 어머니 가족',
  initialSelection,
  onOpenPrintStore,
  onOpenCuratedSpread,
}: FamilySeasonalCalendarSectionProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [snapshot, setSnapshot] = useState(() => adapter.getSnapshot());

  useEffect(() => {
    setSnapshot(adapter.getSnapshot());
    return adapter.subscribe(setSnapshot);
  }, [adapter]);

  const calendar = useMemo(
    () =>
      buildFamilySeasonalCalendar({
        photos: snapshot.letters,
        sundayStories: snapshot.sundayArchive,
        referenceNowMs,
        targetYear: initialSelection?.year,
        familyName,
      }),
    [snapshot.letters, snapshot.sundayArchive, referenceNowMs, initialSelection?.year, familyName],
  );

  const [selectedSeasonId, setSelectedSeasonId] = useState<CalendarSeasonId>(
    initialSelection?.seasonId ?? calendar.referenceSeasonId,
  );
  const [selectedMonth, setSelectedMonth] = useState<number>(() => {
    if (initialSelection?.month !== undefined) {
      return initialSelection.month;
    }
    const initSeason = calendar.seasons.find(
      s => s.id === (initialSelection?.seasonId ?? calendar.referenceSeasonId),
    );
    return pickPreferredSeasonMonth(initSeason, calendar.referenceMonth);
  });
  const [curationScope, setCurationScope] = useState<BookletCurationScope>(
    initialSelection?.scope ?? 'month',
  );
  const [selectionYearOverride, setSelectionYearOverride] = useState<number | undefined>(
    initialSelection?.year,
  );
  const [curationDirection, setCurationDirection] = useState<HanjiTransitionDirection>('open');

  useEffect(() => {
    if (!initialSelection) {
      return;
    }
    setSelectedSeasonId(initialSelection.seasonId);
    setSelectedMonth(initialSelection.month);
    setCurationScope(initialSelection.scope);
    setSelectionYearOverride(initialSelection.year);
  }, [initialSelection]);

  const activeSeason = useMemo(
    () => calendar.seasons.find(s => s.id === selectedSeasonId) ?? calendar.seasons[3],
    [calendar.seasons, selectedSeasonId],
  );

  const activeMonthSummary = useMemo(
    () => calendar.monthsByNumber[selectedMonth] ?? activeSeason.months[0],
    [calendar.monthsByNumber, selectedMonth, activeSeason],
  );

  const curation = useMemo(
    () =>
      buildMonthlyBookletCuration(calendar, {
        scope: curationScope,
        month: activeMonthSummary.month,
        seasonId: activeSeason.id,
        year: curationScope === 'season' ? selectionYearOverride : selectionYearOverride ?? activeMonthSummary.year,
      }),
    [calendar, curationScope, activeMonthSummary.month, activeMonthSummary.year, activeSeason.id, selectionYearOverride],
  );

  const handleSelectSeason = (seasonId: CalendarSeasonId) => {
    const order: readonly CalendarSeasonId[] = ['spring', 'summer', 'autumn', 'winter'];
    const prevIdx = order.indexOf(selectedSeasonId);
    const nextIdx = order.indexOf(seasonId);
    setCurationDirection(nextIdx >= prevIdx ? 'next' : 'prev');
    setSelectedSeasonId(seasonId);
    setSelectionYearOverride(undefined);
    const targetSeason = calendar.seasons.find(s => s.id === seasonId);
    if (targetSeason) {
      setSelectedMonth(pickPreferredSeasonMonth(targetSeason));
    }
  };

  const handleSelectMonth = (month: number) => {
    setCurationDirection(month >= selectedMonth ? 'next' : 'prev');
    setSelectedMonth(month);
    setCurationScope('month');
    setSelectionYearOverride(undefined);
  };

  const handlePrimaryAction = () => {
    const activeSelection: FamilyCalendarSelection = {
      scope: curationScope,
      seasonId: activeSeason.id,
      month: activeMonthSummary.month,
      year: curation.year,
    };
    if (mode === 'print' && onOpenCuratedSpread) {
      const doc = buildCuratedMagazineDocument(curation, {familyName: calendar.familyName});
      onOpenCuratedSpread(doc);
      return;
    }
    if (onOpenPrintStore) {
      onOpenPrintStore(activeSelection);
      return;
    }
    if (onOpenCuratedSpread) {
      const doc = buildCuratedMagazineDocument(curation, {familyName: calendar.familyName});
      onOpenCuratedSpread(doc);
    }
  };

  const primaryActionLabel =
    mode === 'print'
      ? `${curationScope === 'season' ? activeSeason.label : `${activeMonthSummary.month}월`} 16쪽 펼침면 보기`
      : `${curationScope === 'season' ? activeSeason.label : `${activeMonthSummary.month}월`} 소책자 인쇄 준비`;

  return (
    <HybridToneSurface
      testID="family-seasonal-calendar-section"
      padding={18}
      gap={14}
      accessibilityLabel="우리 집 계절 달력 및 월간 16쪽 A5 한지 소책자 자동 큐레이션">
      {/* ① 헤더: 4계절 12달 통합 안내 */}
      <View style={styles.headerBlock}>
        <HybridText variant="eyebrow">우리 집 계절 달력 · 4계절 12달</HybridText>
        <HybridText variant="sectionHeading" accessibilityRole="header">
          계절마다 쌓인 가족의 하루
        </HybridText>
        <HybridText variant="cardMeta" testID="seasonal-calendar-demo-notice">
          {calendar.localDemoNotice}
        </HybridText>
      </View>

      {/* ② 4계절 탭 (봄 / 여름 / 가을 / 겨울) */}
      <View style={styles.seasonTabsRow} testID="seasonal-calendar-season-tabs">
        {calendar.seasons.map(season => {
          const isSelected = season.id === activeSeason.id;
          return (
            <HybridCapsule
              key={season.id}
              testID={`seasonal-calendar-season-${season.id}`}
              variant={isSelected ? 'pillActive' : 'hanjiPill'}
              selected={isSelected}
              label={
                season.totalMoments > 0
                  ? `${season.label} · ${season.totalMoments}`
                  : season.label
              }
              onPress={() => handleSelectSeason(season.id)}
              style={styles.seasonTabBtn}
            />
          );
        })}
      </View>

      {/* ③ 선택한 계절 한지 톤 리프트 요약 카드 (사진·목소리·일요 구술 즉각 표시) + 3개월 선택 */}
      <View
        testID="seasonal-calendar-active-season-card"
        style={styles.seasonLiftCard}>
        <HybridText variant="cardMeta" colorOverride={GHDS_COLORS.hanji.textPrimary}>
          {`${activeSeason.label} (${activeSeason.periodLabel}) · ${activeSeason.subtitle}`}
        </HybridText>
        <View style={styles.seasonCountsRow} testID="seasonal-calendar-season-counts">
          <View style={styles.seasonCountBadge}>
            <View style={styles.pineDot} />
            <HybridText
              variant="cardMeta"
              colorOverride={GHDS_COLORS.hanji.textPrimary}
              testID="seasonal-calendar-season-photo-count">
              {`사진 ${activeSeason.photoCount}장`}
            </HybridText>
          </View>
          <View style={styles.seasonCountBadge}>
            <View style={styles.waxDot} />
            <HybridText
              variant="cardMeta"
              colorOverride={GHDS_COLORS.hanji.textPrimary}
              testID="seasonal-calendar-season-voice-count">
              {`목소리 ${activeSeason.voiceCount}편`}
            </HybridText>
          </View>
          <View style={styles.seasonCountBadge}>
            <View style={styles.pineDot} />
            <HybridText
              variant="cardMeta"
              colorOverride={GHDS_COLORS.hanji.textPrimary}
              testID="seasonal-calendar-season-sunday-count">
              {`일요 구술 ${activeSeason.sundayStoryCount}편`}
            </HybridText>
          </View>
        </View>
        <HybridText variant="cardMeta" testID="seasonal-calendar-season-summary">
          {activeSeason.warmSummary}
        </HybridText>
      </View>

      <View style={styles.monthTabsRow} testID="seasonal-calendar-month-tabs">
        {activeSeason.months.map(m => {
          const isSelected = curationScope === 'month' && m.month === activeMonthSummary.month;
          return (
            <HybridCapsule
              key={m.month}
              testID={`seasonal-calendar-month-${m.month}`}
              variant={isSelected ? 'waxMini' : 'hanjiPill'}
              selected={isSelected}
              label={m.totalMoments > 0 ? `${m.monthLabel} (${m.totalMoments})` : m.monthLabel}
              onPress={() => handleSelectMonth(m.month)}
              style={styles.monthTabBtn}
            />
          );
        })}
        <HybridCapsule
          testID="seasonal-calendar-scope-season"
          variant={curationScope === 'season' ? 'waxMini' : 'hanjiPill'}
          selected={curationScope === 'season'}
          label={`${activeSeason.label} 전체`}
          onPress={() => {
            setCurationDirection('open');
            setCurationScope('season');
            setSelectionYearOverride(undefined);
          }}
          style={styles.monthTabBtn}
        />
      </View>

      <HybridHairline />

      {/* ④ 선택 월/계절 사진 · 음성 · 일요 구술 통합 현황 및 하이라이트 + 15쪽 큐레이션 보드 한지 전개 */}
      <HanjiSpreadTransitionView
        testID="seasonal-calendar-hanji-transition"
        transitionKey={`${activeSeason.id}-${curationScope}-${activeMonthSummary.month}`}
        direction={curationDirection}
        pageIndex={activeMonthSummary.month - 1}
        totalPages={12}
        style={styles.hanjiTransitionWrap}>
        <View style={styles.summaryBlock} testID="seasonal-calendar-month-summary">
        <View style={styles.summaryTitleRow}>
          <HybridText variant="eyebrow">
            {curationScope === 'season'
              ? `${activeSeason.label} 계절 통합 기록`
              : `${activeMonthSummary.monthLabel} · ${activeMonthSummary.solarTermLabel}`}
          </HybridText>
        </View>

        <View style={styles.metricsRow} testID="seasonal-calendar-metrics">
          <View style={styles.metricPill}>
            <View style={styles.pineDot} />
            <HybridText
              variant="cardMeta"
              colorOverride={GHDS_COLORS.hanji.textPrimary}
              testID="seasonal-calendar-metric-photo">
              {`사진 ${curation.sourcePhotos.length}장`}
            </HybridText>
          </View>
          <View style={styles.metricPill}>
            <View style={styles.waxDot} />
            <HybridText
              variant="cardMeta"
              colorOverride={GHDS_COLORS.hanji.textPrimary}
              testID="seasonal-calendar-metric-voice">
              {`목소리 ${curation.voiceCount}편`}
            </HybridText>
          </View>
          <View style={styles.metricPill}>
            <View style={styles.pineDot} />
            <HybridText
              variant="cardMeta"
              colorOverride={GHDS_COLORS.hanji.textPrimary}
              testID="seasonal-calendar-metric-sunday">
              {`일요 구술 ${curation.sourceSundayStories.length}편`}
            </HybridText>
          </View>
        </View>

        <HybridText variant="cardBody" testID="seasonal-calendar-warm-summary">
          {curation.warmSummary}
        </HybridText>

        {activeMonthSummary.highlightCaption && curationScope === 'month' ? (
          <View style={styles.highlightStrip}>
            <HybridText variant="cardMeta" colorOverride={GHDS_COLORS.hanji.textAccent}>
              대표 기록 한 줄
            </HybridText>
            <HybridText variant="cardTitle">{activeMonthSummary.highlightCaption}</HybridText>
          </View>
        ) : null}
      </View>

      <HybridHairline />

      {/* ⑤ 월간 16쪽 A5 한지 소책자 자동 큐레이션 보드 */}
      <View style={styles.curationBoard} testID="seasonal-calendar-curation-board">
        <View style={styles.curationHeadRow}>
          <View style={styles.curationTitleCol}>
            <HybridText testID="seasonal-calendar-curation-title" variant="eyebrow">
              {curation.title}
            </HybridText>
            <HybridText
              variant="cardTitle"
              colorOverride={GHDS_COLORS.hanji.textAccent}
              testID="seasonal-calendar-readiness-label">
              {curation.readinessLabel}
            </HybridText>
          </View>
          <HybridText
            variant="b3ProgressCount"
            testID="seasonal-calendar-curated-count">
            {`16쪽 중 ${curation.curatedCount}쪽 구성됨`}
          </HybridText>
        </View>

        <StageAProgressBar current={curation.curatedCount} total={15} />

        <HybridText variant="cardBody">{curation.readinessDescription}</HybridText>

        <View style={styles.slotGrid} testID="seasonal-calendar-slot-grid">
          {curation.slots.map(slot => {
            const isCurated = slot.status === 'curated';
            return (
              <View
                key={slot.pageNumber}
                testID={`seasonal-calendar-slot-${slot.pageNumber}`}
                style={styles.slotCard}>
                <View style={styles.slotHead}>
                  <View
                    style={isCurated ? styles.pineDot : styles.restDot}
                  />
                  <HybridText variant="cardMeta" colorOverride={GHDS_COLORS.hanji.textPrimary}>
                    {slot.slotLabel}
                  </HybridText>
                </View>
                <HybridText
                  variant="eyebrow"
                  colorOverride={
                    isCurated ? GHDS_COLORS.hanji.textAccent : GHDS_COLORS.hanji.textMuted
                  }
                  testID={`seasonal-calendar-slot-${slot.pageNumber}-status`}>
                  {slot.statusLabel}
                </HybridText>
                <HybridText variant="cardMeta" style={styles.slotExcerpt}>
                  {slot.title}
                </HybridText>
              </View>
            );
          })}
        </View>

        <HybridText variant="cardMeta">{curation.backCoverNote}</HybridText>
        <HybridText variant="cardMeta">{curation.singleCopyOrderNotice}</HybridText>

        <HybridCapsule
          testID="seasonal-calendar-open-print-btn"
          variant={mode === 'print' ? 'espresso' : 'wax'}
          icon={mode === 'print' ? 'book' : 'magazine'}
          label={primaryActionLabel}
          onPress={handlePrimaryAction}
        />
      </View>
      </HanjiSpreadTransitionView>
    </HybridToneSurface>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    gap: 4,
    flexShrink: 1,
  },
  seasonTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  seasonTabBtn: {
    flexGrow: 1,
    minWidth: 74,
  },
  seasonLiftCard: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s35,
    gap: GHDS_SPACING.s2,
    flexShrink: 1,
  },
  seasonCountsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.touchGapMin,
  },
  seasonCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingVertical: GHDS_SPACING.s1,
    paddingHorizontal: GHDS_SPACING.s3,
  },
  monthTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  monthTabBtn: {
    flexGrow: 1,
    minWidth: 72,
  },
  summaryBlock: {
    gap: 10,
    flexShrink: 1,
  },
  summaryTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.tile,
    paddingVertical: GHDS_SPACING.s2,
    paddingHorizontal: GHDS_SPACING.s3,
  },
  pineDot: {
    width: 8,
    minHeight: 8,
    borderRadius: 4,
    backgroundColor: GHDS_COLORS.hanji.accentSecondary,
  },
  waxDot: {
    width: 8,
    minHeight: 8,
    borderRadius: 4,
    backgroundColor: GHDS_COLORS.hanji.accentWarmDot,
  },
  restDot: {
    width: 8,
    minHeight: 8,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: GHDS_COLORS.hanji.textSecondary,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
  highlightStrip: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s3,
    gap: GHDS_SPACING.s1,
    flexShrink: 1,
  },
  curationBoard: {
    gap: 12,
    flexShrink: 1,
  },
  curationHeadRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  curationTitleCol: {
    gap: 2,
    flexShrink: 1,
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  slotCard: {
    flexGrow: 1,
    minWidth: 132,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s3,
    gap: GHDS_SPACING.s1,
    flexShrink: 1,
  },
  slotHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slotExcerpt: {
    flexShrink: 1,
  },
  hanjiTransitionWrap: {
    gap: 14,
  },
});
