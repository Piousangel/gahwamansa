// D-49(12-17): Dock '더 있음' 표시는 실제 내용(아래 여백 뺌)이 시스템 내비 위 보이는 창 밖으로 갈 때만, 내비 위에 그린다.
// 숫자는 에뮬레이터 320×640 실측(evidence/2026-12-17-d49-dock-more): 3버튼 inset 48·제스처 24, Dock 상한 256(0.4).
import React from 'react';
import {StyleSheet, Text} from 'react-native';
import {act, fireEvent, render, renderHook, screen} from '@testing-library/react-native';
import {BottomTabBarHeightContext} from '@react-navigation/bottom-tabs';
import {dockHidesContent, dockNavCover, Screen} from '../src/ui/Screen';
import {MoreBand} from '../src/ui/ds/MoreBand';
import {useKeyboardHeight} from '../src/ui/useKeyboardHeight';

const H = {includeHiddenElements: true};
const flat = (s: unknown) => (StyleSheet.flatten(s as never) ?? {}) as Record<string, unknown>;
const SafeArea = require('react-native-safe-area-context');
const insetsMock = SafeArea.useSafeAreaInsets as jest.Mock;
let orig: (() => unknown) | undefined;
const setInset = (bottom: number) => insetsMock.mockImplementation(() => ({top: 24, bottom, left: 0, right: 0}));
beforeEach(() => {
  orig = insetsMock.getMockImplementation();
  setInset(48);
});
afterEach(() => {
  insetsMock.mockImplementation(orig as never);
  jest.restoreAllMocks();
});

describe('dockNavCover', () => {
  // 3버튼(48)은 불투명하고 터치를 가져간다. 제스처 막대(24)는 비쳐 보이고 탭이 앱으로 온다 → 가림 아님
  test('3버튼 inset 은 가림', () => expect(dockNavCover(48, false)).toBe(48));
  test('제스처 inset 은 가림 아님', () => expect(dockNavCover(24, false)).toBe(0));
  test('자판이 열리면 가림 없음', () => expect(dockNavCover(48, true)).toBe(0));
});

describe('dockHidesContent', () => {
  // 3버튼 P1c 100%: 내용 302 = 실제 238 + 아래 여백 64(16 + 48). 보이는 창 = 256 − 48
  test('실제 내용이 3버튼 막대 밑으로 가면 참', () => {
    expect(dockHidesContent({view: 256, content: 302, y: 0}, 64, 48)).toBe(true);
  });
  test('내려서 여백만 남으면 거짓(끝까지 안 내려도)', () => {
    expect(dockHidesContent({view: 256, content: 302, y: 30}, 64, 48)).toBe(false);
  });
  // 제스처 첫 화면 100%: 실제 358 + 여백 40(16 + 24), 창 384 → 여백만 잘림
  test('여백만 잘리면 거짓', () => {
    expect(dockHidesContent({view: 384, content: 398, y: 0}, 40, 0)).toBe(false);
  });
  test('자판이 열려 내비를 덮으면(가림 0) 창 전체가 보이는 자리', () => {
    expect(dockHidesContent({view: 256, content: 302, y: 0}, 64, 0)).toBe(false);
  });
  test('창을 아직 못 재면 거짓', () => {
    expect(dockHidesContent({view: 0, content: 302, y: 0}, 64, 48)).toBe(false);
  });
});

function layoutDock(view: number, content: number) {
  const dock = screen.getByTestId('screen-dock-scroll');
  act(() => fireEvent(dock, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: view}}}));
  act(() => fireEvent(dock, 'contentSizeChange', 320, content));
  return dock;
}

describe('Screen Dock 흐림(D-49)', () => {
  test('여백만 잘리면 흐림 없음(3버튼)', () => {
    render(<Screen bottom={<Text>아래</Text>}><Text>본문</Text></Screen>);
    layoutDock(256, 270); // 실제 206 ≤ 보이는 208
    expect(screen.queryByTestId('screen-dock-more', H)).toBeNull();
  });

  test('실제 내용이 막대 밑이면 흐림을 막대 위에 그린다', () => {
    render(<Screen bottom={<Text>아래</Text>}><Text>본문</Text></Screen>);
    layoutDock(256, 302);
    expect(flat(screen.getByTestId('screen-dock-more', H).props.style).bottom).toBe(48);
  });

  test('제스처(inset 24): 막대 밑 내용은 보이고 눌리므로 가림 없이 판정, 흐림은 맨 아래', () => {
    setInset(24);
    render(<Screen bottom={<Text>아래</Text>}><Text>본문</Text></Screen>);
    layoutDock(256, 300); // 실제 260 − 창 256 = 4 → 넘침 아님(P1c 100% 제스처는 6 겹쳐도 작은 배치 그대로)
    expect(screen.queryByTestId('screen-dock-more', H)).toBeNull();
    layoutDock(256, 310); // 실제 270 > 256
    expect(flat(screen.getByTestId('screen-dock-more', H).props.style).bottom).toBe(0);
  });

  test('onDockOverflow: 제스처는 막대 밑으로 조금 가도 넘침 아님', () => {
    setInset(24);
    const over = jest.fn();
    render(<Screen bottom={<Text>아래</Text>} onDockOverflow={over}><Text>본문</Text></Screen>);
    layoutDock(256, 278); // 실제 238 ≤ 256 (P1c 100% 제스처 실측)
    expect(over).toHaveBeenLastCalledWith(false);
  });

  test('자판이 열려 있으면 내비 가림 없이 판정(흐림 자리 0)', () => {
    const {Keyboard} = require('react-native');
    const listeners: Record<string, ((e?: unknown) => void)[]> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, cb: (e?: unknown) => void) => {
      (listeners[name] ??= []).push(cb);
      return {remove: () => {}};
    }) as never);
    render(<Screen bottom={<Text>아래</Text>}><Text>본문</Text></Screen>);
    act(() => (listeners.keyboardDidShow ?? []).forEach(f => f({endCoordinates: {height: 300}})));
    layoutDock(256, 302); // 실제 238 ≤ 256
    expect(screen.queryByTestId('screen-dock-more', H)).toBeNull();
    layoutDock(256, 340); // 실제 276 > 256
    expect(flat(screen.getByTestId('screen-dock-more', H).props.style).bottom).toBe(0);
  });

  test('onDockOverflow(D-48)도 같은 기준: 실제 내용이 막대 밑이면 넘침', () => {
    const over = jest.fn();
    render(<Screen bottom={<Text>아래</Text>} onDockOverflow={over}><Text>본문</Text></Screen>);
    layoutDock(256, 302);
    expect(over).toHaveBeenLastCalledWith(true);
  });

  test('onDockOverflow: 여백만 잘리면 넘침 아님', () => {
    const over = jest.fn();
    render(<Screen bottom={<Text>아래</Text>} onDockOverflow={over}><Text>본문</Text></Screen>);
    layoutDock(256, 270);
    expect(over).toHaveBeenLastCalledWith(false);
  });
});

