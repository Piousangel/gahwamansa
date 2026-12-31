import React, {useMemo, useState} from 'react';
import {Platform, StyleSheet, View, type ViewStyle} from 'react-native';
import {
  MILESTONE_BOOKLET_COVERS,
  buildMilestoneBookletCoverSpec,
  recommendUpcomingMilestone,
  resolveTargetYearForMilestone,
  type MilestoneBookletCoverSpec,
  type MilestoneBookletId,
} from '../../shared/milestoneBookletCovers';
import type {HanjiTransitionDirection} from '../../shared/tactileStaging';
import {GHDS_ELEVATION, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {hybridFontStyle} from '../../theme/typography';
import {HybridCapsule, HybridText, HybridToneSurface} from '../../ui/hybrid/HybridPrimitives';
import {StageAPhoto} from '../../ui/stageA/Primitives';
import {HanjiSpreadTransitionView} from '../../ui/tactile/HanjiSpreadTransitionView';

export interface MilestoneCoverShowcaseProps {
  readonly familyName?: string;
  readonly referenceDate?: Date | number | string | null;
  readonly initialMilestoneId?: MilestoneBookletId;
  readonly reduceMotionOverride?: boolean;
  readonly onSelectMilestone?: (spec: MilestoneBookletCoverSpec) => void;
  readonly onOpenMilestoneBooklet?: (spec: MilestoneBookletCoverSpec) => void;
}

const MILESTONE_ORDER: readonly MilestoneBookletId[] = [
  'seollal',
  'parents_day',
  'chuseok',
  'birthday',
];

/**
 * 한국 가족 4대 기념일(설날 · 어버이날 · 추석 · 생신) 특별 16쪽 한지 표지 선택 및 펼침 미리보기 연출 (자녀 전용).
 * - 4대 기념일 선택 칩(48dp+, >= 12dp 간격, 360dp flexWrap 안전, TalkBack 독립 포커스).
 * - 칩 전환 시 HanjiSpreadTransitionView 동적 방향 전환으로 A5 면지 표지 카드가 책장처럼 펼쳐진다.
 * - 2.0x 시니어 가독성을 위해 제호·제목·헌사는 가로 큰글씨로 배치하고 2글자 세로 낙관 인장을 결합한다.
 */
export function MilestoneCoverShowcase({
  familyName = '박영자 어머니 가족',
  referenceDate,
  initialMilestoneId,
  reduceMotionOverride,
  onSelectMilestone,
  onOpenMilestoneBooklet,
}: MilestoneCoverShowcaseProps) {
  const recommendation = useMemo(
    () => recommendUpcomingMilestone(referenceDate),
    [referenceDate],
  );

  const [selectedId, setSelectedId] = useState<MilestoneBookletId>(
    initialMilestoneId ?? recommendation.milestoneId,
  );
  const [transitionDirection, setTransitionDirection] =
    useState<HanjiTransitionDirection>('open');

  const selectedIndex = Math.max(0, MILESTONE_ORDER.indexOf(selectedId));

  const coverSpec = useMemo(
    () =>
      buildMilestoneBookletCoverSpec(selectedId, {
        familyName,
        year: resolveTargetYearForMilestone(selectedId, referenceDate),
        referenceDate,
      }),
    [selectedId, familyName, referenceDate],
  );

  const handleSelectChip = (nextId: MilestoneBookletId) => {
    const prevIdx = MILESTONE_ORDER.indexOf(selectedId);
    const nextIdx = MILESTONE_ORDER.indexOf(nextId);
    setTransitionDirection(nextIdx > prevIdx ? 'next' : nextIdx < prevIdx ? 'prev' : 'open');
    setSelectedId(nextId);
    const nextSpec = buildMilestoneBookletCoverSpec(nextId, {
      familyName,
      year: resolveTargetYearForMilestone(nextId, referenceDate),
      referenceDate,
    });
    onSelectMilestone?.(nextSpec);
  };

  const {palette} = coverSpec.theme;

  return (
    <HybridToneSurface testID="milestone-cover-showcase" padding={18} gap={14}>
      <View style={styles.headerBlock}>
        <HybridText variant="eyebrow">
          한국 가족 4대 기념일 특별 표지 · 16쪽 A5 한지
        </HybridText>
        <HybridText variant="sectionHeading" accessibilityRole="header">
          기념일에 맞춰 고르는 특별 한지 표지
        </HybridText>
        <HybridText variant="cardMeta" testID="milestone-upcoming-reason">
          {`다가오는 기념일 추천 · ${recommendation.reason}`}
        </HybridText>
      </View>

      {/* 4대 기념일 선택 칩 (48dp+, >= 12dp 간격, 360dp flexWrap 안전, TalkBack 독립 포커스) */}
      <View style={styles.chipsRow} testID="milestone-cover-chips">
        {MILESTONE_BOOKLET_COVERS.map(theme => {
          const isSelected = theme.id === selectedId;
          const isRecommended = theme.id === recommendation.milestoneId;
          return (
            <HybridCapsule
              key={theme.id}
              testID={`milestone-chip-${theme.id}`}
              variant={isSelected ? 'pillActive' : 'hanjiPill'}
              selected={isSelected}
              label={isRecommended ? `${theme.label} · 추천` : theme.label}
              accessibilityLabel={`${theme.label} 특별 표지${isRecommended ? ', 다가오는 기념일 추천' : ''}`}
              onPress={() => handleSelectChip(theme.id)}
              style={styles.chipBtn}
            />
          );
        })}
      </View>

      {/* 16쪽 A5 면지 표지 실물 비율 카드 + 한지 펼침 이징 전환 */}
      <HanjiSpreadTransitionView
        testID="milestone-cover-hanji-transition"
        transitionKey={`${coverSpec.milestoneId}-${coverSpec.year}`}
        direction={transitionDirection}
        pageIndex={selectedIndex}
        totalPages={MILESTONE_BOOKLET_COVERS.length}
        reduceMotionOverride={reduceMotionOverride}>
        <View
          testID="milestone-cover-card"
          style={[
            styles.coverCard,
            {backgroundColor: palette.surface},
            Platform.OS === 'web'
              ? ({boxShadow: GHDS_ELEVATION.milestoneCoverCard.webShadow} as ViewStyle)
              : styles.coverCardElevation,
          ]}>
          {/* 좌철 한지 제본 책등 라인 */}
          <View
            accessible={false}
            style={[styles.spineRibbon, {backgroundColor: palette.spineAccent}]}
          />

          <View style={styles.coverContent}>
            <View style={styles.coverTopRow}>
              <View style={styles.badgeSealGroup}>
                {/* 2글자 세로 낙관 인장 (장식용, TalkBack 분절 방지) */}
                <View
                  testID="milestone-cover-vertical-seal"
                  accessible={false}
                  style={[styles.verticalSealBox, {backgroundColor: palette.sealBg}]}>
                  <HybridText
                    variant="eyebrow"
                    align="center"
                    colorOverride={palette.sealInk}>
                    {coverSpec.sealStamp}
                  </HybridText>
                </View>
                <View style={[styles.sealBadge, {backgroundColor: palette.sealBg}]}>
                  <HybridText
                    variant="eyebrow"
                    testID="milestone-cover-card-badge"
                    colorOverride={palette.sealInk}>
                    {coverSpec.theme.shortBadge}
                  </HybridText>
                </View>
              </View>
              <HybridText
                variant="sectionHeading"
                testID="milestone-cover-vertical-title"
                colorOverride={palette.accentInk}
                style={styles.verticalTitleSpacing}>
                {coverSpec.verticalTitle}
              </HybridText>
            </View>

            <View
              accessible={false}
              style={[
                styles.ornamentBar,
                {
                  backgroundColor: palette.ornamentStroke,
                  opacity: palette.ornamentAlpha,
                },
              ]}
            />

            <HybridText
              variant="b3Eyebrow"
              testID="milestone-cover-issue-line"
              colorOverride={palette.accentInk}>
              {`${coverSpec.year}년 · ${coverSpec.familyName}`}
            </HybridText>

            <HybridText
              variant="b2Caption"
              align="left"
              testID="milestone-cover-card-title"
              accessibilityRole="header"
              colorOverride={palette.titleInk}
              style={styles.coverTitleSerif}>
              {coverSpec.title}
            </HybridText>

            <StageAPhoto
              testID="milestone-cover-card-photo"
              source={coverSpec.heroPhoto}
              aspectRatio={4 / 3}
              radius={10}
              accessibilityLabel={coverSpec.heroPhotoAlt}
            />

            <View style={[styles.dedicationMat, {backgroundColor: palette.innerMat}]}>
              <HybridText variant="eyebrow" colorOverride={palette.accentInk}>
                가족의 헌사 · 1쪽 표지 수록
              </HybridText>
              <HybridText
                variant="b2Body"
                testID="milestone-cover-card-dedication"
                colorOverride={palette.bodyInk}
                style={styles.dedicationSerif}>
                {`“${coverSpec.dedication}”`}
              </HybridText>
            </View>

            <View style={styles.colophonRow}>
              <HybridText variant="cardMeta" colorOverride={palette.bodyInk}>
                {`${coverSpec.theme.editorialToneNote} · ${coverSpec.paperSpecLabel}`}
              </HybridText>
            </View>
          </View>
        </View>
      </HanjiSpreadTransitionView>

      <HybridText variant="cardMeta" testID="milestone-single-copy-notice">
        {coverSpec.singleCopyNotice}
      </HybridText>

      <HybridCapsule
        testID="milestone-open-booklet-btn"
        variant="espresso"
        icon="book"
        label="이 표지로 16쪽 소책자 펼쳐보기"
        onPress={() => onOpenMilestoneBooklet?.(coverSpec)}
      />
    </HybridToneSurface>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    gap: 6,
    flexShrink: 1,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  chipBtn: {
    flexGrow: 1,
    minWidth: 74,
  },
  coverCard: {
    flexDirection: 'row',
    borderRadius: GHDS_RADIUS.surface,
    overflow: 'hidden',
    width: '100%',
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
  },
  coverCardElevation: {
    elevation: GHDS_ELEVATION.milestoneCoverCard.androidElevation,
  },
  spineRibbon: {
    minWidth: GHDS_SPACING.s2,
  },
  coverContent: {
    flex: 1,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s3,
  },
  coverTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s3,
  },
  badgeSealGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
    flexShrink: 1,
  },
  verticalSealBox: {
    borderRadius: GHDS_RADIUS.sealMini,
    paddingHorizontal: 7,
    paddingVertical: GHDS_SPACING.s1,
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealBadge: {
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: 6,
  },
  verticalTitleSpacing: {
    letterSpacing: 1.4,
    flexShrink: 1,
  },
  ornamentBar: {
    minHeight: 2,
    width: '100%',
    borderRadius: GHDS_RADIUS.edgeCue,
  },
  coverTitleSerif: {
    ...hybridFontStyle('serifBold'),
  },
  dedicationMat: {
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s35,
    gap: 6,
  },
  dedicationSerif: {
    ...hybridFontStyle('serifRegular'),
  },
  colophonRow: {
    paddingTop: 2,
  },
});
