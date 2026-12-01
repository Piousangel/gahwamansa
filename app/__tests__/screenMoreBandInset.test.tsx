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
