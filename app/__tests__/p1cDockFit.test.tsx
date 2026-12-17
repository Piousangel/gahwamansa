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
    // D-05 후속(12-17): 창은 본문 영역(띠 자리 포함)에서 잰다 — 띠가 나오고 사라져도 기준이 흔들리지 않게
    expect(screen.UNSAFE_getByType(S).props.onBodyArea).toEqual(expect.any(Function));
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

// D-05 후속(12-17 에뮬레이터 3버튼 내비 확인 중 발견): P1c 320×640·200% 첫 화면은 번호 카드 아래가 빈칸(R-15 로 민 자리)인데,
// 옛 흐림(28)은 빈칸 위라 보이지 않아 아래에 단서 줄·안심 줄·'다른 번호 쓰기'가 더 있는 줄 알 수 없었다(D-42 의 P1 과 같은 문제).
// → P1 처럼 ds '더 있음' 띠. 접힘 기준은 본문 영역 − 띠(Dock 이 있어 띠 아래 여백 0) — 띠가 나오고 사라져도 그대로
describe('D-05 후속 P1c: 옛 흐림 대신 ds 띠, 접힘 기준은 본문 영역 − 띠', () => {
  const {layout} = require('../src/ui/tokens');
  const {MORE_BAND_H} = require('../src/ui/ds/MoreBand');
  const G = layout.bodyPadding.gap;
  const lay = (id: string, y: number, h: number) =>
    act(() => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}}));
  const items = () => ['title', 'card', 'from', 'safe', 'rest'].filter(k => screen.queryByTestId(`confirm-item-${k}`));
  const marginTop = (k: string) => (require('react-native').StyleSheet.flatten(screen.getByTestId(`confirm-item-${k}`).props.style)?.marginTop ?? 0) as number;

  test('큰 글자 배치(200%): 본문이 넘치면 아래 \'더 있음\' 띠, 옛 흐림 없음', async () => {
    await p1c(320, 2);
    const body = screen.getByTestId('screen-body');
    act(() => {
      fireEvent(body, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 300}}});
      fireEvent(body, 'contentSizeChange', 320, 700);
    });
    expect(screen.getByTestId('screen-more-band')).toBeTruthy();
    expect(screen.queryByTestId('screen-more')).toBeNull();
  });

  test('작은 글자 배치(360·100%)는 예전 흐림 그대로 — 접힘 규칙이 없어 띠만큼 창이 줄면 번호 카드가 띠에 걸린다', async () => {
    await p1c(360, 1);
    const body = screen.getByTestId('screen-body');
    act(() => {
      fireEvent(body, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 360, height: 300}}});
      fireEvent(body, 'contentSizeChange', 360, 700);
    });
    expect(screen.queryByTestId('screen-more-band')).toBeNull();
    expect(screen.getByTestId('screen-more', {includeHiddenElements: true})).toBeTruthy();
  });

  test('Dock 넘침 표시는 띠가 아니라 흐림 — 띠는 Dock 창을 줄여 D-48 넘침 판정을 다시 켰다(320×640 3버튼 130% 실측)', async () => {
    await p1c(320, 1.3);
    dockSize(256, 310);
    await waitFor(() => expect(otherInBody()).toBe(true));
    expect(screen.queryByTestId('screen-dock-more-band')).toBeNull();
  });

  test('첫 화면 끝 띠 자리(24)에 걸친 요소는 민다(뒤 요소가 있어 넘침) — 띠가 나와 스크롤 창이 줄어도 간격은 그대로', async () => {
    await p1c(320, 2);
    const keys = items();
    const target = keys[2]; // 셋째 요소부터 민다(제목·카드는 밀지 않음)
    const hs = keys.map(() => 100);
    const tops = hs.map((_, i) => hs.slice(0, i).reduce((a, h) => a + h, 0) + i * G);
    const area = tops[2] + hs[2] + 10; // 셋째 요소 아래 끝이 본문 영역 끝보다 10 위 = 띠 자리(24) 안
    lay('screen-body-area', 0, area);
    lay('screen-body', 0, area); // 띠가 아직 없다(스크롤 창 = 본문 영역)
    lay('confirm-block', 0, 900);
    keys.forEach((k, i) => lay(`confirm-item-${k}`, tops[i], hs[i]));
    await waitFor(() => expect(marginTop(target)).toBeGreaterThan(0));
    const pushed = marginTop(target);
    expect(tops[2] + pushed).toBeGreaterThanOrEqual(area - MORE_BAND_H); // 민 요소의 위 끝(묶음 간격은 그대로 + 민 간격)이 접힘 기준(본문 영역 − 띠) 밖으로
    lay('screen-body', 0, area - MORE_BAND_H); // 띠가 나와 스크롤 창이 줄었다
    expect(marginTop(target)).toBe(pushed);
  });

  // 리뷰 high I1: 묶음이 본문 영역에 들어가(내용 = 묶음 끝 + 아래 여백 24 가 넘침 판정 4 이내) 띠가 나오지 않으면 밀지 않는다.
  //   늘 '본문 영역 − 띠'로 밀면 마지막 요소 아래 끝이 그 사이(4dp 폭)일 때 민 간격 때문에 없던 넘침·띠가 생긴다
  const {MORE_SLACK} = require('../src/ui/Screen');
  const fitCase = async (over: number) => {
    await p1c(320, 2);
    const keys = items();
    const hs = keys.map(() => 100);
    const tops = hs.map((_, i) => hs.slice(0, i).reduce((a, h) => a + h, 0) + i * G);
    const blockBottom = tops[keys.length - 1] + 100;
    const area = blockBottom + layout.bodyPadding.bottom - over; // 내용(묶음 끝 + 아래 여백) − 본문 영역 = over
    lay('screen-body-area', 0, area);
    lay('screen-body', 0, area);
    lay('confirm-block', 0, blockBottom);
    keys.forEach((k, i) => lay(`confirm-item-${k}`, tops[i], hs[i]));
    return keys[keys.length - 1];
  };

  test('묶음이 본문 영역에 들어가면(넘침 ≤ 판정 여유) 띠 자리에 걸쳐도 밀지 않는다', async () => {
    const last = await fitCase(MORE_SLACK);
    await act(async () => {}); // 효과(접힘 계산)를 다 돌린 뒤
    expect(marginTop(last)).toBe(0);
  });

  test('판정 여유를 넘어 넘치면(띠가 나옴) 띠 자리에 걸친 마지막 요소를 민다', async () => {
    const last = await fitCase(MORE_SLACK + 2);
    await waitFor(() => expect(marginTop(last)).toBeGreaterThan(0));
  });
});
