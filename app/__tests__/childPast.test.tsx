// 버그(PM 감사 C5): 자녀 "지난 답" 탭이 데이터가 있어도 늘 빈 문구를 보여 줬다
import React from 'react';
import {fireEvent, getDefaultNormalizer, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {setupWarmAppRoot} from '../testUtils/warm';
import {formatAnswerDate} from '../src/features/home/formatDate';

// 첫 테스트만 콜드 스타트(첫 로드·첫 렌더)를 떠안지 않게 파일 시작 때 한 번 예열(#245 M2, testUtils/warm)
setupWarmAppRoot();

const openPast = async () => {
  await waitFor(() => screen.getByRole('tab', {name: '지난 날'}));
  fireEvent.press(screen.getByRole('tab', {name: '지난 날'}));
  await waitFor(() => screen.getByTestId('child-past'));
};

test('답이 있으면 지난 답 탭에 질문·고른 답·날짜가 보이고 빈 문구는 없다', async () => {
  const api = createFakeApi({
    consented: true,
    history: [{answeredDate: '2020-11-16', promptShort: '봄과 가을 중', choiceLabel: '가을'}],
  });
  render(<AppRoot api={api} role="child" />);
  await openPast();
  await waitFor(() => screen.getByTestId('child-past-item'));
  expect(screen.getByTestId('child-past-item')).toHaveTextContent(/2020년 11월 16일.*봄과 가을 중.*가을/);
  expect(screen.getAllByText('가을', {includeHiddenElements: true}).length).toBeGreaterThan(0); // 팻말 글자는 화면 읽기에서 숨김(카드 한 줄로 읽음, #239 M1)
  expect(screen.queryByText('고르신 답이 생기면 여기에 보여요')).toBeNull();
});

test('N51 줄바꿈: 날짜 줄은 끝 두 어절을 붙여 끝 낱말 하나만 다음 줄로 떨어지지 않게', async () => {
  const api = createFakeApi({consented: true, history: [{answeredDate: '2020-11-16', promptShort: '라디오 듣기와 텔레비전 보기 중', choiceLabel: '라디오 듣기'}]});
  render(<AppRoot api={api} role="child" />);
  await openPast();
  await waitFor(() => screen.getByTestId('child-past-item'));
  const raw = {normalizer: getDefaultNormalizer({collapseWhitespace: false})};
  expect(screen.getByText(`${formatAnswerDate('2020-11-16')}\u00A0· 라디오 듣기와 텔레비전 보기\u00A0중`, raw)).toBeTruthy(); // N52: '·'는 날짜에 붙인다
  expect(screen.getByTestId('child-past-item').props.accessibilityLabel).toContain('라디오 듣기와 텔레비전 보기 중'); // 읽기 이름은 보통 빈칸
});

test('답이 없을 때만 빈 문구, 나누지 않으면 그 안내', async () => {
  const {unmount} = render(<AppRoot api={createFakeApi({consented: true, history: []})} role="child" />);
  await openPast();
  await waitFor(() => expect(screen.getAllByText('고르신 답이 생기면 여기에 보여요').length).toBeGreaterThan(0));
  unmount();
  render(<AppRoot api={createFakeApi({consented: false})} role="child" />);
  await openPast();
  await waitFor(() => expect(screen.getAllByText('지금은 답이 보이지 않아요').length).toBeGreaterThan(0));
});

test('불러오기 실패면 빈 문구가 아니라 오류와 다시 시도', async () => {
  render(<AppRoot api={createFakeApi({consented: true, failHistory: 1})} role="child" />);
  await openPast();
  await waitFor(() => screen.getByTestId('child-past-error'));
  expect(screen.queryByText('고르신 답이 생기면 여기에 보여요', {includeHiddenElements: false})).toBeNull();
});
