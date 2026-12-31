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
 * 우리 집 계절 달력 & 16쪽 A5 한지 소책자 자동 큐레이션 (GHDS v2.0 · G3-06).
 * - 동일 수치 4회 반복 → 계절 제목 옆 인라인 1회로 압축.
 * - 3단 중첩 박스 → 0중첩 보더리스 한지 원장 + 0.5pt 헤어라인.
 * - '전체'를 월 1줄 선택에 흡수, 2027-01-01 기준 4계절 0-빈계절 & 16쪽 정본 통일 100% 보존.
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
        year:
          curationScope === 'season'
            ? selectionYearOverride
            : selectionYearOverride ?? activeMonthSummary.year,
      }),
    [
      calendar,
      curationScope,
      activeMonthSummary.month,
      activeMonthSummary.year,
      activeSeason.id,
      selectionYearOverride,
    ],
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
    <View
      testID="family-seasonal-calendar-section"
      style={styles.sectionRoot}
      accessibilityLabel="우리 집 계절 달력 및 월간 16쪽 A5 한지 소책자 자동 큐레이션">
      {/* ① 4계절 1줄 선택 */}
      <View style={styles.seasonTabsRow} testID="seasonal-calendar-season-tabs">
        {calendar.seasons.map(season => {
          const isSelected = season.id === activeSeason.id;
          return (
            <HybridCapsule
              key={season.id}
              testID={`seasonal-calendar-season-${season.id}`}
              variant={isSelected ? 'pillActive' : 'pill'}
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

      {/* ② 보더리스 단일 계절 요약 (중복 숫자 1회로 압축, 중첩 박스 0건) */}
      <View
        testID="seasonal-calendar-active-season-card"
        style={styles.seasonSummaryFlat}>
        <View style={styles.seasonTitleInline}>
          <HybridText variant="sectionHeading" accessibilityRole="header">
            {activeSeason.label}
          </HybridText>
          <View style={styles.inlineCountsRow} testID="seasonal-calendar-season-counts">
            <HybridText
              variant="cardMeta"
              colorOverride={GHDS_COLORS.hanji.textPrimary}
              testID="seasonal-calendar-season-photo-count">
              {`사진 ${activeSeason.photoCount}장`}
            </HybridText>
            <HybridText variant="cardMeta">·</HybridText>
            <HybridText
              variant="cardMeta"
              colorOverride={GHDS_COLORS.hanji.textPrimary}
              testID="seasonal-calendar-season-voice-count">
              {`목소리 ${activeSeason.voiceCount}편`}
            </HybridText>
            <HybridText variant="cardMeta">·</HybridText>
            <HybridText
              variant="cardMeta"
              colorOverride={GHDS_COLORS.hanji.textPrimary}
              testID="seasonal-calendar-season-sunday-count">
              {`일요 구술 ${activeSeason.sundayStoryCount}편`}
            </HybridText>
          </View>
        </View>
        <HybridText variant="cardMeta" testID="seasonal-calendar-demo-notice">
          {`${activeSeason.subtitle} · ${calendar.localDemoNotice}`}
        </HybridText>
      </View>

      {/* ③ 월 선택 1줄 (전체 흡수) */}
      <View style={styles.monthTabsRow} testID="seasonal-calendar-month-tabs">
        {activeSeason.months.map(m => {
          const isSelected = curationScope === 'month' && m.month === activeMonthSummary.month;
          return (
            <HybridCapsule
              key={m.month}
              testID={`seasonal-calendar-month-${m.month}`}
              variant={isSelected ? 'waxMini' : 'pill'}
              selected={isSelected}
              label={m.totalMoments > 0 ? `${m.monthLabel} (${m.totalMoments})` : m.monthLabel}
              onPress={() => handleSelectMonth(m.month)}
              style={styles.monthTabBtn}
            />
          );
        })}
        <HybridCapsule
          testID="seasonal-calendar-scope-season"
          variant={curationScope === 'season' ? 'waxMini' : 'pill'}
          selected={curationScope === 'season'}
          label="전체"
          onPress={() => {
            setCurationDirection('open');
            setCurationScope('season');
            setSelectionYearOverride(undefined);
          }}
          style={styles.monthTabBtn}
        />
      </View>

      <HybridHairline />

      {/* ④ 선택 월/계절 큐레이션 (중복 문장 0건 · 중첩 박스 0건) */}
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
            <View style={styles.metricsRow} testID="seasonal-calendar-metrics">
              <HybridText
                variant="cardMeta"
                colorOverride={GHDS_COLORS.hanji.textSecondary}
                testID="seasonal-calendar-metric-photo">
                {`사진 ${curation.sourcePhotos.length}장`}
              </HybridText>
              <HybridText variant="cardMeta">·</HybridText>
              <HybridText
                variant="cardMeta"
                colorOverride={GHDS_COLORS.hanji.textSecondary}
                testID="seasonal-calendar-metric-voice">
                {`목소리 ${curation.voiceCount}편`}
              </HybridText>
              <HybridText variant="cardMeta">·</HybridText>
              <HybridText
                variant="cardMeta"
                colorOverride={GHDS_COLORS.hanji.textSecondary}
                testID="seasonal-calendar-metric-sunday">
                {`일요 구술 ${curation.sourceSundayStories.length}편`}
              </HybridText>
            </View>
          </View>

          {activeMonthSummary.highlightCaption && curationScope === 'month' ? (
            <View style={styles.highlightFlat}>
              <HybridText variant="cardMeta" colorOverride={GHDS_COLORS.hanji.textAccent}>
                대표 기록 한 줄
              </HybridText>
              <HybridText variant="cardTitle">{activeMonthSummary.highlightCaption}</HybridText>
            </View>
          ) : null}
        </View>

        <HybridHairline />

        {/* ⑤ 16쪽 A5 한지 소책자 자동 큐레이션 보드 */}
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
                    <View style={isCurated ? styles.pineDot : styles.restDot} />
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
    </View>
  );
}

const styles = StyleSheet.create({
  sectionRoot: {
    gap: GHDS_SPACING.s4,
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
  seasonSummaryFlat: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    gap: GHDS_SPACING.s1,
    flexShrink: 1,
  },
  seasonTitleInline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  inlineCountsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  monthTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  monthTabBtn: {
    flexGrow: 1,
    minWidth: 68,
  },
  summaryBlock: {
    gap: GHDS_SPACING.s3,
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
    alignItems: 'center',
    gap: 12,
  },
  pineDot: {
    width: 8,
    minHeight: 8,
    borderRadius: 4,
    backgroundColor: GHDS_COLORS.hanji.accentSecondary,
  },
  restDot: {
    width: 8,
    minHeight: 8,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: GHDS_COLORS.hanji.textSecondary,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
  highlightFlat: {
    gap: GHDS_SPACING.s1,
    paddingVertical: GHDS_SPACING.s1,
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
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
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
