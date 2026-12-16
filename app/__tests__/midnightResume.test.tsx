// D-26(기기 대기열 "자정 경계: AppState active 재조회로 새 콘텐츠 반영"): 어제 코스를 하다 앱을 내려 두고
// 자정이 지나 다시 열면(포그라운드 복귀) 코스 홈이 서버의 새 날 기준(새 사진·안 한 단계)으로 바뀌어야 한다.
// 실제 시계를 넘기는 대신 fake API 의 '하루 넘기기'(서버가 날을 바꾼 것과 같음)와 AppState 'active' 로 재현한다.
import React from 'react';
import {AppState} from 'react-native';
import {act, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {setupWarmAppRoot} from '../testUtils/warm';

setupWarmAppRoot();

function captureAppState() {
  const handlers: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => {
    handlers.push(h);
    return {remove: () => {}};
  }) as never);
  return async (state: string) => {
    await act(async () => {
      handlers.forEach(h => h(state));
    });
  };
}

afterEach(() => jest.restoreAllMocks());

test('자정이 지나 앱으로 돌아오면 코스 홈이 새 날(안 한 단계)로 바뀐다', async () => {
  const send = captureAppState();
  const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
  const load = jest.spyOn(api, 'getTodayContent');
  render(<AppRoot api={api} role="parent" restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));
  const before = (await api.getTodayContent())!.day_index;
  const calls = load.mock.calls.length;

  api.__dev.nextDay(); // 서버 기준 날이 바뀜(어제 한 단계는 오늘 것이 아님)
  await send('background');
  await send('active');

  await waitFor(() => expect(screen.queryByLabelText(/^사진 보기, 했어요/)).toBeNull());
  expect(load.mock.calls.length).toBeGreaterThan(calls); // 돌아올 때 서버에 다시 물었다
  expect((await api.getTodayContent())!.day_index).not.toBe(before);
});

test('같은 날 돌아오면 한 단계는 그대로다(재조회가 화면 진행을 지우지 않음)', async () => {
  const send = captureAppState();
  const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
  render(<AppRoot api={api} role="parent" restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));
  await send('background');
  await send('active');
  expect(screen.getByLabelText(/^사진 보기, 했어요/)).toBeTruthy();
});
