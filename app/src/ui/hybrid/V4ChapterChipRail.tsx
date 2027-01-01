import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {GHDS_SPACING} from '../../design-system';
import {hybridFontStyle} from '../../theme/typography';
import {hapticKeyTap} from '../haptic';
import {keepAllChildren, koreanTextProps} from '../koreanText';

export interface V4ChapterChipItem {
  readonly id: number;
  readonly label: string;
}

export interface V4ChapterChipRailProps {
  readonly items: readonly V4ChapterChipItem[];
  readonly selectedId: number;
  readonly onSelect: (id: number) => void;
  readonly testID?: string;
}

const TERRACOTTA = '#762A18';
const COTTON = '#FCF9F3';
const SOFT_TINT = '#EFE7DC';
const CHARCOAL = '#1D1814';
const LIGHT_RIM = 'rgba(29, 24, 20, 0.08)';

// #F5EFE6 한지 배경으로 부드럽게 녹아드는 5단 우측 페이드 (P0-4: 숫자 '4' 반토막 절단 해소)
const FADE_STEPS = [
  'rgba(245, 239, 230, 0.0)',
  'rgba(245, 239, 230, 0.35)',
  'rgba(245, 239, 230, 0.65)',
  'rgba(245, 239, 230, 0.88)',
  'rgba(245, 239, 230, 1.0)',
] as const;

/**
 * 가화만사성 v4.1 — 일요 구술 챕터 칩 가로 레일 (P0-4 해소).
 * - 풀블리드 paddingHorizontal: 20 + 우측 32dp #F5EFE6 다단 페이드 마스크로 우측 끝 절단을 부드럽게 마감한다.
 */
export function V4ChapterChipRail({
  items,
  selectedId,
  onSelect,
  testID = 'sunday-chapter-grid',
}: V4ChapterChipRailProps) {
  return (
    <View style={styles.railOuter}>
      <ScrollView
        testID={testID}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.content}>
        {items.map(ch => {
          const active = ch.id === selectedId;
          return (
            <Pressable
              key={ch.id}
              testID={`sunday-chapter-${ch.id}`}
              accessibilityRole="button"
              accessibilityLabel={ch.label}
              accessibilityState={{selected: active}}
              onPress={() => {
                hapticKeyTap();
                onSelect(ch.id);
              }}
              style={({pressed}) => [
                styles.chip,
                active ? styles.chipActive : styles.chipIdle,
                pressed ? styles.pressed : null,
              ]}>
              <Text
                {...koreanTextProps}
                maxFontSizeMultiplier={1.5}
                style={[styles.label, active ? styles.labelActive : styles.labelIdle]}>
                {keepAllChildren(ch.label)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View
        testID="sunday-chapter-fade-mask"
        pointerEvents="none"
        accessible={false}
        style={styles.fadeMask}>
        {FADE_STEPS.map((bg, idx) => (
          <View key={idx} style={[styles.fadeStrip, {backgroundColor: bg}]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  railOuter: {
    position: 'relative',
    marginHorizontal: -GHDS_SPACING.s4,
  },
  scroll: {
    width: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: GHDS_SPACING.s4,
    paddingRight: GHDS_SPACING.s4 + 32,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 48,
    borderRadius: 12,
    borderCurve: 'continuous' as const,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 0,
  },
  chipActive: {
    backgroundColor: TERRACOTTA,
    borderWidth: 0,
  },
  chipIdle: {
    backgroundColor: SOFT_TINT,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
  },
  label: {
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.32,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansSemiBold'),
  },
  labelActive: {
    color: COTTON,
  },
  labelIdle: {
    color: CHARCOAL,
  },
  pressed: {
    opacity: 0.86,
  },
  fadeMask: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 32,
    flexDirection: 'row',
  },
  fadeStrip: {
    flex: 1,
    height: '100%',
  },
});
