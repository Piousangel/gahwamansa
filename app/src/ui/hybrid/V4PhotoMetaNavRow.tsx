import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {BackTurn, PageTurn} from '../../components/icons/HybridEditorialIcons';
import {GHDS_COLORS} from '../../design-system';
import {GhdsText} from '../ghds/GhdsText';
import {hapticKeyTap} from '../haptic';

export interface V4PhotoMetaNavRowProps {
  readonly senderDateText: string;
  readonly currentIndex: number;
  readonly totalCount: number;
  readonly stacked?: boolean;
  readonly extraLargeFont?: boolean;
  readonly onPrev: () => void;
  readonly onNext: () => void;
}

/**
 * 가화만사성 v4.1 — 사진 바깥 메타 행 탐색 (P0-3 · P1 축 3/6).
 * - 작성자·날짜와 사진 번호(`1 / 11`)를 구조적으로 분리해 1.5x/2.0x 분수 절단·행두 가운뎃점(`·`) 원천 차단.
 * - 좌우 `<` / `>` 테두리 박스 및 불일치 도트(8개 vs 11장) 전면 제거로 8중 박스 다이어트.
 */
export function V4PhotoMetaNavRow({
  senderDateText,
  currentIndex,
  totalCount,
  stacked = false,
  extraLargeFont = false,
  onPrev,
  onNext,
}: V4PhotoMetaNavRowProps) {
  const counterLabel = `${currentIndex + 1} / ${totalCount}`;
  const useStacked = stacked && !extraLargeFont;
  const metaMaxScale = extraLargeFont ? 1.25 : undefined;

  return (
    <View testID="living-frame-meta-nav" style={styles.row}>
      <Pressable
        testID="living-frame-prev"
        accessibilityRole="button"
        accessibilityLabel="이전 장"
        onPress={() => {
          hapticKeyTap();
          onPrev();
        }}
        style={({pressed}) => [styles.navBtn, pressed ? styles.navBtnPressed : null]}>
        <BackTurn size={20} color={GHDS_COLORS.hanji.textSecondary} weight="bold" />
      </Pressable>

      <View
        style={[
          styles.center,
          extraLargeFont
            ? styles.centerCompactSingleLine
            : useStacked
              ? styles.centerStacked
              : styles.centerInline,
        ]}>
        <GhdsText
          testID="living-frame-sender-date"
          role="elderMeta"
          tone="secondary"
          align="center"
          numberOfLines={extraLargeFont ? 1 : undefined}
          maxFontSizeMultiplier={metaMaxScale}
          style={styles.metaText}>
          {senderDateText}
        </GhdsText>
        {!useStacked ? (
          <GhdsText
            role="elderMeta"
            tone="secondary"
            align="center"
            maxFontSizeMultiplier={metaMaxScale}
            style={styles.sepDot}
            accessibilityRole="none">
            ·
          </GhdsText>
        ) : null}
        <GhdsText
          testID="living-frame-counter"
          role="elderMeta"
          tone="secondary"
          align="center"
          numberOfLines={1}
          maxFontSizeMultiplier={metaMaxScale}
          style={styles.counterToken}>
          {counterLabel}
        </GhdsText>
      </View>

      <Pressable
        testID="living-frame-next"
        accessibilityRole="button"
        accessibilityLabel="다음 장"
        onPress={() => {
          hapticKeyTap();
          onNext();
        }}
        style={({pressed}) => [styles.navBtn, pressed ? styles.navBtnPressed : null]}>
        <PageTurn size={20} color={GHDS_COLORS.hanji.textSecondary} weight="bold" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 4,
    width: '100%',
  },
  navBtn: {
    width: 44,
    height: 44,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: 'transparent',
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  navBtnPressed: {
    opacity: 0.65,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerInline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 6,
    rowGap: 2,
  },
  centerCompactSingleLine: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    columnGap: 4,
  },
  centerStacked: {
    flexDirection: 'column',
    gap: 2,
  },
  metaText: {
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  sepDot: {
    flexShrink: 0,
  },
  counterToken: {
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
});
