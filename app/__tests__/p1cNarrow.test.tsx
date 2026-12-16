// D-46(12-16 에뮬레이터): 320dp 폭·글자 100%(작은 폰, 또는 '화면 크기 확대' 설정)에서 P1c 번호가 '123 / 456' 두 줄로 꺾여
// 카드가 첫 화면 끝에 걸치고 뒷줄 '456' 이 흐림에 덮였다(확인할 번호가 반만 보임). 360 폭은 100%·130% 모두 한 줄.
// → 좁은 폭(360 미만)에서는 글자 배율과 상관없이 한 줄 번호(글자 간격 1·카드 좌우 12·확대 상한 1.2, 원래 1.6배 이상용)를 쓴다.
import React from 'react';
import {StyleSheet} from 'react-native';
import {render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {typeCode} from '../testUtils/flow';

let mockWidth = 320;
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: mockWidth, height: 640, scale: 3, fontScale: mockFontScale}),
}));
afterEach(() => {
  mockWidth = 320;
  mockFontScale = 1;
});

async function p1c(width: number, scale = 1) {
  mockWidth = width;
  mockFontScale = scale;
  render(<AppRoot api={createFakeApi()} role="parent" />);
  await typeCode('123456');
  await waitFor(() => screen.getByRole('button', {name: '이 번호로 연결하기'}));
  const codeText = screen.getByText('123 456');
  return {
    code: StyleSheet.flatten(codeText.props.style),
    cap: codeText.props.maxFontSizeMultiplier as number | undefined,
    card: StyleSheet.flatten(screen.getByTestId('confirm-card').props.style),
  };
}

test.each([
  [320, 1],
  [320, 1.3],
  [340, 1],
])('D-46: %sdp 폭·글자 %s배 — 번호는 한 줄 모양(글자 간격 1, 카드 좌우 12, 확대 상한 1.2)', async (w, f) => {
  const {code, cap, card} = await p1c(w, f);
  expect(code.letterSpacing).toBe(1);
  expect(cap).toBe(1.2);
  expect(card.paddingHorizontal).toBe(12);
});

test('D-46 대조: 360dp 폭·글자 1배는 예전 그대로(글자 간격 6, 한 줄용 확대 상한 1.2 아님) — 에뮬레이터 실측 한 줄', async () => {
  const {code, cap, card} = await p1c(360, 1);
  expect(code.letterSpacing).toBe(6);
  expect(cap).not.toBe(1.2);
  expect(card.paddingHorizontal).toBeUndefined();
});

test('D-46: 좁은 폭이어도 글자 1배면 약관 고지는 긴 문장 그대로(짧은 고지는 글자 1.6배 이상만)', async () => {
  await p1c(320, 1);
  expect(screen.queryByTestId('legal-short')).toBeNull();
});