// 리뷰 high(12-17) 지적 5건
describe('D-49 리뷰', () => {
  function captureKeyboard() {
    const {Keyboard} = require('react-native');
    const listeners: Record<string, ((e?: unknown) => void)[]> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, cb: (e?: unknown) => void) => {
      (listeners[name] ??= []).push(cb);
      return {remove: () => (listeners[name] = (listeners[name] ?? []).filter(f => f !== cb))};
    }) as never);
    return {Keyboard, emit: (name: string, e?: unknown) => act(() => (listeners[name] ?? []).forEach(f => f(e)))};
  }

  test('I1 Dock 띠: 띠가 떠도 가림 판정이 뒤집혀 깜빡이지 않는다', () => {
    render(<Screen moreBand={<MoreBand />} bottom={<Text>아래</Text>}><Text>본문</Text></Screen>);
    layoutDock(256, 290); // 실제 226 > 208 → 띠
    expect(screen.getByTestId('screen-dock-more-band', H)).toBeTruthy();
    expect(flat(screen.getByTestId('screen-dock-more-band', H).props.style).marginBottom).toBe(48);
    // 띠가 창을 줄인 뒤의 새 측정에서도 그대로
    act(() => fireEvent(screen.getByTestId('screen-dock-scroll'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 184}}}));
    expect(screen.getByTestId('screen-dock-more-band', H)).toBeTruthy();
  });

  test('I3 inset 만 바뀌면(회전 등) 낡은 측정으로 onDockOverflow 를 부르지 않는다', () => {
    setInset(0);
    const over = jest.fn();
    const ui = (n: number) => <Screen bottom={<Text>아래</Text>} onDockOverflow={over}><Text key={n}>본문</Text></Screen>;
    const {rerender} = render(ui(0));
    layoutDock(128, 150); // 가로: 150 − 28 − 128 < 4 → 넘침 아님
    expect(over).toHaveBeenLastCalledWith(false);
    setInset(48);
    rerender(ui(1)); // 세로로 돌아옴 — 새 측정 전
    expect(over).not.toHaveBeenCalledWith(true);
    layoutDock(256, 270); // 새 측정: 206 ≤ 208
    expect(over).toHaveBeenLastCalledWith(false);
  });

  test('I2 꺼졌다 켜지면 지금 자판 상태를 다시 읽는다(꺼진 동안 닫힘을 놓쳐도)', () => {
    const {Keyboard, emit} = captureKeyboard();
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    const {result, rerender} = renderHook(({on}: {on: boolean}) => useKeyboardHeight(on), {initialProps: {on: true}});
    emit('keyboardDidShow', {endCoordinates: {height: 300}});
    expect(result.current).toBe(300);
    rerender({on: false}); // 이 사이 닫힘 알림은 못 받음
    rerender({on: true});
    expect(result.current).toBe(0);
  });

  test('I4 자판이 열린 채 마운트되면 처음부터 열림', () => {
    const {Keyboard} = captureKeyboard();
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
    jest.spyOn(Keyboard, 'metrics').mockReturnValue({height: 280, screenX: 0, screenY: 360, width: 320} as never);
    const {result} = renderHook(() => useKeyboardHeight(true));
    expect(result.current).toBe(280);
  });

  test('I5 하단 탭 안이면 탭 막대가 내비 위라 가림 없음', () => {
    render(
      <BottomTabBarHeightContext.Provider value={64}>
        <Screen bottom={<Text>아래</Text>}><Text>본문</Text></Screen>
      </BottomTabBarHeightContext.Provider>,
    );
    layoutDock(256, 302); // 실제 238 ≤ 256
    expect(screen.queryByTestId('screen-dock-more', H)).toBeNull();
  });
});
