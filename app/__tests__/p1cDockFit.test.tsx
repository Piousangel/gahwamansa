// D-48(12-16 에뮬레이터, D-46 후속): P1c 320×640·글자 130%에서 약관 줄 3줄 + [이 번호로 연결하기] 2줄 + '다른 번호 쓰기'가
// Dock 상한(화면 40%)을 넘어 Dock 이 안에서 스크롤 → '다른 번호 쓰기'가 흐림에 반쯤 가렸다. 큰 글자 배치(다른 번호 쓰기는 본문 끝)는 1.5배부터라 걸리지 않았다.
// → Dock 내용이 아래 여백을 빼고도 잘리면(배율·폭과 상관없이) 큰 글자 배치로. 여백만 넘치는 320×640 100%는 그대로. 한 번 바꾸면 같은 창 크기·배율 동안 되돌리지 않는다(되돌리면 다시 넘쳐 오간다).
// jest 에는 레이아웃이 없어 Dock 스크롤의 onLayout·onContentSizeChange 를 손으로 보낸다(screenScrollEnd 와 같은 틀).
import React from 'react';
import {Text} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {press} from '../testUtils/flow';
import {createFakeApi} from '../src/features/fakeApi';
import {Screen} from '../src/ui/Screen';
import {typeCode} from '../testUtils/flow';

let mockWidth = 320;
let mockFontScale = 1.3;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: mockWidth, height: 640, scale: 3, fontScale: mockFontScale}),
}));
afterEach(() => {
  mockWidth = 320;
  mockFontScale = 1.3;
});

const dockSize = (view: number, content: number) => {
  const dock = screen.getByTestId('screen-dock-scroll');
  act(() => fireEvent(dock, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: mockWidth, height: view}}}));
  act(() => fireEvent(dock, 'contentSizeChange', mockWidth, content));
};

async function p1c(width: number, scale: number) {
  mockWidth = width;
  mockFontScale = scale;
  render(<AppRoot api={createFakeApi()} role="parent" />);
  await typeCode('123456');
  await waitFor(() => screen.getByRole('button', {name: '이 번호로 연결하기'}));
}
const otherInDock = () => within(screen.getByTestId('screen-dock')).queryByText('다른 번호 쓰기') !== null;
const otherInBody = () => within(screen.getByTestId('screen-body')).queryByText('다른 번호 쓰기') !== null;

describe('D-48 P1c: Dock 이 넘치면 다른 번호 쓰기를 본문 끝으로', () => {
  test('320dp·130%: Dock 이 상한(256)을 넘으면 큰 글자 배치 — Dock 에는 연결하기만, 다른 번호 쓰기는 본문 끝', async () => {
    await p1c(320, 1.3);
    expect(otherInDock()).toBe(true); // 재기 전에는 예전 배치
    dockSize(256, 310);
    await waitFor(() => expect(otherInBody()).toBe(true));
    expect(otherInDock()).toBe(false);
    expect(within(screen.getByTestId('screen-dock')).getByRole('button', {name: '이 번호로 연결하기'})).toBeTruthy();
    expect(screen.getByTestId('confirm-rest-body')).toBeTruthy();
  });

  test('바꾼 뒤 Dock 이 줄어 넘치지 않아도 되돌리지 않는다(오가지 않음)', async () => {
    await p1c(320, 1.3);
    dockSize(256, 310);
    await waitFor(() => expect(otherInBody()).toBe(true));
    dockSize(240, 240); // 다른 번호 쓰기가 빠져 줄어든 Dock
    expect(otherInBody()).toBe(true);
    expect(otherInDock()).toBe(false);
  });

  test('아래 여백만 넘치면(마지막 요소는 다 보임) 그대로 — 320×640 100% 실측(여백 40 중 22 넘침)', async () => {
    await p1c(320, 1);
    dockSize(256, 256 + 28 + 2); // jest 는 아래 안전 영역 0 → 여백 28. 여백을 빼면 2만 넘침
    expect(otherInDock()).toBe(true);
    expect(screen.queryByTestId('confirm-rest-body')).toBeNull();
  });

  test('Dock 이 넘치지 않으면 예전 그대로 Dock 에 셋 다(360dp·100%)', async () => {
    await p1c(360, 1);
    dockSize(220, 220);
    expect(otherInDock()).toBe(true);
    expect(screen.queryByTestId('confirm-rest-body')).toBeNull();
  });

  test('Dock 끝까지 내려 흐림이 사라진 상태여도 넘침으로 본다(스크롤 위치와 상관없음)', async () => {
    await p1c(320, 1.3);
    const dock = screen.getByTestId('screen-dock-scroll');
    act(() => fireEvent(dock, 'momentumScrollEnd', {nativeEvent: {contentOffset: {x: 0, y: 54}, contentSize: {width: 320, height: 310}, layoutMeasurement: {width: 320, height: 256}}}));
    await waitFor(() => expect(otherInBody()).toBe(true));
  });
});

describe('D-48 리뷰(high) 반영', () => {
  test('I2: 작은 글자 배치에서도 본문 창 높이를 접힘 계산에 넘긴다(넘침으로 큰 글자 배치가 된 뒤 Dock 이 그대로면 창 높이가 다시 오지 않는다)', async () => {
    await p1c(320, 1.3);
    const {Screen: S} = require('../src/ui/Screen');
    expect(screen.UNSAFE_getByType(S).props.onViewport).toEqual(expect.any(Function));
  });

  test('I3: 연결 중(redeeming)에 잠깐 넘친 값으로는 배치를 바꾸지 않는다', async () => {
    const api = createFakeApi();
    let release: () => void = () => {};
    const real = api.redeemInviteCode.bind(api);
    jest.spyOn(api, 'redeemInviteCode').mockImplementation(async c => {
      await new Promise<void>(r => (release = r));
      return real(c);
    });
    mockWidth = 320;
    mockFontScale = 1.3;
    render(<AppRoot api={api} role="parent" />);
    await typeCode('123456');
    await waitFor(() => screen.getByRole('button', {name: '이 번호로 연결하기'}));
    await press('이 번호로 연결하기');
    dockSize(256, 310);
    expect(screen.queryByTestId('confirm-rest-body')).toBeNull();
    expect(otherInDock()).toBe(true);
    await act(async () => release());
  });
});

describe('Screen onDockOverflow', () => {
  test('Dock 창·내용 높이가 바뀔 때마다 지금 넘침 여부(아래 여백 28을 빼고 4 넘게)를 알린다 — 스크롤로는 부르지 않는다', () => {
    const seen: boolean[] = [];
    render(
      <Screen bottom={<Text>아래 버튼</Text>} onDockOverflow={over => seen.push(over)}>
        <Text>본문</Text>
      </Screen>,
    );
    dockSize(256, 288); // 창 256(내용 0) → false, 내용 288(여백을 빼면 4) → false
    dockSize(256, 310); // 창 그대로(부르지 않음), 내용 310 → true
    const dock = screen.getByTestId('screen-dock-scroll');
    act(() => fireEvent.scroll(dock, {nativeEvent: {contentOffset: {x: 0, y: 20}, contentSize: {width: 320, height: 310}, layoutMeasurement: {width: 320, height: 256}}}));
    dockSize(244, 310); // I1: 창이 바뀌면(회전·글자 크기) 넘침이 그대로여도 다시 알린다
    dockSize(244, 250);
    expect(seen).toEqual([false, false, true, true, false]);
  });
});
