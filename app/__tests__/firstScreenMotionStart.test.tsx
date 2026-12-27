import {finishFlight} from '../src/app/splash';
import React from 'react';
import {AccessibilityInfo, Animated} from 'react-native';
import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {resetFirstScreenMotion} from '../src/features/link/RoleSelect';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: 360, height: 780, scale: 3, fontScale: 1}),
}));
beforeEach(() => {
  resetFirstScreenMotion();
  finishFlight(); // 스플래시 심볼 이동은 끝난 상태로(이동은 splash.test)
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const heroDurations = (timing: jest.SpyInstance) =>
  timing.mock.calls.map(c => (c[1] as {duration: number}).duration).filter(d => d === 420);

test('영역 측정 전에는 히어로 모션을 시작하지 않고, 영역 측정 뒤에 시작한다', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  render(<AppRoot api={createFakeApi()} />);
  expect(heroDurations(timing)).toHaveLength(0);
  await act(async () => {
    fireEvent(screen.getByTestId('polaroid-area'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 161}}});
  });
  expect(screen.getByTestId('welcome-hero-photo')).toBeTruthy();
  expect(heroDurations(timing)).toHaveLength(1);
});

test('히어로 모션은 네이티브 드라이버로 한 번만 재생된다', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    fireEvent(screen.getByTestId('polaroid-area'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 161}}});
  });
  expect(heroDurations(timing)).toHaveLength(1);
  for (const call of timing.mock.calls) {
    expect((call[1] as {useNativeDriver: boolean}).useNativeDriver).toBe(true);
  }
});
