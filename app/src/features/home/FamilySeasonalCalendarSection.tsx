import React, {useEffect, useMemo, useState} from 'react';
import {StyleSheet, View, type ImageSourcePropType} from 'react-native';
import {STAGE_A_PHOTOS} from '../../data/stageADemoData';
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
import {GHDS_COLORS, GHDS_SPACING} from '../../design-system';
import {
  HybridCapsule,
  HybridHairline,
  HybridText,
} from '../../ui/hybrid/HybridPrimitives';
import {V4AlbumSlotCard} from '../../ui/hybrid/V4AlbumSlotCard';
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
  readonly onCurationChange?: (curatedCount: number) => void;
  readonly onOpenPrintStore?: (selection: FamilyCalendarSelection) => void;
  readonly onOpenCuratedSpread?: (document: MonthlyMagazineDocument) => void;
}

/**
 * 우리 집 계절 달력 & 16쪽 A5 한지 소책자 비주얼 앨범 뷰 — v4.1 (P0-5 해소).
 * - 실제 가족 사진 썸네일 미리보기 카드(V4AlbumSlotCard) 전면 도입(사진 0장 텍스트 대시보드 폐기).
 * - 계절·월 선택 스타일 1종 통일(플랫 테라코타 #762A18 / 소프트 #EFE7DC · 검정/그림자 혼용 0건).
 * - 숫자 표기 단일화(`겨울 7`, `12월 7`) 및 중앙 텍스트 수프 50% 다이어트.
 */
