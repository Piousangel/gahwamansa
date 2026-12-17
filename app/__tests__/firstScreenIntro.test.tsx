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

const INTRO = ['옛날 사진 보며 추억을 떠올려요', '고르신 답으로 가족과 이야기해요', '사진 속 낱말을 자판으로 써요'];
const measure = async (w = 328, h = 300) =>
  act(async () => {
    fireEvent(screen.getByTestId('polaroid-area'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: w, height: h}}});
  });

test('소개: 워드마크 아래 제목 + 아이콘 달린 항목 3줄, 예전 한 줄 설명 없음', async () => {
  render(<AppRoot api={createFakeApi()} />);
  expect(screen.getByText('하루 한 장, 우리 집 앨범', {includeHiddenElements: true})).toBeTruthy();
  for (const t of INTRO) {
    expect(screen.getByText(t, {includeHiddenElements: true})).toBeTruthy();
  }
  for (const n of ['icon-photo', 'icon-pencil', 'icon-family']) {
    expect(screen.getByTestId(n, {includeHiddenElements: true})).toBeTruthy();
  }
  expect(screen.queryByText('옛날 사진 한 장으로 가족과 이야기를 나눠요')).toBeNull();
});

test('소개는 한 번에 읽힌다(제목. 항목1. 항목2. 항목3)', () => {
  render(<AppRoot api={createFakeApi()} />);
  expect(
    screen.getByLabelText('하루 한 장, 우리 집 앨범. 옛날 사진 보며 추억을 떠올려요. 고르신 답으로 가족과 이야기해요. 사진 속 낱말을 자판으로 써요'),
  ).toBeTruthy();
});

test('글자 130%: 사진을 먼저 숨기고 소개 3줄은 유지', async () => {
  mockFontScale = 1.3;
  render(<AppRoot api={createFakeApi()} />);
  await measure(328, 400);
  expect(screen.queryByTestId('intro-photo')).toBeNull();
  for (const t of INTRO) {
    expect(screen.getByText(t, {includeHiddenElements: true})).toBeTruthy();
  }
});

test('글자 150%(감사 M4): 기능 3줄은 숨기고 소개 한 줄은 남긴다, 질문·버튼도 남는다', async () => {
  mockFontScale = 1.5;
  render(<AppRoot api={createFakeApi()} />);
  await measure(328, 400);
  expect(screen.queryByText(INTRO[0], {includeHiddenElements: true})).toBeNull();
  expect(screen.getByText('하루 한 장, 우리 집 앨범')).toBeTruthy();
  expect(screen.getByText('이 휴대폰은 누구 거예요?')).toBeTruthy();
});

test('셋째 항목은 두 줄이 되어도 확정 문구를 유지한다, 소개에 판단어 「취향」은 없다(기획 v2.1 Q1·#298 QA-3 M3)', async () => {
  render(<AppRoot api={createFakeApi()} />);
  const third = screen.getByText(INTRO[2], {includeHiddenElements: true});
  await act(async () => {
    fireEvent(third, 'textLayout', {nativeEvent: {lines: [{}, {}]}});
  });
  expect(screen.getByText(INTRO[2], {includeHiddenElements: true})).toBeTruthy();
  expect(screen.queryByText(/취향/, {includeHiddenElements: true})).toBeNull();
  expect(third.props.numberOfLines).toBeUndefined();
});

test('폴라로이드 틀 반경 3 이하·사진 반경 0', async () => {
  render(<AppRoot api={createFakeApi()} />);
  await measure(328, 400);
  const {StyleSheet} = require('react-native');
  expect(StyleSheet.flatten(screen.getByTestId('intro-front-frame').props.style).borderRadius).toBeLessThanOrEqual(3);
  expect(StyleSheet.flatten(screen.getByTestId('intro-photo').props.style).borderRadius ?? 0).toBe(0);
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
  unmount(); // 마운트된 채로 훅 구현을 바꾸면 훅 순서가 달라진다 → 먼저 내린 뒤 되돌림
  insets.mockImplementation(orig);
});

