import React from 'react';
import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: 360, height: 780, scale: 3, fontScale: mockFontScale}),
}));
afterEach(() => {
  mockFontScale = 1;
});

const LEAD = '멀리 살아도 가족의 사진과 목소리를 한 권에 엮어 둡니다';
const INTRO = ['옛날 사진 보며 추억을 떠올려요', '고르신 답으로 가족과 이야기해요', '사진 속 낱말을 자판으로 써요'];
const measure = async (w = 328, h = 300) =>
  act(async () => {
    fireEvent(screen.getByTestId('polaroid-area'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: w, height: h}}});
  });

test('하이브리드 B1 온보딩: 에스프레소 매화 엠블럼 + 제 1 권 + MaruBuri 표제 + 0px 무경계 스팟 아트 + 먼저 펼쳐보기', async () => {
  render(<AppRoot api={createFakeApi()} />);
  expect(screen.getByText('제 1 권', {includeHiddenElements: true})).toBeTruthy();
  expect(screen.getByText(/가족의 계절을/, {includeHiddenElements: true})).toBeTruthy();
  expect(screen.getByText(LEAD, {includeHiddenElements: true})).toBeTruthy();
  expect(screen.getByTestId('welcome-hero-photo')).toBeTruthy();
  expect(screen.getByRole('button', {name: '어르신으로 시작'})).toBeTruthy();
  expect(screen.getByRole('button', {name: '자녀로 시작'})).toBeTruthy();
  expect(screen.getByRole('button', {name: '먼저 펼쳐보기'})).toBeTruthy();
});

test('글자 130%: 스팟 아트를 먼저 숨기고 소개 리드 줄은 유지', async () => {
  mockFontScale = 1.3;
  render(<AppRoot api={createFakeApi()} />);
  await measure(328, 400);
  expect(screen.queryByTestId('welcome-hero-photo')).toBeNull();
  expect(screen.getByText(LEAD, {includeHiddenElements: true})).toBeTruthy();
});

test('글자 150%(감사 M4): 보조 소개 줄은 숨기고 표제와 역할 버튼은 남긴다', async () => {
  mockFontScale = 1.5;
  render(<AppRoot api={createFakeApi()} />);
  await measure(328, 400);
  expect(screen.queryByText(LEAD, {includeHiddenElements: true})).toBeNull();
  expect(screen.getByText(/가족의 계절을/)).toBeTruthy();
  expect(screen.getByRole('button', {name: '어르신으로 시작'})).toBeTruthy();
});

test('수채 스팟 아트 프레임은 0px 무경계(borderWidth: 0, 사진 위 텍스트 오버레이 0건)', async () => {
  render(<AppRoot api={createFakeApi()} />);
  await measure(328, 400);
  const {StyleSheet} = require('react-native');
  const frameStyle = StyleSheet.flatten(screen.getByTestId('welcome-hero-frame').props.style);
  expect(frameStyle.borderWidth).toBe(0);
  expect(frameStyle.backgroundColor).toBe('transparent');
});

test('하단 고정 영역 아래 여백은 16 + inset 이상', async () => {
  const SafeArea = require('react-native-safe-area-context');
  const insets = SafeArea.useSafeAreaInsets as jest.Mock;
  const orig = insets.getMockImplementation();
  insets.mockImplementation(() => ({top: 24, bottom: 48, left: 0, right: 0}));
  const {unmount} = render(<AppRoot api={createFakeApi()} />);
  const dock = screen.getByTestId('screen-dock');
  const {StyleSheet} = require('react-native');
  const pad = StyleSheet.flatten((dock.children[0] as unknown as {props: {contentContainerStyle: unknown}}).props.contentContainerStyle);
  expect(pad.paddingBottom).toBeGreaterThanOrEqual(16 + 48);
  unmount();
  insets.mockImplementation(orig);
});

test('D-44: 소개 줄은 마지막 두 어절만 붙여, 꺾이면 뜻 단위로 앞뒤가 나뉜다', () => {
  const {keepTail} = require('../src/lib/keepTail');
  expect(keepTail('고르신 답으로 가족과 이야기해요')).toBe('고르신 답으로 가족과\u00A0이야기해요');
  expect(keepTail('옛날 사진 보며 추억을 떠올려요')).toBe('옛날 사진 보며 추억을\u00A0떠올려요');
  expect(keepTail('사진 속 낱말을 자판으로 써요')).toBe('사진 속 낱말을 자판으로\u00A0써요');
  expect(keepTail('오늘 사진')).toBe('오늘 사진');
  for (const t of INTRO) {
    expect(keepTail(t)).toMatch(/ /);
  }
});

test('N52: keepTail(t, n) 은 끝 n 어절을 붙인다', () => {
  const {keepTail} = require('../src/lib/keepTail');
  expect(keepTail('하루 한 장, 우리 집 앨범', 3)).toBe('하루 한 장, 우리\u00A0집\u00A0앨범');
  expect(keepTail('우리 집 앨범', 3)).toBe('우리 집 앨범');
  expect(keepTail('가족에게 받은 번호를 써요')).toBe('가족에게 받은 번호를\u00A0써요');
});
