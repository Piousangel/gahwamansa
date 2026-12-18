// N62(12-18): C5 자녀 '지난 날' 탭 — 옛 Screen 흐림이 첫 화면 끝 카드를 가르던 것(R-15, 360×780 100%에서도 보기 칸이 탭 막대에 잘림)과
// 제목 "엄마의 지난 / 날"(360×780 200%). C5 리뷰 L3(11-20)는 R-15 를 v4 목록 틀까지 미뤘으나 #418 결정(부모 지난 날 지금 적용)에 맞춰 지금 고친다.
// 카드(child-past-item)는 목록(child-past-list)의 직계여야 R-22 예외가 서므로(testUtils/designRules) 카드 자체를 접힘 단위로 잰다.
import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, getDefaultNormalizer, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import type {HistoryItem} from '../src/features/types';
import {MORE_BAND_H} from '../src/ui/ds/MoreBand';
import {signViolations} from '../testUtils/designRules';
import {setupWarmAppRoot} from '../testUtils/warm';

setupWarmAppRoot();

const it = (d: string, a: string, b: string, pick: string): HistoryItem => ({answeredDate: d, promptShort: `${a}와 ${b} 중`, optionA: a, optionB: b, choiceLabel: pick});
const hist = [it('2020-11-18', '봄', '가을', '봄'), it('2020-11-17', '시장', '공원', '시장'), it('2020-11-16', '국수', '수제비', '국수')];

const ids = (re: RegExp) => screen.UNSAFE_root.findAll(n => typeof n.type === 'string' && re.test(n.props?.testID ?? '')).map(n => n.props.testID as string);
const style = (id: string) => (StyleSheet.flatten(screen.getByTestId(id).props.style) ?? {}) as Record<string, unknown>;
const layNode = (node: ReturnType<typeof screen.getByTestId>, h: number) => fireEvent(node, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: h}}});
const lay = (id: string, h: number) => layNode(screen.getByTestId(id), h);
const cards = () => screen.getAllByTestId('child-past-item');
const cardTop = (i: number) => (StyleSheet.flatten(cards()[i].props.style) ?? {}).marginTop as number;

async function openPast(api: ReturnType<typeof createFakeApi>) {
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByRole('tab', {name: '지난 날'}));
  fireEvent.press(screen.getByRole('tab', {name: '지난 날'}));
  await waitFor(() => screen.getByTestId('child-past-fold'));
}

test('접힘 단위 = 보조 줄 · 카드 하나씩 · 이야기 주제 행, 카드는 목록의 직계 그대로(R-22 예외 유지)', async () => {
  await openPast(createFakeApi({consented: true, history: hist}));
  expect(ids(/^child-past-unit-/)).toEqual(['child-past-unit-sub', 'child-past-unit-topic']); // 카드는 감싸지 않고 카드 자체가 단위
  expect(cards()).toHaveLength(3);
  const hostParent = (n: {parent: unknown}) => {
    let q = n.parent as {type: unknown; parent: unknown; props: {testID?: string}} | null;
    while (q && typeof q.type !== 'string') {
      q = q.parent as typeof q;
    }
    return q;
  };
  expect(cards().map(c => hostParent(c)?.props.testID)).toEqual(['child-past-list', 'child-past-list', 'child-past-list']);
  expect(signViolations(screen.UNSAFE_root)).toEqual([]);
});

test('첫 화면 끝에 걸친 카드는 통째로 민다 — 카드 높이에 위 간격(8)을 더해 쌓는다, 첫 카드는 밀지 않는다', async () => {
  await openPast(createFakeApi({consented: true, history: hist}));
  // 보조 40 · 첫 카드 16+180 · 둘째 카드 8+180(236~424)이 접힘 400 − 24 = 376 에 걸림(탭 안이라 띠 아래 여백 0)
  await act(async () => {
    lay('screen-body-area', 400);
    lay('child-past-fold', 0);
    lay('child-past-unit-sub', 40);
    cards().forEach(c => layNode(c, 180));
    lay('child-past-unit-topic', 80);
  });
  expect(cardTop(1)).toBe(8 + (400 - MORE_BAND_H - 236) + 1);
  expect(cardTop(0)).toBe(16);
  expect(cardTop(2)).toBe(8);
});