test('D-44: 소개 줄은 마지막 두 어절만 붙여, 꺾이면 뜻 단위로 앞뒤가 나뉜다', () => {
  const {keepTail} = require('../src/lib/keepTail');
  // 둘째 줄: "고르신 / 답으로 가족과 이야기해요"(한 낱말만 남음)가 아니라 "고르신 답으로 / 가족과 이야기해요"
  expect(keepTail('고르신 답으로 가족과 이야기해요')).toBe('고르신 답으로 가족과\u00A0이야기해요');
  // 좁은 화면에서도 "옛날 사진 보며 / 추억을 떠올려요", "사진 속 낱말을 / 자판으로 써요"
  expect(keepTail('옛날 사진 보며 추억을 떠올려요')).toBe('옛날 사진 보며 추억을\u00A0떠올려요');
  expect(keepTail('사진 속 낱말을 자판으로 써요')).toBe('사진 속 낱말을 자판으로\u00A0써요');
  // 두 어절 이하는 그대로(붙이면 꺾일 곳이 없어진다)
  expect(keepTail('오늘 사진')).toBe('오늘 사진');
  // 지금 문구 세 줄 모두 줄바꿈 가능한 빈칸이 남는다(통째로 붙어 넘치지 않게)
  for (const t of INTRO) {
    expect(keepTail(t)).toMatch(/ /);
  }
});

test('N52: keepTail(t, n) 은 끝 n 어절을 붙인다 — 소개 제목은 "하루 한 장, / 우리 집 앨범"(150%·320dp 에서 "앨범"만 남지 않게)', () => {
  const {keepTail} = require('../src/lib/keepTail');
  expect(keepTail('하루 한 장, 우리 집 앨범', 3)).toBe('하루 한 장, 우리\u00A0집\u00A0앨범');
  expect(keepTail('우리 집 앨범', 3)).toBe('우리 집 앨범'); // n 어절 이하는 그대로(꺾일 곳이 남게)
  expect(keepTail('가족에게 받은 번호를 써요')).toBe('가족에게 받은 번호를\u00A0써요'); // 기본 2
});

test('N52: 소개 제목·역할 단추 설명도 끝 어절을 붙인다(읽기 이름은 보통 빈칸)', () => {
  const {getDefaultNormalizer} = require('@testing-library/react-native');
  const raw = {normalizer: getDefaultNormalizer({collapseWhitespace: false})};
  render(<AppRoot api={createFakeApi()} />);
  expect(screen.getByText('부모님께 보낼 번호를\u00A0만들어요', raw)).toBeTruthy();
  expect(screen.getByText('가족에게 받은 번호를\u00A0써요', raw)).toBeTruthy();
  expect(screen.getByRole('button', {name: '부모님 휴대폰이에요. 가족에게 받은 번호를 써요'})).toBeTruthy();
  expect(screen.getAllByTestId('intro-title').map(t => [t.props.children].flat().join(''))).toEqual(['하루 한 장, 우리\u00A0집\u00A0앨범']);
});

test('D-45: 질문 제목도 마지막 두 어절을 붙여 "이 휴대폰은 / 누구 거예요?"로 꺾인다(200%·320dp 에서 "거예요?"만 남지 않게)', async () => {
  render(<AppRoot api={createFakeApi()} />);
  const q = screen.getByRole('header', {name: /휴대폰은 누구/});
  const text = [q.props.children].flat().join('');
  expect(text).toBe('이 휴대폰은 누구\u00A0거예요?');
  // 읽는 글자는 같다(NBSP 는 빈칸으로 읽힌다) — 시험·화면 읽기에서 문구 그대로 찾힌다
  expect(screen.getByText('이 휴대폰은 누구 거예요?')).toBeTruthy();
});

