// D-26(기기 대기열 "자정 경계: AppState active 재조회로 새 콘텐츠 반영"): 어제 코스를 하다 앱을 내려 두고
// 자정이 지나 다시 열면(포그라운드 복귀) 코스 홈이 서버의 새 날 기준(새 사진·안 한 단계)으로 바뀌어야 한다.
// 실제 시계를 넘기는 대신 fake API 의 '하루 넘기기'(서버가 날을 바꾼 것과 같음)와 AppState 'active' 로 재현한다.
import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import type {TodayContent} from '../src/features/types';
import {navRef} from '../src/navigation/navRef';
import {press, pressCourseNext} from '../testUtils/flow';
import {setupWarmAppRoot} from '../testUtils/warm';

setupWarmAppRoot();

function captureAppState() {
  const handlers: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((type: string, h: (s: string) => void) => {
    if (type !== 'change') {
      return {remove: () => {}};
    }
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
  const send = async (state: string) => {
    await act(async () => {
      [...handlers].forEach(h => h(state));
    });
  };
  return {send, count: () => handlers.length};
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
}

afterEach(() => jest.restoreAllMocks());

test('자정이 지나 앱으로 돌아오면 코스 홈이 새 날(안 한 단계)로 바뀐다', async () => {
  const {send} = captureAppState();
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
  expect(screen.getByLabelText(/^사진 보기, 지금 할 차례/)).toBeTruthy();
  expect(load.mock.calls.length).toBeGreaterThan(calls); // 돌아올 때 서버에 다시 물었다
  expect((await api.getTodayContent())!.day_index).not.toBe(before);
});

test('같은 날 돌아오면 한 단계는 그대로다(재조회가 화면 진행을 지우지 않음)', async () => {
  const {send} = captureAppState();
  const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
  render(<AppRoot api={api} role="parent" restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));
  await send('background');
  await send('active');
  expect(screen.getByLabelText(/^사진 보기, 했어요/)).toBeTruthy();
});

test('실제 실행(role 미지정·restore): 연결된 어르신이 자정 뒤 복귀하면 새 날로 바뀐다', async () => {
  const {send} = captureAppState();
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
  expect(screen.getByLabelText(/^사진 보기, 지금 할 차례/)).toBeTruthy();
  expect(load.mock.calls.length).toBeGreaterThan(calls);
  expect((await api.getTodayContent())!.day_index).not.toBe(before);
});

test('실제 실행(role 미지정): 역할 선택 → 미연결 코스 보기에서 같은 날 복귀는 진행 유지, 자정 뒤 복귀는 새 날로 바뀐다', async () => {
  const {send} = captureAppState();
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
  expect(screen.getByLabelText(/^사진 보기, 지금 할 차례/)).toBeTruthy();
  expect(load.mock.calls.length).toBeGreaterThan(nextDayCalls);
});

test('번호 입력 화면(콘텐츠 로드 전)과 자녀 역할에서는 포그라운드 복귀가 getTodayContent 를 부르지 않는다', async () => {
  const {send} = captureAppState();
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

test('연결된 어르신이 모두 지우기 후 처음으로 돌아오면 포그라운드 복귀 재조회와 리스너가 해제된다', async () => {
  const {send, count} = captureAppState();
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

  // resetRole()로 역할 선택으로 돌아가면 AppState change 리스너가 실제로 해제된다
  const countBeforeReset = count();
  await press('처음으로');
  await waitFor(() => screen.getByRole('button', {name: /부모님 휴대폰이에요/}));
  expect(count()).toBeLessThan(countBeforeReset);
  await send('background');
  await send('active');
  expect(load.mock.calls.length).toBe(callsAfterClear);
});

test('코스 하위 화면(RecallStep·CourseDone) 자정 복귀는 CourseHome 으로 리셋, 같은 날·비코스(Settings)는 유지한다', async () => {
  const {send} = captureAppState();

  // 1) RecallStep: 같은 날 복귀는 유지, 자정 경과 복귀는 CourseHome 으로 리셋
  const stepApi = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
  const stepLoad = jest.spyOn(stepApi, 'getTodayContent');
  render(<AppRoot api={stepApi} restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));
  await pressCourseNext();
  await waitFor(() => screen.getByTestId('recall-question'));
  expect(navRef.getCurrentRoute()?.name).toBe('RecallStep');

  const sameDayCalls = stepLoad.mock.calls.length;
  await send('background');
  await send('active');
  await waitFor(() => expect(stepLoad.mock.calls.length).toBeGreaterThan(sameDayCalls));
  expect(navRef.getCurrentRoute()?.name).toBe('RecallStep');
  expect(screen.getByTestId('recall-question')).toBeTruthy();

  stepApi.__dev.nextDay();
  await send('background');
  await send('active');
  await waitFor(() => expect(navRef.getCurrentRoute()?.name).toBe('CourseHome'));
  expect(screen.getByLabelText(/^사진 보기, 지금 할 차례/)).toBeTruthy();
  screen.unmount();

  // 2) CourseDone: 자정 경과 복귀는 새 날 CourseHome 으로 리셋
  const doneApi = createFakeApi({linked: true, consented: true, completedSteps: ['photo', 'recall', 'question']});
  render(<AppRoot api={doneApi} restore />);
  await waitFor(() => screen.getByLabelText(/^둘 중 고르기, 했어요/));
  await pressCourseNext();
  await waitFor(() => screen.getByTestId('kb-model'));
  await press('오늘은 넘어갈게요');
  await waitFor(() => screen.getByTestId('p7-stage'));
  expect(navRef.getCurrentRoute()?.name).toBe('CourseDone');

  doneApi.__dev.nextDay();
  await send('background');
  await send('active');
  await waitFor(() => expect(navRef.getCurrentRoute()?.name).toBe('CourseHome'));
  expect(screen.getByLabelText(/^사진 보기, 지금 할 차례/)).toBeTruthy();
  screen.unmount();

  // 3) Settings(비코스 화면): 자정이 지나도 설정 화면을 유지한다
  const settingsApi = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
  const settingsLoad = jest.spyOn(settingsApi, 'getTodayContent');
  render(<AppRoot api={settingsApi} restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));
  await press('설정');
  await waitFor(() => screen.getByTestId('settings-row-delete'));
  expect(navRef.getCurrentRoute()?.name).toBe('Settings');

  const beforeSettingsMidnight = settingsLoad.mock.calls.length;
  settingsApi.__dev.nextDay();
  await send('background');
  await send('active');
  await waitFor(() => expect(settingsLoad.mock.calls.length).toBeGreaterThan(beforeSettingsMidnight));
  expect(navRef.getCurrentRoute()?.name).toBe('Settings');
});

test('active 연속 발생 시 sync() 중복 호출을 차단하고, 지연 응답이 applyStep()·clear() 뒤 도착해도 상태를 되돌리지 않는다', async () => {
  const {send} = captureAppState();

  // 1) active 연속 발생 중복 차단 + finally 해제 후 재호출 허용
  const dedupeApi = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
  const origDedupeGet = dedupeApi.getTodayContent.bind(dedupeApi);
  render(<AppRoot api={dedupeApi} restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));

  const gate = deferred<TodayContent | null>();
  const dedupeSpy = jest.spyOn(dedupeApi, 'getTodayContent').mockImplementationOnce(() => gate.promise);
  await send('active');
  await send('active');
  expect(dedupeSpy).toHaveBeenCalledTimes(1);

  const fresh = await origDedupeGet();
  await act(async () => {
    gate.resolve(fresh);
    await gate.promise;
  });
  await send('active');
  expect(dedupeSpy).toHaveBeenCalledTimes(2);
  screen.unmount();

  // 2) 지연된 sync() 응답이 applyStep() 뒤에 도착해도 새로 마친 단계를 덮어쓰지 않는다
  const stepRaceApi = createFakeApi({linked: true, consented: true, completedSteps: []});
  const staleSnapshot = await stepRaceApi.getTodayContent();
  render(<AppRoot api={stepRaceApi} restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 지금 할 차례/));

  const stepGate = deferred<TodayContent | null>();
  jest.spyOn(stepRaceApi, 'getTodayContent').mockImplementationOnce(() => stepGate.promise);
  await send('active');

  await pressCourseNext();
  await press('다 봤어요');
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));

  await act(async () => {
    stepGate.resolve(staleSnapshot);
    await stepGate.promise;
  });
  expect(screen.getByLabelText(/^사진 보기, 했어요/)).toBeTruthy();
  screen.unmount();

  // 3) 지연된 새 날 sync() 응답이 clear() 뒤에 도착해도 삭제 완료 화면을 덮어쓰거나 CourseHome 으로 리셋하지 않는다
  const clearRaceApi = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
  render(<AppRoot api={clearRaceApi} restore />);
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));

  await press('설정');
  await waitFor(() => screen.getByTestId('settings-row-delete'));
  await act(async () => {
    fireEvent.press(screen.getByTestId('settings-row-delete'));
  });
  await waitFor(() => screen.getByText('모두 지울까요?'));

  const clearGate = deferred<TodayContent | null>();
  const clearLoadSpy = jest.spyOn(clearRaceApi, 'getTodayContent').mockImplementationOnce(() => clearGate.promise);
  await send('active');
  expect(clearLoadSpy).toHaveBeenCalledTimes(1);

  await act(async () => {
    fireEvent.press(within(screen.getByTestId('ds-dock')).getByRole('button', {name: '모두 지우기'}));
  });
  await waitFor(() => screen.getByTestId('delete-confirm2-action'));
  await act(async () => {
    fireEvent.press(screen.getByTestId('delete-confirm2-action'));
  });
  await waitFor(() => screen.getByRole('button', {name: '처음으로'}));
  expect(navRef.getCurrentRoute()?.name).toBe('DeleteDone');

  clearRaceApi.__dev.nextDay();
  const nextDayContent = await createFakeApi({day: 2, linked: true, consented: true}).getTodayContent();
  await act(async () => {
    clearGate.resolve(nextDayContent);
    await clearGate.promise;
  });
  expect(navRef.getCurrentRoute()?.name).toBe('DeleteDone');
  // 지연 응답이 clear()로 비운 content 를 되살리지 않았으므로 Connect 에서 복귀해도 재조회하지 않는다
  await press('처음으로');
  await waitFor(() => screen.getByTestId('connect-first'));
  await send('background');
  await send('active');
  expect(clearLoadSpy).toHaveBeenCalledTimes(1);
});