test('리뷰: 본문 영역은 불러오는 중에 한 번만 재진다 — 목록이 온 뒤에도 그 값으로 접는다(onBodyArea 를 늘 단다)', async () => {
  const api = createFakeApi({consented: true, history: hist});
  const orig = api.fetchAnswerHistory.bind(api);
  let release: () => void = () => {};
  api.fetchAnswerHistory = () => new Promise(res => (release = () => res(orig())));
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByRole('tab', {name: '지난 날'}));
  fireEvent.press(screen.getByRole('tab', {name: '지난 날'}));
  await waitFor(() => screen.getByTestId('child-past'));
  expect(screen.queryByTestId('child-past-fold')).toBeNull(); // 아직 불러오는 중
  await act(async () => lay('screen-body-area', 400)); // 기기에서는 이때 한 번뿐(크기가 그대로면 다시 안 온다)
  await act(async () => release());
  await waitFor(() => screen.getByTestId('child-past-fold'));
  await act(async () => {
    lay('child-past-fold', 0);
    lay('child-past-unit-sub', 40);
    cards().forEach(c => layNode(c, 180));
    lay('child-past-unit-topic', 80);
  });
  expect(cardTop(1)).toBe(8 + (400 - MORE_BAND_H - 236) + 1);
});

test('흐림 대신 공용 \'더 있음\' 띠(R-19)', async () => {
  await openPast(createFakeApi({consented: true, history: hist}));
  const body = screen.getByTestId('screen-body');
  await act(async () => {
    fireEvent(body, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 400}}});
    fireEvent(body, 'contentSizeChange', 312, 1200);
  });
  expect(screen.getByTestId('screen-more-band', {includeHiddenElements: true})).toBeTruthy();
  expect(screen.queryByTestId('screen-more', {includeHiddenElements: true})).toBeNull();
});

test('어르신이 여럿이면 호칭 머리글은 첫 카드와 붙여 민다(머리글만 첫 화면 끝에 남지 않게)', async () => {
  const api = createFakeApi({consented: true, parents: [{title: '엄마', history: hist.slice(0, 1)}, {title: '아빠', history: hist.slice(1, 2)}]});
  await openPast(api);
  expect(ids(/^child-past-unit-/)).toEqual(['child-past-unit-sub', 'child-past-unit-head-parent-1', 'child-past-unit-head-parent-2', 'child-past-unit-topic']);
  expect(cards()).toHaveLength(2);
  // 보조 40 · 엄마 머리 56(위 16 포함, 40~96) · 카드 8+180(96~284) · 아빠 머리 56(284~340) · 카드 8+180(340~528) — 카드가 376 에 걸리면 머리째
  await act(async () => {
    lay('screen-body-area', 400);
    lay('child-past-fold', 0);
    lay('child-past-unit-sub', 40);
    lay('child-past-unit-head-parent-1', 56); // 감싸는 View 높이는 위 여백 16 을 포함한다
    lay('child-past-unit-head-parent-2', 56);
    cards().forEach(c => layNode(c, 180));
    lay('child-past-unit-topic', 80);
  });
  expect(style('child-past-unit-head-parent-2').paddingTop).toBe(16);
  expect(style('child-past-unit-head-parent-2').marginTop).toBe(400 - MORE_BAND_H - 284 + 1);
  expect(cardTop(1)).toBe(8); // 머리글째 밀었으니 카드는 제 간격 그대로
  expect(cardTop(0)).toBe(8);
});

test('제목은 끝 두 어절을 붙인다("엄마의 지난 / 날" 방지), 읽기 이름은 보통 빈칸', async () => {
  await openPast(createFakeApi({consented: true, parentTitle: '엄마', history: hist}));
  const raw = {normalizer: getDefaultNormalizer({collapseWhitespace: false})};
  expect(screen.getByText('엄마의 지난\u00A0날', {...raw, includeHiddenElements: true})).toBeTruthy();
  expect(screen.getByRole('header', {name: '엄마의 지난 날'})).toBeTruthy(); // 기본 정규화는 NBSP 도 빈칸으로 본다
});
