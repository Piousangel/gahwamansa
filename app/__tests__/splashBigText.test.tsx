import React from 'react';
import {AccessibilityInfo, Animated, NativeModules} from 'react-native';
import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import * as splash from '../src/state/splash';
import {BOOT_GRACE_MS, resetSplash} from '../src/state/splash';
import {createFakeApi} from '../src/features/fakeApi';
import {resetFirstScreenMotion} from '../src/features/link/RoleSelect';

// D-55: 글자 1.6배 이상 첫 화면은 '질문 먼저' 배치라 워드마크 줄이 질문·버튼 아래(대개 첫 화면 밖)다.
// 날아가면 카드 위를 가로질러 보이지 않는 자리로 사라졌다 → 이 배치에서는 날아가지 않고 제자리에서 흐려진다.
// 잰 위치로 가르면 접힘(R-15)이 나중에 미는 것·배치 전환·아래 흐림 띠를 놓쳤다(리뷰) → 배치(글자 크기)로 가른다
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: 360, height: 780, scale: 3, fontScale: mockFontScale}),
}));

beforeEach(() => {
  resetFirstScreenMotion();
  resetSplash();
  (NativeModules as {SplashModule?: unknown}).SplashModule = {hide: jest.fn()};
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});
afterEach(() => {
  mockFontScale = 1;
  (require('@react-native/jest-preset/jest/MockNativeMethods').default as {measureInWindow: jest.Mock}).measureInWindow.mockReset();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// 배치 = 글자 1.6배 이상 + 아래 영역(질문·버튼)이 화면에 다 안 듦(fullScroll). 다 들면 워드마크가 위에 있는 기존 배치다(리뷰 2차)
const boot = async () => {
  await act(async () => {
    fireEvent(screen.getByTestId('app-root'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 360, height: 780}}});
    screen.queryAllByTestId('brand-symbol', {includeHiddenElements: true}).forEach(n => fireEvent(n, 'load'));
    jest.advanceTimersByTime(BOOT_GRACE_MS + 50);
  });
};
const layDock = async (height: number) => {
  const dock = screen.queryByTestId('first-dock-content', {includeHiddenElements: true});
  if (dock) {
    await act(async () => {
      fireEvent(dock, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 360, height}}});
    });
  }
};
const laySeat = async () => {
  await act(async () => {
    fireEvent(screen.getByTestId('brand-symbol-seat', {includeHiddenElements: true}), 'layout', {
      nativeEvent: {layout: {x: 0, y: 0, width: 40, height: 40}},
    });
  });
};
const fades = (timing: jest.SpyInstance) =>
  timing.mock.calls.filter(c => {
    const cfg = c[1] as {toValue: number; duration: number};
    return cfg.toValue === 0 && cfg.duration === 300;
  }).length;

test.each([
  [2, 2000, true],
  [1.6, 2000, true],
  [2, 200, false], // 질문·버튼이 아래에 다 듦 → 워드마크가 위(기존 배치)
  [1.5, 2000, false], // 1.5배는 넘쳐도 순서는 그대로(워드마크가 위)
  [1, 200, false],
])('글자 %s배·아래 영역 %s: 질문 먼저 배치일 때만 날아가지 않고 제자리에서 300ms 흐려진다(%s)', async (scale, dockH, fade) => {
  mockFontScale = scale;
  jest.useFakeTimers();
  const timing = jest.spyOn(Animated, 'timing');
  render(<AppRoot api={createFakeApi()} />);
  await boot();
  await laySeat(); // 배치가 정해지기 전(아래 영역을 재기 전)에는 목표를 보내지 않는다
  expect(fades(timing)).toBe(0);
  await layDock(dockH);
  await laySeat();
  expect(fades(timing) > 0).toBe(fade);
});

