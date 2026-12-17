// #315 QA-2 M1·L1: 옛 ui/Screen 의 '더 있음' 띠(moreBand) — Dock 이 없으면 띠가 시스템 내비게이션(제스처 막대·3버튼) 밑에 깔리지 않게
// 띠 아래에 insets.bottom 여백. Dock 이 있으면 Dock 이 이미 inset 을 갖고 띠는 그 위라 여백 없음. 페이드(옛 화면)는 그대로.
// L1: 띠가 숨은(끝까지 내린) 상태에서 연 칸은 띠가 다시 나올 자리를 빼고 맞춘다.
import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {Screen, type ScreenScroll} from '../src/ui/Screen';
import {DsScreen} from '../src/ui/ds';
import {MoreBand, MORE_BAND_H} from '../src/ui/ds/MoreBand';

const H = {includeHiddenElements: true};
const flat = (s: unknown) => (StyleSheet.flatten(s as never) ?? {}) as Record<string, unknown>;
const SafeArea = require('react-native-safe-area-context');
const insetsMock = SafeArea.useSafeAreaInsets as jest.Mock;
let orig: (() => unknown) | undefined;
beforeEach(() => {
  orig = insetsMock.getMockImplementation();
  insetsMock.mockImplementation(() => ({top: 24, bottom: 48, left: 0, right: 0}));
});
afterEach(() => {
  insetsMock.mockImplementation(orig as never);
});

function overflow() {
  const body = screen.getByTestId('screen-body');
  act(() => {
    fireEvent(body, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 300}}});
    fireEvent(body, 'contentSizeChange', 320, 1200);
  });
  return body;
}

test('Dock 없음 + 띠: 띠 아래에 insets.bottom 여백(내비게이션 밑에 깔리지 않음)', () => {
  render(<Screen moreBand={<MoreBand />}><Text>본문</Text></Screen>);
  overflow();
  expect(flat(screen.getByTestId('screen-more-band', H).props.style).paddingBottom).toBe(48);
});

test('Dock 있음 + 띠: 띠 아래 여백 없음(Dock 이 inset 을 가진다) — 기존 위치 그대로', () => {
  render(<Screen moreBand={<MoreBand />} bottom={<View />}><Text>본문</Text></Screen>);
  overflow();
  expect(flat(screen.getByTestId('screen-more-band', H).props.style).paddingBottom ?? 0).toBe(0);
});

test('DsScreen(Dock 없음)도 같은 여백, 접힘 창(onViewport)은 띠 + 여백을 뺀 값', () => {
  const vp = jest.fn();
  render(<DsScreen variant="step" onViewport={vp}><Text>본문</Text></DsScreen>);
  overflow();
  expect(flat(screen.getByTestId('screen-more-band', H).props.style).paddingBottom).toBe(48);
  act(() => fireEvent(screen.getByTestId('screen-body-area'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 500}}}));
  expect(vp).toHaveBeenLastCalledWith(500 - MORE_BAND_H - 48);
});

test('DsScreen(Dock 있음) 접힘 창은 예전 그대로(본문 영역 − 띠)', () => {
  const vp = jest.fn();
  render(<DsScreen variant="step" onViewport={vp} dock={{primary: {label: '다음', onPress: () => {}}}}><Text>본문</Text></DsScreen>);
  act(() => fireEvent(screen.getByTestId('screen-body-area'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 500}}}));
  expect(vp).toHaveBeenLastCalledWith(500 - MORE_BAND_H);
});

test('L1: 끝까지 내려 띠가 숨은 상태에서 연 칸은 띠가 다시 나올 자리(띠 + 여백)를 빼고 맞춘다', () => {
  const ref = React.createRef<ScreenScroll>();
  render(<Screen moreBand={<MoreBand />} scrollRef={ref}><Text>본문</Text></Screen>);
  const body = overflow();
  act(() => fireEvent(screen.getByTestId('screen-more-band', H), 'layout', {nativeEvent: {layout: {x: 0, y: 300, width: 320, height: MORE_BAND_H + 48}}}));
  act(() => fireEvent(body, 'momentumScrollEnd', {nativeEvent: {contentOffset: {y: 900}, contentSize: {height: 1200}, layoutMeasurement: {height: 300}}}));
  expect(screen.queryByTestId('screen-more-band', H)).toBeNull();
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  scrollTo.mockClear();
  act(() => ref.current?.showRange(1000, 1150)); // 칸이 본문 끝에 새로 생김(띠 자리를 뺀 창 228 안에 듦)
  expect(scrollTo).toHaveBeenLastCalledWith({y: 1150 - (300 - MORE_BAND_H - 48) + 12, animated: true});
});

// D-06 리뷰 r2: 띠를 한 번도 그리지 않았으면 잰 높이가 0이라, 넘쳐서 곧 나올 띠 자리를 빼지 못해 칸 끝이 띠 뒤로 갔다(자판이 열리며 처음 넘칠 때).
//   잰 값이 없으면 띠 자리를 MORE_BAND_H + 여백으로 본다(DsScreen onViewport 와 같은 셈)
test('D-06 r2: 띠를 한 번도 그리지 않은 채 넘친 칸도 앞으로 나올 띠 자리(띠 + 여백)를 빼고 맞춘다', () => {
  const ref = React.createRef<ScreenScroll>();
  render(<Screen moreBand={<MoreBand />} scrollRef={ref}><Text>본문</Text></Screen>);
  const body = screen.getByTestId('screen-body');
  act(() => {
    fireEvent(body, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 300}}});
    fireEvent(body, 'contentSizeChange', 320, 280); // 다 들어간다 — 띠 없음
  });
  expect(screen.queryByTestId('screen-more-band', H)).toBeNull();
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  scrollTo.mockClear();
  act(() => {
    fireEvent(body, 'contentSizeChange', 320, 460); // 넘쳤다 — 띠는 다음 그리기에서야 나온다(잰 높이 없음)
    ref.current?.showRange(440, 450);
  });
  expect(scrollTo).toHaveBeenLastCalledWith({y: 450 - (300 - MORE_BAND_H - 48) + 12, animated: true});
});

