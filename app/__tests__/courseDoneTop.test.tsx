// 12-16 에뮬레이터(320×640·200%): 코스 홈은 지금 행으로 스스로 내리는데(fiveStepsFollowup 문제 1), 다 마친 순간에는 지금 행이 없어지고
// 완료 머리글(제목 + 날짜 도장)이 맨 위에 생긴다. 내린 스크롤이 그대로 남아 돌아온 홈에서 제목과 도장이 위로 가려졌다.
// → 이번 열림에서 '다 마침'으로 바뀌면 맨 위로 올린다(Screen toTop — 마지막으로 받은 위치와 상관없이). 처음부터 다 마친 홈은 건드리지 않는다.
// jest 에는 레이아웃이 없어 onLayout·onScroll 을 손으로 보낸다(fiveStepsFollowup 과 같은 틀).
import React from 'react';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi, type FakeOptions} from '../src/features/fakeApi';
import {resetFeaturesForTest, setFeature} from '../src/lib/features';
import {createPrefs, setPrefsForTest} from '../src/lib/prefs';
import {memoryStore} from '../src/lib/kvStore';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: 360, height: 640, scale: 3, fontScale: 1}),
}));

beforeEach(async () => {
  const p = createPrefs(memoryStore());
  await p.markFirstGreetingSeen();
  setPrefsForTest(p);
});
afterEach(() => {
  resetFeaturesForTest();
  setPrefsForTest(null);
});

async function home(opts: FakeOptions = {}) {
  setFeature('fiveSteps', true);
  const api = createFakeApi({linked: true, consented: true, realImage: true, ...opts});
  render(<AppRoot api={api} role="parent" restore />);
  await waitFor(() => screen.getByTestId('date-line'));
  return api;
}
const lay = (id: string, y: number, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 360, height: h}}});
const ids = (prefix: string) =>
  screen.UNSAFE_root.findAll(n => typeof n.props?.testID === 'string' && n.props.testID.startsWith(prefix) && typeof n.type === 'string').map(n => n.props.testID as string);

async function layHome(top: number, rowH: number) {
  await act(async () => {
    lay('screen-body-area', 0, 324);
    lay('screen-body', 0, 300);
    lay('course-steps', top, 0);
    for (const id of ids('course-steps:')) {
      lay(id, 0, rowH);
    }
  });
}
/** 사용자가(또는 지금 행 맞춤이) 내린 위치를 화면 틀에 알린다 */
const scrolledTo = (y: number) =>
  act(async () => {
    fireEvent.scroll(screen.getByTestId('screen-body'), {nativeEvent: {contentOffset: {x: 0, y}, contentSize: {width: 360, height: 900}, layoutMeasurement: {width: 360, height: 300}}});
  });
const scrollMock = () => {
  const {ScrollView} = require('react-native');
  const m = ScrollView.prototype.scrollTo as jest.Mock;
  m.mockClear();
  return m;
};

describe('다 마친 순간 코스 홈을 맨 위로(완료 제목·도장이 보이게)', () => {
  test('지금 행(④)으로 내려 둔 채 "오늘은 여기까지"로 다 마치면 맨 위로 올린다', async () => {
    const scrollTo = scrollMock();
    await home({completedSteps: ['photo', 'recall', 'question']});
    await layHome(10, 100); // ④ 346~446 → 내림
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await scrolledTo(158);
    fireEvent.press(screen.getByTestId('course-stop'));
    await waitFor(() => expect(scrollTo).toHaveBeenLastCalledWith({y: 0, animated: true}));
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  test('리뷰: 덮인 동안 내린 위치가 onScroll 로 오지 않아(마지막 위치 0) 있어도 맨 위로 보낸다', async () => {
    const scrollTo = scrollMock();
    await home({completedSteps: ['photo', 'recall', 'question']});
    await layHome(10, 100); // ④로 내림 — 그 뒤 스크롤 이벤트 없음
    expect(scrollTo).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('course-stop'));
    await waitFor(() => expect(scrollTo).toHaveBeenLastCalledWith({y: 0, animated: true}));
  });

  test('내리지 않은 홈(맨 위)에서 다 마치면 맨 위(0)로만 — 다른 위치로 움직이지 않는다', async () => {
    const scrollTo = scrollMock();
    await home({completedSteps: ['photo', 'recall', 'question']});
    await layHome(10, 45); // 편지 카드 + ①~④ = 283 <= 300 → 첫 화면 안, 내리지 않음
    fireEvent.press(screen.getByTestId('course-stop'));
    await waitFor(() => screen.getByText('알겠어요'));
    expect(scrollTo.mock.calls).toEqual([[{y: 0, animated: true}]]);
  });

  test('처음부터 다 마친 홈은 열 때 스크롤을 건드리지 않는다', async () => {
    const scrollTo = scrollMock();
    await home({completedSteps: ['photo', 'recall', 'question', 'hangul']});
    await waitFor(() => screen.getByTestId('course-done-head'));
    await layHome(10, 100);
    await scrolledTo(120); // 사용자가 내린 채로 다시 그려져도
    await layHome(10, 100);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
