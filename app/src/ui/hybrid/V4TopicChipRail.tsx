import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {GHDS_SPACING} from '../../design-system';
import {hybridFontStyle} from '../../theme/typography';
import {hapticKeyTap} from '../haptic';
import {keepAllChildren, koreanTextProps} from '../koreanText';

export interface V4TopicChipItem {
  readonly id: string;
  readonly title: string;
}

export interface V4TopicChipRailProps {
  readonly items: readonly V4TopicChipItem[];
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
  readonly testID?: string;
}

const TERRACOTTA = '#762A18';
const COTTON = '#FCF9F3';
const LINEN = '#EBE2D5';
const CHARCOAL = '#1D1814';
const DARK_RIM = 'rgba(255, 250, 244, 0.22)';
const LIGHT_RIM = 'rgba(29, 24, 20, 0.08)';

// #F5EFE6 한지 배경으로 자연스럽게 녹아드는 5단 우측 페이드 마스크 (칩 수직 절단 0%)
const FADE_STEPS = [
  'rgba(245, 239, 230, 0.14)',
  'rgba(245, 239, 230, 0.36)',
  'rgba(245, 239, 230, 0.62)',
  'rgba(245, 239, 230, 0.84)',
  'rgba(245, 239, 230, 1.0)',
] as const;

/**
 * 가화만사성 v4 — 슬림 주제 칩 레일 (height 36px · radius 12 스쿼클 · 1px 미세 림 · 우측 다단 #F5EFE6 페이드 마스크).
 */
export function V4TopicChipRail({
  items,
  selectedId,
  onSelect,
  testID = 'child-home-mission-row',
}: V4TopicChipRailProps) {
  return (
    <View style={styles.railWrap}>
      <ScrollView
        testID={testID}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.content}>
        {items.map(item => {
          const active = item.id === selectedId;
          return (
            <Pressable
              key={item.id}
              testID={`child-home-mission-${item.id}`}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              accessibilityState={{selected: active}}
              hitSlop={{top: 6, bottom: 6, left: 3, right: 3}}
              onPress={() => {
                hapticKeyTap();
                onSelect(item.id);
              }}
              style={({pressed}) => [
                styles.chip,
                active ? styles.chipActive : styles.chipIdle,
                pressed ? styles.chipPressed : null,
              ]}>
              <Text
                {...koreanTextProps}
                maxFontSizeMultiplier={1.4}
                style={[styles.chipLabel, active ? styles.labelActive : styles.labelIdle]}>
                {keepAllChildren(item.title)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View
        testID="child-home-mission-fade-mask"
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
  railWrap: {
    position: 'relative',
    marginHorizontal: -GHDS_SPACING.screenPadX,
  },
  scroll: {
    marginHorizontal: -GHDS_SPACING.screenPadX,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: GHDS_SPACING.screenPadX * 2,
    paddingRight: GHDS_SPACING.screenPadX * 2 + 28,
    paddingVertical: 2,
  },
  chip: {
    height: 36,
    borderRadius: 12,
    borderCurve: 'continuous' as const,
    paddingHorizontal: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: TERRACOTTA,
    borderWidth: 1,
    borderColor: DARK_RIM,
  },
  chipIdle: {
    backgroundColor: LINEN,
    borderWidth: 1,
    borderColor: LIGHT_RIM,
  },
  chipPressed: {
    opacity: 0.85,
  },
  chipLabel: {
    fontSize: 13.5,
    lineHeight: 18,
    letterSpacing: -0.2,
    ...hybridFontStyle('sansSemiBold'),
  },
  labelActive: {
    color: COTTON,
  },
  labelIdle: {
    color: CHARCOAL,
  },
  fadeMask: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 36,
    flexDirection: 'row',
  },
  fadeStrip: {
    flex: 1,
    height: '100%',
  },
});
