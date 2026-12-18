import React from 'react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {BottomTabBarHeightContext} from '@react-navigation/bottom-tabs';

/**
 * '더 있음' 띠(moreBand) 아래 여백(#315 QA-2 M1): Dock 이 없으면 띠가 화면 맨 아래라 시스템 내비게이션(제스처 막대·3버튼) 밑에 깔린다 → insets.bottom.
 * Dock 이 있으면 Dock 이, 하단 탭 안(자녀 앨범 등)이면 탭 막대가 inset 을 이미 갖고 띠는 그 위라 0(기존 위치 그대로).
 * 옛 Screen 과 DsScreen(접힘 창 계산)이 같은 값을 쓴다
 */
export function useMoreBandInset(hasBottom: boolean, keyboardOpen = false): number {
  const insets = useSafeAreaInsets();
  const inTabs = React.useContext(BottomTabBarHeightContext) !== undefined;
  // #315 QA-2 r2 L3: 자판이 열려 있으면 내비게이션은 자판 밑이라 여백 0(Dock 여백 kb > 0 ? 0 : inset 과 같은 규칙)
  return hasBottom || inTabs || keyboardOpen ? 0 : insets.bottom;
}