export function FamilySeasonalCalendarSection({
  mode = 'album',
  syncAdapter,
  referenceNowMs,
  familyName,
  initialSelection,
  onCurationChange,
  onOpenPrintStore,
  onOpenCuratedSpread,
}: FamilySeasonalCalendarSectionProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [snapshot, setSnapshot] = useState(() => adapter.getSnapshot());
  const resolvedFamilyName = familyName ?? snapshot.familyProfile?.familyName ?? '우리 집 가족';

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
        familyName: resolvedFamilyName,
      }),
    [
      snapshot.letters,
      snapshot.sundayArchive,
      referenceNowMs,
      initialSelection?.year,
      resolvedFamilyName,
    ],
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

  useEffect(() => {
    onCurationChange?.(curation.curatedCount);
  }, [curation.curatedCount, onCurationChange]);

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

  const resolvedSlotPhotos = useMemo(() => {
    const distinctPool: ImageSourcePropType[] = [];
    const pushUnique = (photo: ImageSourcePropType | undefined) => {
      if (photo !== undefined && !distinctPool.includes(photo)) {
        distinctPool.push(photo);
      }
    };
    for (const p of curation.sourcePhotos) {
      pushUnique(p.photo);
    }
    // H-1: 계절별 폴백 사진 풀 분리 (겨울호에 가을 은행나무 사진 ginkgoPark 절대 배정 금지)
    pushUnique(STAGE_A_PHOTOS.seochonFilm);
    pushUnique(STAGE_A_PHOTOS.tangerineFilm);
    pushUnique(STAGE_A_PHOTOS.homemadeLunch);
    pushUnique(STAGE_A_PHOTOS.sundayMorningTeacup);
    if (activeSeason.id === 'autumn') {
      pushUnique(STAGE_A_PHOTOS.ginkgoPark);
    }

    const used = new Set<ImageSourcePropType>();
    let curatedCursor = 0;
    return curation.slots.map(slot => {
      // 2쪽 여는 차례(opening_letter)는 사진(귤 등)을 억지로 매핑하지 않고 단정한 차례 카드 표기로 유지한다
      if (slot.status !== 'curated' || slot.role === 'opening_letter') {
        return undefined;
      }
      let chosen: ImageSourcePropType | undefined;
      if (slot.photo !== undefined && !used.has(slot.photo)) {
        chosen = slot.photo;
      } else {
        chosen =
          distinctPool.find(candidate => !used.has(candidate)) ??
          distinctPool[curatedCursor % distinctPool.length];
      }
      if (chosen !== undefined) {
        used.add(chosen);
      }
      curatedCursor += 1;
      return chosen;
    });
  }, [activeSeason.id, curation.slots, curation.sourcePhotos]);

  return (
    <View
      testID="family-seasonal-calendar-section"
      style={styles.sectionRoot}
      accessibilityLabel="우리 집 계절 달력 및 월간 16쪽 A5 한지 소책자 자동 큐레이션">
      {/* ① 4계절 1줄 선택 (단일 플랫 테라코타 선택 문법 + 통일된 숫자 표기 `겨울 7`) */}
      <View style={styles.seasonTabsRow} testID="seasonal-calendar-season-tabs">
        {calendar.seasons.map(season => {
          const isSelected = season.id === activeSeason.id;
          return (
            <HybridCapsule
              key={season.id}
              testID={`seasonal-calendar-season-${season.id}`}
              variant={isSelected ? 'pillTerracotta' : 'pill'}
              selected={isSelected}
              label={
                season.totalMoments > 0
                  ? `${season.label} ${season.totalMoments}`
                  : season.label
              }
              onPress={() => handleSelectSeason(season.id)}
              style={styles.seasonTabBtn}
            />
          );
        })}
      </View>

      {/* ② 월 선택 1줄 (동일한 플랫 테라코타 선택 문법 + 통일된 숫자 표기 `12월 7`) */}
      <View style={styles.monthTabsRow} testID="seasonal-calendar-month-tabs">
        {activeSeason.months.map(m => {
          const isSelected = curationScope === 'month' && m.month === activeMonthSummary.month;
          return (
            <HybridCapsule
              key={m.month}
              testID={`seasonal-calendar-month-${m.month}`}
              variant={isSelected ? 'pillTerracotta' : 'pill'}
              selected={isSelected}
              label={m.totalMoments > 0 ? `${m.monthLabel} ${m.totalMoments}` : m.monthLabel}
              onPress={() => handleSelectMonth(m.month)}
              style={styles.monthTabBtn}
            />
          );
        })}
        <HybridCapsule
          testID="seasonal-calendar-scope-season"
          variant={curationScope === 'season' ? 'pillTerracotta' : 'pill'}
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

      {/* ③ 콤팩트 단일 계절 요약 헤더 (7줄 텍스트 수프 → 1줄 헤더 압축) */}
      <View
        testID="seasonal-calendar-active-season-card"
        style={styles.seasonSummaryFlat}>
        <View style={styles.seasonTitleInline}>
          <HybridText variant="sectionHeading" accessibilityRole="header">
            {curationScope === 'season'
              ? `${activeSeason.label} 전체`
              : `${activeMonthSummary.monthLabel} · ${activeSeason.label}`}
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
      </View>

      <HybridHairline />

      {/* ④ 비주얼 16쪽 소책자 요약 + 실제 가족 사진 썸네일 그리드 */}
      <HanjiSpreadTransitionView
        testID="seasonal-calendar-hanji-transition"
        transitionKey={`${activeSeason.id}-${curationScope}-${activeMonthSummary.month}`}
        direction={curationDirection}
        pageIndex={activeMonthSummary.month - 1}
        totalPages={12}
        style={styles.hanjiTransitionWrap}>
        <View style={styles.curationBoard} testID="seasonal-calendar-curation-board">
          <View style={styles.curationHeadRow}>
            <View style={styles.curationTitleCol}>
              <HybridText testID="seasonal-calendar-curation-title" variant="eyebrow">
                {curation.title}
              </HybridText>
              <HybridText
                variant="cardMeta"
                colorOverride={GHDS_COLORS.hanji.textPrimary}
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

          <View style={styles.slotGrid} testID="seasonal-calendar-slot-grid">
            {curation.slots.map((slot, idx) => {
              const isCurated = slot.status === 'curated';
              const resolvedPhoto = resolvedSlotPhotos[idx];
              return (
                <V4AlbumSlotCard
                  key={slot.pageNumber}
                  testID={`seasonal-calendar-slot-${slot.pageNumber}`}
                  pageNumber={slot.pageNumber}
                  isCurated={isCurated}
                  statusLabel={slot.statusLabel}
                  title={slot.title}
                  photo={resolvedPhoto}
                  photoAlt={slot.photoAlt}
                />
              );
            })}
          </View>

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
    gap: GHDS_SPACING.s35,
  },
  seasonTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  seasonTabBtn: {
    flexGrow: 1,
    minWidth: 72,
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
  hanjiTransitionWrap: {
    gap: 12,
  },
});
