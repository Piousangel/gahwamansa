import React from 'react';
import {StyleSheet, View} from 'react-native';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {GHDS_COLORS, GHDS_ELEVATION, GHDS_SPACING} from '../design-system';
import {HybridTabPressable} from '../ui/hybrid/HybridPrimitives';
import {useReportTabBar} from '../ui/toastPlacement';

// 자녀 하단 3탭 바(보내기 · 가족 앨범 · 종이 소식지): Option B 코튼 한지 + 만년필 커스텀 SVG + 무테두리.
export function ChildTabBar({state, descriptors, navigation}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const onLayout = useReportTabBar();
  return (
    <View
      testID="child-tab-bar"
      accessibilityRole="tablist"
      onLayout={onLayout}
      style={[styles.tabWrap, {paddingBottom: Math.max(GHDS_SPACING.s2, insets.bottom)}]}>
      <View
        testID="child-tab-top-hairline"
        accessible={false}
        style={styles.topHairline}
      />
      <View style={styles.tabs}>
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const label = (descriptors[route.key].options.title ?? route.name) as string;
          const icon = route.name === 'Send' ? 'send' : route.name === 'Print' ? 'magazine' : 'family';
          return (
            <HybridTabPressable
              key={route.key}
              label={label}
              icon={icon}
              focused={focused}
              onPress={() => {
                const e = navigation.emit({type: 'tabPress', target: route.key, canPreventDefault: true});
                if (!focused && !e.defaultPrevented) {
                  navigation.navigate(route.name, route.params);
                }
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabWrap: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
  },
  topHairline: {
    minHeight: 1,
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.inkTrack,
    opacity: 0.45,
  },
  tabs: {
    flexDirection: 'row',
    paddingTop: 6,
  },
});
