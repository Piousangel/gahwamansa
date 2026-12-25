import React from 'react';
import {AccessibilityInfo} from 'react-native';
import {act, render, screen, waitFor} from '@testing-library/react-native';
import {press, pressBackLink, pressCourseNext, toHomeConsented} from '../testUtils/flow';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi, FakeOptions} from '../src/features/fakeApi';
import {kstDateLine} from '../src/features/course/stamps';
import {createPrefs, setPrefsForTest} from '../src/lib/prefs';
import {createLastCheerCache, setLastCheerCacheForTest} from '../src/lib/lastCheerCache';
import {memoryStore} from '../src/lib/kvStore';
import {setupWarmAppRoot} from '../testUtils/warm';

// 첫 테스트만 콜드 스타트(첫 로드·첫 렌더)를 떠안지 않게 파일 시작 때 한 번 예열(#245 M2, testUtils/warm)
setupWarmAppRoot();

// P8 응원 도착(시안 P8_cheer, copy 5·6절). 앱을 열면 코스 홈 위 대화상자, "알겠어요"로만 닫힘(읽음 처리).
// 서버 계약(0020)은 가정: getUnreadCheers / markCheersRead.
// V1(11-19): 해님 첫 인사가 보이는 첫 P3 에서는 묻지 않는다(v1FirstDay.test). 여기서는 첫 인사를 이미 본 기기로 시작한다
beforeEach(async () => {
  const prefs = createPrefs(memoryStore());
  await prefs.markFirstGreetingSeen();
  setPrefsForTest(prefs);
  setLastCheerCacheForTest(createLastCheerCache(memoryStore()));
});
afterEach(() => {
  setPrefsForTest(null);
  setLastCheerCacheForTest(null);
});
async function home(opts: FakeOptions) {
  const api = createFakeApi({linked: true, consented: true, ...opts});
  const mark = jest.spyOn(api, 'markCheersRead');
  const get = jest.spyOn(api, 'getMyCheers');
  render(<AppRoot api={api} role="parent" restore />);
  await waitFor(() => screen.getByTestId('date-line'));
  return {api, mark, get};
}

test('응원 1개: 해님(하트 없음)·"가족이 보낸 응원이에요"·글·알겠어요 → 읽음 처리 후 닫힘', async () => {
  const {mark} = await home({cheers: ['love_you']});
  await waitFor(() => screen.getByText('가족이 보낸 응원이에요'));
  expect(screen.getByText('사랑해요, 오늘도 좋은 하루예요')).toBeTruthy();
  expect(screen.getByTestId('cheer-dialog')).toBeTruthy(); // U0 Dialog(해님 없음)
  expect(screen.queryByText('고마워요')).toBeNull(); // 빌드 1 버튼은 "알겠어요"(5절)
  await press('알겠어요');
  await waitFor(() => expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull());
  expect(mark).toHaveBeenCalledWith(['cheer-1']);
});

test("안드로이드 뒤로로 닫아도 읽음 처리(ds Dialog onRequestClose = 닫는 쪽 '알겠어요', #228 QA-1 L3)", async () => {
  const {mark} = await home({cheers: ['love_you', 'warm_day']});
  await waitFor(() => screen.getByText('응원이 2개 왔어요'));
  const {Modal} = require('react-native');
  const open = screen.UNSAFE_getAllByType(Modal).filter((m: {props: {visible?: boolean}}) => m.props.visible);
  expect(open).toHaveLength(1); // 응원 대화상자 하나만 떠 있다
  act(() => open[0].props.onRequestClose());
  await waitFor(() => expect(screen.queryByText('응원이 2개 왔어요')).toBeNull());
  expect(mark).toHaveBeenCalledWith(['cheer-1', 'cheer-2']);
});

test('응원 여러 개: "응원이 3개 왔어요" + 글 3줄', async () => {
  await home({cheers: ['love_you', 'warm_day', 'thanks_always']});
  await waitFor(() => screen.getByText('응원이 3개 왔어요'));
  for (const t of ['사랑해요, 오늘도 좋은 하루예요', '덕분에 하루가 따뜻해요', '늘 고마워요']) {
    expect(screen.getByText(new RegExp(t))).toBeTruthy(); // 본문 한 덩어리, 줄마다 한 문장
  }
});

test('새 13키(0060)는 기본 문장이 아니라 그 문장으로 보인다', async () => {
  await home({cheers: ['miss_you', 'call_soon']});
  await waitFor(() => screen.getByText('응원이 2개 왔어요'));
  expect(bodyLines(/보고 싶어요/)).toEqual(['보고 싶어요', '곧 전화할게요']);
});