test('미연결 어르신 같은 날 복귀 시 skipped_steps(넘긴 낱말 쓰기 다시 하기 상태)가 유지된다', async () => {
  const {send} = captureAppState();
  const api = createFakeApi({linked: false});
  const load = jest.spyOn(api, 'getTodayContent');
  render(<AppRoot api={api} restore />);
  await waitFor(() => screen.getByRole('button', {name: /부모님 휴대폰이에요/}));
  await press(/부모님 휴대폰이에요/);
  await press('코스 보기');
  await waitFor(() => screen.getByTestId('date-line'));

  // 4단계 완료(②·④ 넘어가기)
  await pressCourseNext();
  await press('다 봤어요');
  await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));
  await pressCourseNext();
  await waitFor(() => screen.getByTestId('five-skip'));
  await act(async () => {
    fireEvent.press(screen.getByTestId('five-skip'));
  });
  await waitFor(() => screen.getByLabelText(/^떠올려 보기, 했어요/));
  await pressCourseNext();
  await waitFor(() => screen.getByTestId('choice-group'));
  await act(async () => {
    fireEvent.press(screen.getByRole('radio', {name: '봄'}));
  });
  await press('정했어요');
  await waitFor(() => screen.getByLabelText(/^둘 중 고르기, 했어요/));
  await pressCourseNext();
  await waitFor(() => screen.getByTestId('kb-model'));
  await press('오늘은 넘어갈게요');
  await waitFor(() => screen.getByTestId('p7-stage'));
  await press('알겠어요');
  await waitFor(() => screen.getByTestId('step-done-hangul'));

  // 넘긴 낱말 쓰기는 다시 하기 대상이라 '다시 보기' 힌트가 없다
  expect(screen.getByTestId('step-done-hangul').props.accessibilityHint).toBeUndefined();

  const beforeResume = load.mock.calls.length;
  await send('background');
  await send('active');
  await waitFor(() => expect(load.mock.calls.length).toBeGreaterThan(beforeResume));

  // 같은 날 복귀 후에도 skipped_steps 가 유지되어 다시 하기 가능 상태가 깨지지 않는다
  expect(screen.getByTestId('step-done-hangul').props.accessibilityHint).toBeUndefined();
  await act(async () => {
    fireEvent.press(screen.getByTestId('step-done-hangul'));
  });
  await waitFor(() => screen.getByTestId('kb-model'));
});
