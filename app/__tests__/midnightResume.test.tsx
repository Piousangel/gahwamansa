// D-26(기기 대기열 "자정 경계: AppState active 재조회로 새 콘텐츠 반영"): 어제 코스를 하다 앱을 내려 두고
// 자정이 지나 다시 열면(포그라운드 복귀) 코스 홈이 서버의 새 날 기준(새 사진·안 한 단계)으로 바뀌어야 한다.
// 실제 시계를 넘기는 대신 fake API 의 '하루 넘기기'(서버가 날을 바꾼 것과 같음)와 AppState 'active' 로 재현한다.
import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {press, pressCourseNext} from '../testUtils/flow';
import {setupWarmAppRoot} from '../testUtils/warm';

setupWarmAppRoot();

function captureAppState() {
  const handlers: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => {
    handlers.push(h);
    return {
      remove: () => {
        const idx = handlers.indexOf(h);
        if (idx >= 0) {
          handlers.splice(idx, 1);
        }
      },
    };
  }) as never);
  return async (state: string) => {
    await act(async () => {
      [...handlers].forEach(h => h(state));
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

test('실제 실행(role 미지정·restore): 연결된 어르신이 자정 뒤 복귀하면 새 날로 바뀐다', async () => {
  const send = captureAppState();
  const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
  const load = jest.spyOn(api, 'getTodayContent');
  // App.tsx + DevMenuHost.stub(production) / DevMenuHost 기본(staging)은 role prop 없이 restore 만 넘긴다
  render(<AppRoot api={api} restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));
  const before = (await api.getTodayContent())!.day_index;
  const calls = load.mock.calls.length;

  api.__dev.nextDay();
  await send('background');
  await send('active');

  await waitFor(() => expect(screen.queryByLabelText(/^사진 보기, 했어요/)).toBeNull());
  expect(load.mock.calls.length).toBeGreaterThan(calls);
  expect((await api.getTodayContent())!.day_index).not.toBe(before);
});

test('실제 실행(role 미지정): 역할 선택 → 미연결 코스 보기에서 같은 날 복귀는 진행 유지, 자정 뒤 복귀는 새 날로 바뀐다', async () => {
  const send = captureAppState();
  const api = createFakeApi({linked: false});
  const load = jest.spyOn(api, 'getTodayContent');
  render(<AppRoot api={api} restore />);
  await waitFor(() => screen.getByRole('button', {name: /부모님 휴대폰이에요/}));
  await press(/부모님 휴대폰이에요/);
  await press('코스 보기');
  await waitFor(() => screen.getByTestId('date-line'));

  await pressCourseNext();
  await press('다 봤어요');
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));

  // 같은 날 복귀: 서버 재조회 후에도 미연결 화면 진행이 유지된다
  const sameDayCalls = load.mock.calls.length;
  await send('background');
  await send('active');
  await waitFor(() => expect(load.mock.calls.length).toBeGreaterThan(sameDayCalls));
  expect(screen.getByLabelText(/^사진 보기, 했어요/)).toBeTruthy();

  // 자정 뒤 복귀: 새 날 콘텐츠로 바뀌어 완료 표시가 초기화된다
  const nextDayCalls = load.mock.calls.length;
  api.__dev.nextDay();
  await send('background');
  await send('active');
  await waitFor(() => expect(screen.queryByLabelText(/^사진 보기, 했어요/)).toBeNull());
  expect(load.mock.calls.length).toBeGreaterThan(nextDayCalls);
});

test('번호 입력 화면(콘텐츠 로드 전)과 자녀 역할에서는 포그라운드 복귀가 getTodayContent 를 부르지 않는다', async () => {
  const send = captureAppState();
  const parentApi = createFakeApi({linked: false});
  const parentLoad = jest.spyOn(parentApi, 'getTodayContent');
  render(<AppRoot api={parentApi} restore />);
  await waitFor(() => screen.getByRole('button', {name: /부모님 휴대폰이에요/}));
  await press(/부모님 휴대폰이에요/);
  await waitFor(() => screen.getByText('가족에게 받은 번호를 써 주세요'));
  await send('background');
  await send('active');
  expect(parentLoad).not.toHaveBeenCalled();
  screen.unmount();

  const childApi = createFakeApi({who: 'child', childFamily: true, childLinked: true, consented: true});
  const childLoad = jest.spyOn(childApi, 'getTodayContent');
  render(<AppRoot api={childApi} restore />);
  await waitFor(() => screen.getByText('우리 집 앨범'));
  await send('background');
  await send('active');
  expect(childLoad).not.toHaveBeenCalled();
});

test('연결된 어르신이 모두 지우기 후 처음으로 돌아오면 포그라운드 복귀 재조회가 멈춘다', async () => {
  const send = captureAppState();
  const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
  const load = jest.spyOn(api, 'getTodayContent');
  render(<AppRoot api={api} restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));

  await press('설정');
  await waitFor(() => screen.getByTestId('settings-row-delete'));
  await act(async () => {
    fireEvent.press(screen.getByTestId('settings-row-delete'));
  });
  await waitFor(() => screen.getByText('모두 지울까요?'));
  await act(async () => {
    fireEvent.press(within(screen.getByTestId('ds-dock')).getByRole('button', {name: '모두 지우기'}));
  });
  await waitFor(() => screen.getByTestId('delete-confirm2-action'));
  await act(async () => {
    fireEvent.press(screen.getByTestId('delete-confirm2-action'));
  });
  await waitFor(() => screen.getByRole('button', {name: '처음으로'}));
  await press('처음으로');
  await waitFor(() => screen.getByTestId('connect-first'));

  // clear()로 content 가 비워진 뒤(Connect)에도 재조회하지 않는다
  const callsAfterClear = load.mock.calls.length;
  await send('background');
  await send('active');
  expect(load.mock.calls.length).toBe(callsAfterClear);

  // resetRole()로 역할 선택으로 돌아가면 리스너가 해제된다
  await press('처음으로');
  await waitFor(() => screen.getByRole('button', {name: /부모님 휴대폰이에요/}));
  await send('background');
  await send('active');
  expect(load.mock.calls.length).toBe(callsAfterClear);
});