// 키 확대 배포 순서 ①(DECISIONS 11-24): 서버가 이 앱이 모르는 키를 먼저 열어도 한마디를 놓치지 않는다.
// 모르는 키는 문장 대신 기본 줄 하나로 보여 주고, 읽음 처리는 "알겠어요" 뒤에만.
// - 모르는 키만: 제목(가족이 보낸 응원이에요 / 응원이 {n}개 왔어요)과 겹치지 않는 '마음을 담아 보냈어요'(copy.cheer.unknown)
// - 아는 키와 섞임: 아는 문장 아래 '그 밖에 응원이 {n}개 더 왔어요'(copy.cheer.unknown_more) — 제목 개수와 본문이 맞아떨어지게
const ONLY = '마음을 담아 보냈어요';
// 본문은 Text 한 덩어리(줄마다 한 문장, \n 으로 이음). 그 안의 한 줄로 덩어리를 찾아 줄 단위로 나눈다
const bodyLines = (anchor: RegExp) => String(screen.getByText(anchor).props.children).split('\n');

test('모르는 키만 1개: 제목과 다른 기본 문장, 알겠어요 전에는 읽음 처리하지 않는다', async () => {
  const {mark} = await home({cheers: ['future_key_a']}); // 이 앱 버전이 모르는 키(0060 의 13키는 이제 앎 — 그다음 확대를 흉내)
  await waitFor(() => screen.getByText('가족이 보낸 응원이에요'));
  expect(bodyLines(new RegExp(ONLY))).toEqual([ONLY]);
  expect(screen.queryByText(/가족이 응원을 보냈어요/)).toBeNull(); // 제목과 같은 말 되풀이 금지(읽어 주기에서 두 번 들림)
  expect(mark).not.toHaveBeenCalled(); // 보기 전에 읽음 처리 금지
  await press('알겠어요');
  await waitFor(() => expect(screen.queryByText(ONLY)).toBeNull());
  expect(mark).toHaveBeenCalledWith(['cheer-1']);
});

test('모르는 키만 2개: 제목은 "응원이 2개 왔어요", 본문은 기본 문장 한 줄, 읽음은 둘 다', async () => {
  const {mark} = await home({cheers: ['future_key_a', 'future_key_b']});
  await waitFor(() => screen.getByText('응원이 2개 왔어요'));
  expect(bodyLines(new RegExp(ONLY))).toEqual([ONLY]);
  expect(mark).not.toHaveBeenCalled();
  await press('알겠어요');
  expect(mark).toHaveBeenCalledWith(['cheer-1', 'cheer-2']);
});

test('아는 키+모르는 키 섞임: 아는 문장 그대로 + "그 밖에 응원이 2개 더 왔어요", 개수는 전체', async () => {
  const {mark} = await home({cheers: ['future_key_a', 'peaceful_day', 'future_key_b']});
  await waitFor(() => screen.getByText('응원이 3개 왔어요'));
  expect(bodyLines(/오늘도 편안한/)).toEqual(['오늘도 편안한 하루 보내세요', '그 밖에 응원이 2개 더 왔어요']);
  expect(mark).not.toHaveBeenCalled();
  await press('알겠어요');
  expect(mark).toHaveBeenCalledWith(['cheer-1', 'cheer-2', 'cheer-3']); // 확인한 묶음 전체
});

test('빈 키도 버리지 않고 기본 문장으로 보여 준다', async () => {
  const {mark} = await home({cheers: ['']});
  await waitFor(() => screen.getByText(ONLY));
  expect(mark).not.toHaveBeenCalled();
  await press('알겠어요');
  expect(mark).toHaveBeenCalledWith(['cheer-1']);
});

test('확정 목록 밖의 키(재촉·건강 문구)도 그 문장은 보여 주지 않는다', async () => {
  await home({cheers: ['will_call', 'stay_healthy', 'love_you']});
  await waitFor(() => screen.getByText('응원이 3개 왔어요'));
  expect(screen.queryByText(/전화드릴게요|건강하게/)).toBeNull();
  expect(screen.getByText(/사랑해요, 오늘도 좋은 하루예요/)).toBeTruthy();
});

test('응원이 없으면 대화상자도 읽음 처리도 없다', async () => {
  const {mark, get} = await home({});
  await waitFor(() => expect(get).toHaveBeenCalled());
  expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull();
  expect(mark).not.toHaveBeenCalled();
});

test('응원을 못 받아 와도 코스 홈은 그대로(조용히)', async () => {
  const {get} = await home({cheers: ['love_you'], failCheers: true});
  await waitFor(() => expect(get).toHaveBeenCalled());
  expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull();
  expect(screen.getByTestId('screen-dock')).toBeTruthy(); // 코스 홈 하단 버튼 그대로
});

test('읽음 처리가 실패해도 대화상자는 닫힌다(다음에 다시 보임)', async () => {
  await home({cheers: ['love_you'], failMarkRead: true});
  await waitFor(() => screen.getByText('가족이 보낸 응원이에요'));
  await press('알겠어요');
  await waitFor(() => expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull());
});

test('미연결 열람에서는 응원을 묻지 않는다', async () => {
  const api = createFakeApi({cheers: ['love_you']});
  const get = jest.spyOn(api, 'getMyCheers');
  render(<AppRoot api={api} role="parent" />);
  await press('코스 보기');
  await waitFor(() => screen.getByText('번호를 받으면 답이 저장돼요'));
  expect(get).not.toHaveBeenCalled();
});

