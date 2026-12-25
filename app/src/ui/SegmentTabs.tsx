// B안 Phase B3-2: 자녀 응원 시트 상단 3종 세그먼트 탭(minHeight >= 48dp, 200%/320dp 안전, 단일 action 색).
// - ui/ 레이어 규칙 준수(copy·features·app import 금지).
import React from 'react';
import {Pressable, StyleSheet, Text as RNText, useWindowDimensions, View} from 'react-native';
import {useAudience} from './ds';
import {ds, roleMark, roleText} from './ds/roles';
import {keepAllChildren, koreanTextProps} from './koreanText';

export type SegmentTabItem<K extends string> = {
  key: K;
  label: string;
};

export type SegmentTabsProps<K extends string> = {
  items: readonly SegmentTabItem<K>[];
  selected: K;
  onSelect: (key: K) => void;
  testID?: string;
};

export function SegmentTabs<K extends string>({items, selected, onSelect, testID = 'segment-tabs'}: SegmentTabsProps<K>) {
  const audience = useAudience();
  const {width, fontScale} = useWindowDimensions();
  const stacked = fontScale >= 1.5 || width <= 340;

  return (
    <View testID={testID} accessibilityRole="tablist" style={stacked ? styles.col : styles.row}>
      {items.map(item => {
        const active = item.key === selected;
        const text = roleText('buttonSecondary', audience, active ? 'onAction' : 'default');
        return (
          <Pressable
            key={item.key}
            testID={`${testID}-${item.key}`}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{selected: active}}
            onPress={() => onSelect(item.key)}
            style={({pressed}) => [
              styles.tab,
              stacked ? styles.tabStacked : styles.tabRow,
              active ? styles.tabActive : styles.tabIdle,
              pressed && !active ? styles.tabPressed : null,
            ]}>
            <RNText
              {...koreanTextProps}
              {...roleMark('buttonSecondary')}
              maxFontSizeMultiplier={text.maxFontSizeMultiplier}
              style={[text.style, styles.label]}>
              {keepAllChildren(item.label)}
            </RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignSelf: 'stretch',
  },
  col: {
    flexDirection: 'column',
    gap: 8,
    alignSelf: 'stretch',
  },
  tab: {
    minHeight: 48,
    borderRadius: ds.radius.button,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flex: 1,
    minWidth: 92,
  },
  tabStacked: {
    alignSelf: 'stretch',
  },
  tabActive: {
    backgroundColor: ds.color.action,
    borderWidth: 2,
    borderColor: ds.color.action,
  },
  tabIdle: {
    backgroundColor: ds.color.card,
    borderWidth: 2,
    borderColor: ds.color.line,
  },
  tabPressed: {
    backgroundColor: ds.color.actionSoft,
    borderColor: ds.color.actionPressed,
  },
  label: {
    textAlign: 'center',
    flexShrink: 1,
  },
});
