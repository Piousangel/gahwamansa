import React from 'react';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {HybridIconName} from '../components/icons/HybridEditorialIcons';
import {GHDS_SPACING} from '../design-system';
import {V4SlidingTabBar, type V4TabItem} from '../ui/hybrid/V4SlidingTabBar';
import {useReportTabBar} from '../ui/toastPlacement';

function resolveTabIcon(routeName: string): HybridIconName {
  if (routeName === 'Send') {
    return 'send';
  }
  if (routeName === 'Print') {
    return 'magazine';
  }
  return 'album';
}

function resolveTabKey(routeName: string): string {
  if (routeName === 'Send') {
    return 'send';
  }
  if (routeName === 'Print') {
    return 'print';
  }
  return 'album';
}

// 자녀 하단 3탭 바(보내기 · 가족 앨범 · 종이 소식지): v4 60fps Reanimated 슬라이딩 인디케이터 + phosphor fill/regular + 0.5px 헤어라인.
export function ChildTabBar({state, descriptors, navigation}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const onLayout = useReportTabBar();

  const tabs: V4TabItem[] = state.routes.map(route => ({
    key: route.key,
    label: (descriptors[route.key].options.title ?? route.name) as string,
    icon: resolveTabIcon(route.name),
    testID: `child-tab-${resolveTabKey(route.name)}`,
  }));

  return (
    <V4SlidingTabBar
      testID="child-tab-bar"
      tabs={tabs}
      activeIndex={state.index}
      bottomInset={Math.max(GHDS_SPACING.s2, insets.bottom)}
      onBarLayout={onLayout}
      onSelectIndex={idx => {
        const route = state.routes[idx];
        if (!route) {
          return;
        }
        const focused = state.index === idx;
        const e = navigation.emit({type: 'tabPress', target: route.key, canPreventDefault: true});
        if (!focused && !e.defaultPrevented) {
          navigation.navigate(route.name, route.params);
        }
      }}
    />
  );
}