// 리뷰 5차: 첫 그리기 직후(심볼 자리 onLayout 전)에 재면 인셋·배치가 덜 잡힌 값이라, 뒤에 제대로 잰 값과 어긋나
// 날아가는 중 목표가 바뀐 것으로 보고 보통 글씨에서도 멈추고 흐려졌다 → 자리가 그려진 뒤에만 잰다
test('글자 1배: 심볼 자리가 그려지기 전에는 재지 않는다', async () => {
  jest.useFakeTimers();
  // RN jest 프리셋은 모든 View 가 같은 measureInWindow 흉내(jest.fn)를 쓴다 — 측정은 심볼 자리에서만 한다
  const measure = (require('@react-native/jest-preset/jest/MockNativeMethods').default as {measureInWindow: jest.Mock}).measureInWindow;
  measure.mockClear();
  render(<AppRoot api={createFakeApi()} />);
  await boot();
  expect(measure).not.toHaveBeenCalled();
  await laySeat();
  expect(measure).toHaveBeenCalled();
});

// 리뷰 6차: 1.3~1.5배에서 아래 영역이 넘치면 전체 스크롤 배치로 바뀌며 심볼 자리가 새로 마운트된다.
// 옛 자리의 '그려짐'이 남아 새 자리를 그리기 전에 쟀다 → 자리 인스턴스가 바뀌면 다시 그려질 때까지 기다린다
test('글자 1.4배: 배치가 바뀌어 심볼 자리가 새로 생기면 새 자리가 그려진 뒤에 잰다', async () => {
  mockFontScale = 1.4;
  jest.useFakeTimers();
  const measure = (require('@react-native/jest-preset/jest/MockNativeMethods').default as {measureInWindow: jest.Mock}).measureInWindow;
  render(<AppRoot api={createFakeApi()} />);
  await boot();
  await laySeat(); // 옛 자리(고정 배치) — 배치가 정해지기 전이라 재지 않음
  measure.mockClear();
  await layDock(2000); // 넘침 → 전체 스크롤 배치, 자리 새로 마운트
  expect(measure).not.toHaveBeenCalled();
  await laySeat();
  expect(measure).toHaveBeenCalled();
});

test('글자 1.4배: 아래 영역이 다 들면(배치 그대로) 아래 영역을 잰 뒤 자리를 다시 그리지 않아도 잰다', async () => {
  mockFontScale = 1.4;
  jest.useFakeTimers();
  const measure = (require('@react-native/jest-preset/jest/MockNativeMethods').default as {measureInWindow: jest.Mock}).measureInWindow;
  render(<AppRoot api={createFakeApi()} />);
  await boot();
  await laySeat();
  measure.mockClear();
  await layDock(200); // 다 듦 → 고정 배치 그대로, 자리 onLayout 은 다시 안 옴
  expect(measure).toHaveBeenCalled();
});

// 리뷰 7차: 재기(measureInWindow)는 비동기라, 배치가 바뀐 뒤 늦게 온 옛 측정이 새 목표(첫 화면 밖)를 덮었다 → 가장 최근 요청만 받는다
test('글자 1.6배: 배치가 바뀐 뒤 늦게 온 옛 측정은 버린다', async () => {
  mockFontScale = 1.6;
  jest.useFakeTimers();
  const pending: ((x: number, y: number, w: number, h: number) => void)[] = [];
  const measure = (require('@react-native/jest-preset/jest/MockNativeMethods').default as {measureInWindow: jest.Mock}).measureInWindow;
  measure.mockImplementation(cb => pending.push(cb));
  const set = jest.spyOn(splash, 'setSplashTarget');
  render(<AppRoot api={createFakeApi()} />);
  await boot();
  await laySeat();
  await layDock(200); // 다 듦 → 고정 배치에서 잼(대기)
  expect(pending.length).toBeGreaterThan(0);
  await layDock(2000); // 넘침 → 질문 먼저 배치 → 첫 화면 밖
  await act(async () => {
    pending.forEach(cb => cb(10, 50, 40, 40)); // 옛 측정이 늦게 옴
  });
  const last = set.mock.calls[set.mock.calls.length - 1]?.[0];
  expect(last?.offscreen).toBe(true);
});
// 리뷰 7차: 질문 먼저 배치는 자리를 잴 필요가 없다 → 새 자리가 그려지길 기다리지 않고 배치가 정해지면 바로 흐려진다
test('글자 2배: 질문 먼저 배치로 정해지면 자리를 그리기 전에도 흐려진다', async () => {
  mockFontScale = 2;
  jest.useFakeTimers();
  const timing = jest.spyOn(Animated, 'timing');
  render(<AppRoot api={createFakeApi()} />);
  await boot();
  await layDock(2000);
  expect(fades(timing)).toBeGreaterThan(0);
});