test('moreBand 없는 옛 화면(페이드)·띠 보이는 중 showRange 는 그대로', () => {
  const ref = React.createRef<ScreenScroll>();
  render(<Screen scrollRef={ref}><Text>본문</Text></Screen>);
  overflow();
  expect(screen.getByTestId('screen-more', H)).toBeTruthy();
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  scrollTo.mockClear();
  act(() => ref.current?.showRange(500, 760));
  expect(scrollTo).toHaveBeenLastCalledWith({y: 760 - 300 + 12, animated: true});
});

test('하단 탭 안(Dock 없음)이면 탭 막대가 inset 을 가져 띠 아래 여백 없음 — 자녀 앨범 등 회귀 없음', () => {
  const {BottomTabBarHeightContext} = require('@react-navigation/bottom-tabs');
  render(
    <BottomTabBarHeightContext.Provider value={68}>
      <Screen moreBand={<MoreBand />}><Text>본문</Text></Screen>
    </BottomTabBarHeightContext.Provider>,
  );
  overflow();
  expect(flat(screen.getByTestId('screen-more-band', H).props.style).paddingBottom ?? 0).toBe(0);
});

// #315 QA-2 r2 M2: 기기 순서 — 칸이 생기면 ① 내용 크기 변경(onContentSizeChange) ② 칸 배치(onLayout → showRange) ③ 띠 그림·배치.
// ①에서 '넘침'이 계산돼도 띠는 아직 그려지지 않았다 → showRange 는 '실제로 그린 띠'로 판정해 띠 자리를 빼야 한다
test('M2: 끝까지 내린 뒤 칸이 생기는 기기 순서(내용 크기 → 칸 배치 → 띠 배치)에서도 칸 끝이 띠에 가리지 않는다', () => {
  const ref = React.createRef<ScreenScroll>();
  render(<Screen moreBand={<MoreBand />} scrollRef={ref}><Text>본문</Text></Screen>);
  const body = overflow();
  act(() => fireEvent(screen.getByTestId('screen-more-band', H), 'layout', {nativeEvent: {layout: {x: 0, y: 300, width: 320, height: MORE_BAND_H + 48}}}));
  act(() => fireEvent(body, 'momentumScrollEnd', {nativeEvent: {contentOffset: {y: 900}, contentSize: {height: 1200}, layoutMeasurement: {height: 300}}}));
  expect(screen.queryByTestId('screen-more-band', H)).toBeNull();
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  scrollTo.mockClear();
  act(() => {
    fireEvent(body, 'contentSizeChange', 320, 1350); // ① 칸(150)만큼 내용이 늘었다 — 띠는 다음 그리기에서야 나온다
    ref.current?.showRange(1150, 1300); // ② 같은 그리기 안에서 칸 배치 → showRange
  });
  expect(scrollTo).toHaveBeenLastCalledWith({y: 1300 - (300 - MORE_BAND_H - 48) + 12, animated: true});
  expect(screen.getByTestId('screen-more-band', H)).toBeTruthy(); // ③ 그 뒤 띠가 나온다
});

test('L3: 자판이 열려 Dock 이 풀린 DsScreen 은 띠 아래 여백 0(내비게이션은 자판 밑)', () => {
  const {Keyboard} = require('react-native');
  const listeners: Record<string, (e?: unknown) => void> = {};
  const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, cb: (e?: unknown) => void) => {
    listeners[name] = cb;
    return {remove: () => {}};
  }) as never);
  try {
    render(
      <DsScreen variant="form" dockReleaseOnKeyboard dock={{primary: {label: '다음', onPress: () => {}}}}>
        <Text>본문</Text>
      </DsScreen>,
    );
    act(() => listeners.keyboardDidShow?.({endCoordinates: {height: 300}}));
    // 자판이 열린 채 Dock 이 상한을 넘으면 풀린다
    act(() => fireEvent(screen.getByTestId('ds-dock'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 400}}}));
    const dockContent = screen.queryByTestId('ds-dock-content');
    if (dockContent) {
      act(() => fireEvent(dockContent, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 400}}}));
    }
    expect(screen.getByTestId('dock-undocked')).toBeTruthy();
    overflow();
    expect(flat(screen.getByTestId('screen-more-band', H).props.style).paddingBottom ?? 0).toBe(0);
  } finally {
    spy.mockRestore();
  }
});

// D-05 후속(12-17): P1c 처럼 Dock 넘침에 따라 배치를 바꾸는 화면은 본문만 띠, Dock 은 예전 흐림(띠는 Dock 창을 줄여 넘침 판정 되먹임)
test('dockMoreBand={false}: 본문 넘침은 띠, Dock 넘침은 흐림(Dock 띠 없음)', () => {
  render(<Screen moreBand={<MoreBand />} dockMoreBand={false} bottom={<Text>아래</Text>}><Text>본문</Text></Screen>);
  overflow();
  expect(screen.getByTestId('screen-more-band', H)).toBeTruthy();
  const dock = screen.getByTestId('screen-dock-scroll');
  act(() => fireEvent(dock, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 256}}}));
  act(() => fireEvent(dock, 'contentSizeChange', 320, 310));
  expect(screen.queryByTestId('screen-dock-more-band', H)).toBeNull();
  expect(screen.getByTestId('screen-dock-more', H)).toBeTruthy();
});