test('알겠어요로 닫히면 포커스를 코스 홈 제목으로 돌려준다(R12, 재검토 ②)', async () => {
  const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  await home({cheers: ['love_you']});
  await waitFor(() => screen.getByText('가족이 보낸 응원이에요'));
  send.mockClear();
  await press('알겠어요');
  const toTitle = () =>
    send.mock.calls.some(c => (c[0] as unknown as {props?: {accessibilityLabel?: string}})?.props?.accessibilityLabel === kstDateLine()); // 코스 홈 제목 = 날짜 줄(P3 v4)
  await waitFor(() => expect(toTitle()).toBe(true));
  send.mockRestore();
});

// D-13(12-17 에뮬레이터, TalkBack '음성 출력 표시'): 응원이 코스 홈 제목 포커스(마운트 300ms 뒤)보다 먼저 뜨면
// 제목은 읽히기만 하고 포커스가 자리 잡지 못했다. 그래서 닫을 때 TalkBack 창 복원이 제목이 아니라 '지금 할 차례' 행으로 갔다.
// 기준: 대화상자가 보이는 순간, 앱이 마지막으로 포커스를 보낸 곳이 코스 홈 제목(날짜 줄)이어야 한다.
describe('D-13: 화면 읽기가 켜져 있으면 응원은 코스 홈 제목이 마지막 포커스가 된 뒤에 뜬다', () => {
  // jest 기본 모의(jest.fn)라 spyOn·mockRestore 대신 구현을 바꿨다가 되돌린다(readAloud 시험과 같은 방식)
  const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
  let send: jest.SpyInstance;
  beforeEach(() => {
    reader.mockImplementation(() => Promise.resolve(true));
    send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  });
  afterEach(() => {
    send.mockRestore();
    reader.mockImplementation(() => Promise.resolve(false));
  });
  const label = (c: unknown[]) => (c[0] as {props?: {accessibilityLabel?: string}} | undefined)?.props?.accessibilityLabel;
  const lastIsTitle = () => {
    const calls = send.mock.calls.filter(c => c[1] === 'focus');
    return calls.length > 0 && label(calls[calls.length - 1]) === kstDateLine();
  };
  // 대화상자가 처음 보인 순간의 판정(대화상자 자신의 제목 포커스는 그 뒤 300ms)
  const whenShown = async (timeout = 4000) => {
    let atShow: boolean | null = null;
    await waitFor(
      () => {
        screen.getByText('가족이 보낸 응원이에요');
        atShow ??= lastIsTitle();
      },
      {timeout},
    );
    return atShow;
  };

  test('바로 받아 온 경우: 제목 포커스(300ms)가 간 뒤에 뜬다', async () => {
    await home({cheers: ['love_you']});
    expect(await whenShown()).toBe(true);
  });

  test('로딩 화면이 먼저 제목 포커스를 받은 경우(리뷰 12-17): 날짜 줄 제목으로 옮긴 뒤에 뜬다', async () => {
    const api = createFakeApi({linked: true, consented: true, cheers: ['love_you']});
    const later = <T,>(f: () => Promise<T>) => () => new Promise<T>(r => setTimeout(() => r(f()), 600));
    const start = api.startToday.bind(api); // 모의로 바꾸기 전에 원본을 잡는다
    const get = api.getTodayContent.bind(api);
    jest.spyOn(api, 'startToday').mockImplementation(later(start));
    jest.spyOn(api, 'getTodayContent').mockImplementation(later(get));
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'), {timeout: 3000});
    expect(await whenShown()).toBe(true);
  }, 15000);

  test('기다리는 사이 단계로 갔다 돌아와도(리뷰 12-17): 응원을 잃지 않고, 돌아온 포커스 뒤 제목으로 옮긴 다음 뜬다', async () => {
    await home({cheers: ['love_you']});
    await pressCourseNext(); // 대화상자가 뜨기 전(1초 안)에 첫 단계로
    await waitFor(() => screen.getByRole('button', {name: '다 봤어요'}));
    expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull();
    await pressBackLink();
    await waitFor(() => screen.getByTestId('date-line'));
    expect(await whenShown()).toBe(true);
  }, 15000);
});

test('코스 홈 진입은 start_today(0024)를 한 번 부른다', async () => {
  const api = createFakeApi({linked: true, consented: true});
  const start = jest.spyOn(api, 'startToday');
  render(<AppRoot api={api} role="parent" restore />);
  await waitFor(() => screen.getByTestId('date-line'));
  expect(start).toHaveBeenCalledTimes(1);
});

test('번호로 연결한 직후 코스 홈에서도 응원을 보여 준다', async () => {
  const api = createFakeApi({cheers: ['warm_day'], consented: true});
  // 연결 전에는 서버가 빈 목록, 연결 뒤에 응원이 보인다(fakeApi 는 연결 여부로 거른다)
  await toHomeConsented(api);
  await waitFor(() => screen.getByText('덕분에 하루가 따뜻해요'));
});