// 리뷰 8차: 1배로 마운트한 뒤 1.6배로 커지면 '배치 정해짐'이 옛 글자 크기 것이라 아래 영역을 재기 전에 쟀다
test('1배로 마운트한 뒤 1.6배로 커지면 아래 영역을 다시 잰 뒤에 잰다', async () => {
  jest.useFakeTimers();
  const measure = (require('@react-native/jest-preset/jest/MockNativeMethods').default as {measureInWindow: jest.Mock}).measureInWindow;
  const api = createFakeApi();
  render(<AppRoot api={api} />);
  await boot();
  mockFontScale = 1.6;
  screen.rerender(<AppRoot api={api} />);
  measure.mockClear();
  await laySeat();
  expect(measure).not.toHaveBeenCalled();
  await layDock(200);
  expect(measure).toHaveBeenCalled();
});

// 리뷰 9차: 전체 스크롤 배치는 되돌아가지 않고 아래 영역도 사라져 다시 잴 수 없다 → 글자 크기가 바뀌어도 배치는 정해진 것으로 본다
test('1.4배 전체 스크롤로 바뀐 뒤 1.8배로 커지면 질문 먼저 배치로 바로 흐려진다', async () => {
  mockFontScale = 1.4;
  jest.useFakeTimers();
  const timing = jest.spyOn(Animated, 'timing');
  const api = createFakeApi();
  render(<AppRoot api={api} />);
  await boot();
  await layDock(2000);
  expect(fades(timing)).toBe(0);
  mockFontScale = 1.8;
  await act(async () => {
    screen.rerender(<AppRoot api={api} />);
  });
  expect(fades(timing)).toBeGreaterThan(0);
});

// 리뷰 10차: 목표는 모듈 전역이라, 액티비티가 다시 만들어져(글자 크기 변경) 첫 화면이 새로 마운트되면 옛 배치의 목표가 남아 있었다
test('첫 화면이 새로 마운트되면 옛 목표를 비우고 새 배치에서 잰 목표만 쓴다', async () => {
  jest.useFakeTimers();
  splash.setSplashTarget({x: 0, y: 0, size: 0, offscreen: true}); // 옛 마운트(200%)가 남긴 목표
  const timing = jest.spyOn(Animated, 'timing');
  render(<AppRoot api={createFakeApi()} />);
  await boot(); // 1배 — 자리를 아직 안 잼
  expect(fades(timing)).toBe(0);
});

// 리뷰 13차: 옛 첫 화면이 떼어진 뒤 늦게 온 측정이 새 앱 루트가 비운 목표에 옛 자리를 다시 썼다 → 떼어지면 늦은 답을 버린다
test('첫 화면이 떼어진 뒤 늦게 온 측정은 버린다', async () => {
  jest.useFakeTimers();
  const pending: ((x: number, y: number, w: number, h: number) => void)[] = [];
  const measure = (require('@react-native/jest-preset/jest/MockNativeMethods').default as {measureInWindow: jest.Mock}).measureInWindow;
  measure.mockImplementation(cb => pending.push(cb));
  const view = render(<AppRoot api={createFakeApi()} />);
  await boot();
  await laySeat();
  expect(pending.length).toBeGreaterThan(0);
  view.unmount();
  const set = jest.spyOn(splash, 'setSplashTarget');
  pending.forEach(cb => cb(10, 50, 40, 40));
  expect(set).not.toHaveBeenCalled();
});
