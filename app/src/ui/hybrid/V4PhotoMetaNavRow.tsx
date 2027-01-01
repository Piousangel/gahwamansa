import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {BackTurn, PageTurn} from '../../components/icons/HybridEditorialIcons';
import {GHDS_COLORS} from '../../design-system';
import {GhdsText} from '../ghds/GhdsText';
import {hapticKeyTap} from '../haptic';

export interface V4PhotoMetaNavRowProps {
  readonly metaText: string;
  readonly currentIndex: number;
  readonly totalCount: number;
  readonly onPrev: () => void;
  readonly onNext: () => void;
}

const MAX_DOTS = 7;

/**
 * 가화만사성 v4 — 사진 바깥 메타 행 탐색(이전/다음 접근성 폴백 + 슬림 진행 도트 + tabular-nums 카운터).
 * - 사진 픽셀 침범 0px: 사진 아래 메타 줄 양옆에 은은한 CaretLeft/CaretRight 48dp 터치 버튼 배치.
 */
export function V4PhotoMetaNavRow({
  metaText,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
}: V4PhotoMetaNavRowProps) {
  const dotCount = Math.min(MAX_DOTS, Math.max(1, totalCount));
  const activeDotIdx =
    totalCount <= MAX_DOTS
      ? currentIndex
      : Math.min(dotCount - 1, Math.floor((currentIndex / Math.max(1, totalCount - 1)) * (dotCount - 1)));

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
        <BackTurn size={18} color={GHDS_COLORS.hanji.textSecondary} weight="bold" />
      </Pressable>

      <View style={styles.center}>
        <GhdsText
          testID="living-frame-counter"
          role="elderMeta"
          tone="secondary"
          align="center"
          style={styles.metaText}>
          {metaText}
        </GhdsText>
        <View testID="living-frame-dots" style={styles.dotsRow} accessible={false}>
          {Array.from({length: dotCount}, (_, i) => {
            const active = i === activeDotIdx;
            return (
              <View
                key={i}
                style={[styles.dot, active ? styles.dotActive : styles.dotInactive]}
              />
            );
          })}
        </View>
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
        <PageTurn size={18} color={GHDS_COLORS.hanji.textSecondary} weight="bold" />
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
    borderRadius: 12,
    borderCurve: 'continuous' as const,
    backgroundColor: 'rgba(235, 226, 213, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(29, 24, 20, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  navBtnPressed: {
    opacity: 0.75,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontVariant: ['tabular-nums'],
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    height: 5,
    borderRadius: 99,
  },
  dotActive: {
    width: 16,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  dotInactive: {
    width: 5,
    backgroundColor: 'rgba(120, 102, 82, 0.35)',
  },
});
