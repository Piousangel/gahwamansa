// 어르신 기기 장기 체류(포그라운드·포커스·자정 경과·푸시 탭)에서 핵심 감정 루프(응원 수신·일일/응원 알림 진입) 단절 회귀 테스트
import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {OfflineError, type TodayContent} from '../src/features/types';
import type {MyCheers} from '../src/api/contract/cheers';
import {createPrefs, setPrefsForTest} from '../src/lib/prefs';
import {createLastCheerCache, setLastCheerCacheForTest} from '../src/lib/lastCheerCache';
import {memoryStore} from '../src/lib/kvStore';
import {navRef} from '../src/navigation/navRef';
import {createFakeTokenSource, setTokenSourceForTest} from '../src/push/tokenSource';
import {press, pressBackLink, pressCourseNext} from '../testUtils/flow';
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
        const i = handlers.indexOf(h);
        if (i >= 0) {
          handlers.splice(i, 1);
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

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
}

beforeEach(async () => {
  const prefs = createPrefs(memoryStore());
  await prefs.markFirstGreetingSeen();
  setPrefsForTest(prefs);
  setLastCheerCacheForTest(createLastCheerCache(memoryStore()));
});

afterEach(() => {
  setPrefsForTest(null);
  setLastCheerCacheForTest(null);
  setTokenSourceForTest(null);
  jest.restoreAllMocks();
});

describe('CheerDialog: 장기 체류 중 신규 응원·추가 응원·읽음 실패 복구', () => {
  test('초기 진입에 응원이 0건이었어도 백그라운드 복귀(AppState active)로 새 응원을 받아 표시한다', async () => {
    const sendState = captureAppState();
    const api = createFakeApi({linked: true, consented: true});
    const get = jest.spyOn(api, 'getMyCheers');
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull();

    // 자녀가 뒤늦게 응원을 보낸 뒤 어르신이 앱으로 돌아옴
    await api.sendCheer('parent-1', 'love_you');
    await sendState('background');
    await sendState('active');

    await waitFor(() => screen.getByText('가족이 보낸 응원이에요'));
    expect(screen.getByText('사랑해요, 오늘도 좋은 하루예요')).toBeTruthy();
  });

  test('초기 0건 조회 후 코스 단계 화면을 다녀와 포커스가 돌아오면 새로 온 응원을 표시한다', async () => {
    const api = createFakeApi({linked: true, consented: true});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));
    expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull();

    await pressCourseNext();
    await waitFor(() => screen.getByRole('button', {name: '다 봤어요'}));
    await api.sendCheer('parent-1', 'thanks_always');
    await pressBackLink();

    await waitFor(() => screen.getByText('가족이 보낸 응원이에요'));
    expect(screen.getByText('늘 고마워요')).toBeTruthy();
  });

  test('첫 응원을 알겠어요로 닫은 뒤 두 번째 응원이 오면 다음 포그라운드 복귀에서 새 응원을 표시한다', async () => {
    const sendState = captureAppState();
    const api = createFakeApi({linked: true, consented: true, cheers: ['love_you']});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByText('사랑해요, 오늘도 좋은 하루예요'));
    await press('알겠어요');
    await waitFor(() => expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull());

    await api.sendCheer('parent-1', 'warm_day');
    await sendState('background');
    await sendState('active');

    await waitFor(() => screen.getByText('덕분에 하루가 따뜻해요'));
  });

  test('markCheersRead 응답 대기 중 포그라운드 복귀가 겹쳐도 방금 닫은 응원은 중복 표시하지 않고 새 응원만 표시한다', async () => {
    const sendState = captureAppState();
    const api = createFakeApi({linked: true, consented: true, cheers: ['love_you']});
    const origMark = api.markCheersRead.bind(api);
    const markDef = deferred<number>();
    jest.spyOn(api, 'markCheersRead').mockImplementation(ids => markDef.promise.then(() => origMark(ids)));

    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByText('사랑해요, 오늘도 좋은 하루예요'));
    await press('알겠어요');
    await waitFor(() => expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull());

    // 아직 서버에 cheer-1 읽음 반영 전 포그라운드 복귀 → cheer-1 이 다시 열리면 안 된다
    await sendState('background');
    await sendState('active');
    await act(async () => {});
    expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull();

    // 읽음 진행 중 새 응원(warm_day) 도착 후 복귀 → 새 응원 1개만 표시(cheer-1 중복 제외, 이전 읽은 응원은 홈 편지 카드에 유지)
    await api.sendCheer('parent-1', 'warm_day');
    await sendState('background');
    await sendState('active');
    await waitFor(() => screen.getByText('가족이 보낸 응원이에요'));
    const dlg = within(screen.getByTestId('cheer-dialog'));
    expect(dlg.getByText('덕분에 하루가 따뜻해요')).toBeTruthy();
    expect(dlg.queryByText(/사랑해요/)).toBeNull();

    await act(async () => {
      markDef.resolve(1);
      await Promise.resolve();
    });
  });

  test('markCheersRead 성공 직후 직전 스냅샷을 받은 구 getMyCheers 응답이 늦게 도착해도 이미 닫은 응원을 재표시하지 않는다', async () => {
    const sendState = captureAppState();
    const api = createFakeApi({linked: true, consented: true, cheers: ['love_you']});
    const origMark = api.markCheersRead.bind(api);
    const markDef = deferred<number>();
    const staleGetDef = deferred<MyCheers>();
    jest.spyOn(api, 'markCheersRead').mockImplementation(ids => markDef.promise.then(() => origMark(ids)));

    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByText('사랑해요, 오늘도 좋은 하루예요'));
    await press('알겠어요');
    await waitFor(() => expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull());

    // markCheersRead 커밋 전 출발한 getMyCheers 가 서버 구 스냅샷([cheer-1])을 들고 지연 대기
    jest.spyOn(api, 'getMyCheers').mockImplementationOnce(() => staleGetDef.promise);
    await sendState('background');
    await sendState('active');

    // markCheersRead 가 먼저 성공(finally 로 markingIds 해제)한 뒤 구 getMyCheers 스냅샷 도착
    await act(async () => {
      markDef.resolve(1);
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      staleGetDef.resolve({unread_count: 1, cheers: [{id: 'cheer-1', message_key: 'love_you', sent_at: '2026-12-22T00:00:00Z'}]});
      await Promise.resolve();
    });

    expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull();
  });

  test('markCheersRead 가 오프라인 실패하면 즉시 재팝업 없이 닫히고, 다음 포그라운드 복귀에서 다시 보여 읽음 처리를 완료한다', async () => {
    const sendState = captureAppState();
    const api = createFakeApi({linked: true, consented: true, cheers: ['love_you']});
    const origMark = api.markCheersRead.bind(api);
    const mark = jest
      .spyOn(api, 'markCheersRead')
      .mockRejectedValueOnce(new OfflineError('net'))
      .mockImplementation(origMark);

    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByText('사랑해요, 오늘도 좋은 하루예요'));
    await press('알겠어요');
    await waitFor(() => expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull());
    expect(mark).toHaveBeenCalledTimes(1);

    // 온라인 복귀 후 포그라운드 전환 → 읽음 처리 안 된 응원을 다시 보여 준다
    await sendState('background');
    await sendState('active');
    await waitFor(() => screen.getByText('사랑해요, 오늘도 좋은 하루예요'));
    await press('알겠어요');
    await waitFor(() => expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull());
    expect(mark).toHaveBeenCalledTimes(2);
  });
});

describe('PushHost + AppRoot: 백그라운드 자정 경과 일일 알림·응원 알림·계정 일치 검증', () => {
  test('어제 4단계를 다 마친 상태로 자정이 지난 뒤 daily 알림을 탭하면 startToday 진행 중 AppState active 경합에도 getTodayContent 를 중복 호출하지 않고 새 날 사진 보기로 바로 연다', async () => {
    const sendState = captureAppState();
    const src = createFakeTokenSource();
    setTokenSourceForTest(src);
    const api = createFakeApi({
      linked: true,
      consented: true,
      completedSteps: ['photo', 'recall', 'question', 'hangul'],
    });
    const origStart = api.startToday.bind(api);
    const startSpy = jest.spyOn(api, 'startToday');
    const getSpy = jest.spyOn(api, 'getTodayContent');

    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('course-done-title'));
    const day1Calls = startSpy.mock.calls.length;

    // 자정 경과: 서버는 새 날(2일차 '장날 아침', 미완료)로 넘어갔지만 화면 content 는 아직 1일차 완료 상태.
    // 새 날 startToday 를 deferred 로 지연시켜 AppState active 와 실제 동시 경합을 만든다.
    api.__dev.nextDay();
    const day2Content = await origStart();
    const getBefore = getSpy.mock.calls.length;
    const day2Def = deferred<TodayContent | null>();
    startSpy.mockImplementationOnce(() => day2Def.promise);

    await act(async () => {
      src.emitOpen({kind: 'daily'});
    });
    await waitFor(() => expect(startSpy.mock.calls.length).toBe(day1Calls + 1));

    // startToday 가 아직 응답 대기 중인 상태에서 포그라운드 active 발생 → 중복 getTodayContent 미호출
    await sendState('active');
    expect(getSpy.mock.calls.length).toBe(getBefore);
    expect(navRef.getCurrentRoute()?.name).toBe('CourseHome');

    // 지연된 startToday 응답 도착 → 새 날(2일차 '장날 아침') PhotoStep 으로 바로 진입
    await act(async () => {
      day2Def.resolve(day2Content);
      await Promise.resolve();
    });

    await waitFor(() => screen.getByTestId('photo-polaroid'));
    expect(screen.getByText('장날 아침')).toBeTruthy();
    expect(startSpy.mock.calls.length).toBe(day1Calls + 1);
  });

  test('진행 중 startToday 가 loadSeqRef 증가로 무효화되면 이후 daily 알림 재마운트 startToday 와 AppState active 가 죽은 프로미스를 재사용하거나 막지 않는다', async () => {
    const sendState = captureAppState();
    const src = createFakeTokenSource();
    setTokenSourceForTest(src);
    const api = createFakeApi({linked: true, consented: true});
    const origStart = api.startToday.bind(api);
    const startSpy = jest.spyOn(api, 'startToday');
    const getSpy = jest.spyOn(api, 'getTodayContent');

    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));

    // 1) 재마운트 startToday(p1) 진행 중으로 둔다
    const staleStartDef = deferred<TodayContent | null>();
    startSpy.mockImplementationOnce(() => staleStartDef.promise);
    await press('설정');
    await waitFor(() => screen.getByTestId('settings-fold'));
    await act(async () => {
      navRef.reset({index: 0, routes: [{name: 'CourseHome'}]});
    });
    await waitFor(() => expect(startSpy).toHaveBeenCalledTimes(2));

    // 2) p1 미완료 상태에서 단계 진행(applyStep)으로 loadSeqRef 증가 → p1 은 stale 무효화
    await pressCourseNext();
    await waitFor(() => screen.getByRole('button', {name: '다 봤어요'}));
    await press('다 봤어요');
    await waitFor(() => screen.getByLabelText(/^사진 보기, 했어요/));

    // 2-a) stale p1 이 아직 끝나지 않았어도 AppState active 동기화가 차단되지 않는다
    const getBefore = getSpy.mock.calls.length;
    await sendState('active');
    await waitFor(() => expect(getSpy.mock.calls.length).toBeGreaterThan(getBefore));

    // 2-b) stale p1 이 아직 끝나지 않은 상태에서 자정 경과 + daily 알림 탭 → 죽은 p1 을 재사용하지 않고 새 startToday(p2) 호출해 새 날 PhotoStep 진입
    api.__dev.nextDay();
    startSpy.mockImplementation(origStart);
    await act(async () => {
      src.emitOpen({kind: 'daily'});
    });
    await waitFor(() => expect(startSpy).toHaveBeenCalledTimes(3));
    await waitFor(() => screen.getByTestId('photo-polaroid'));
    expect(screen.getByText('장날 아침')).toBeTruthy();

    // 늦게 도착한 stale p1 응답은 현재 상태를 덮지 않고 안전하게 폐기된다
    await act(async () => {
      staleStartDef.resolve(null);
      await Promise.resolve();
    });
    expect(screen.getByText('장날 아침')).toBeTruthy();
  });

  test('daily 알림 탭 시 startToday 가 오프라인 실패하면 어제 구 단계로 오진입하지 않고 코스 홈에 머문다', async () => {
    const src = createFakeTokenSource();
    setTokenSourceForTest(src);
    const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));

    jest.spyOn(api, 'startToday').mockRejectedValueOnce(new OfflineError('net'));
    await act(async () => {
      src.emitOpen({kind: 'daily'});
    });

    await waitFor(() => screen.getByText('인터넷이 잠깐 끊겼어요'));
    expect(navRef.getCurrentRoute()?.name).toBe('CourseHome');
    expect(screen.queryByTestId('recall-question')).toBeNull();
  });

  test('cheer_arrived 알림을 설정 화면에서 탭하면 코스 홈으로 돌아와 새로 도착한 응원을 바로 보여 준다', async () => {
    const src = createFakeTokenSource();
    setTokenSourceForTest(src);
    const api = createFakeApi({linked: true, consented: true});
    const log = jest.spyOn(api, 'logEvent');
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));

    await press('설정');
    await waitFor(() => screen.getByTestId('settings-fold'));
    await api.sendCheer('parent-1', 'peaceful_day');

    await act(async () => {
      src.emitOpen({kind: 'cheer_arrived'});
    });

    await waitFor(() => expect(log).toHaveBeenCalledWith('push_opened', {push_kind: 'cheer_arrived'}));
    await waitFor(() => screen.getByText('오늘도 편안한 하루 보내세요'));
    expect(navRef.getCurrentRoute()?.name).toBe('CourseHome');
  });

  test('어르신 분기 리뷰 L5: 알림 수신 시점과 처리 시점의 accountTag 가 다르면 알림을 버린다(push_opened 미기록·미이동)', async () => {
    const src = createFakeTokenSource();
    setTokenSourceForTest(src);
    let currentTag = 'acct-A';
    const api = createFakeApi({linked: true, consented: true});
    jest.spyOn(api, 'accountTag').mockImplementation(async () => currentTag);
    const log = jest.spyOn(api, 'logEvent');

    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));

    // 진행 중 화면(DeleteAccount)에 있는 동안 acct-A 로 알림 수신 → acct-B 로 계정 전환 후 설정으로 복귀
    await press('설정');
    await waitFor(() => screen.getByTestId('settings-fold'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('settings-row-delete'));
    });
    await waitFor(() => screen.getByText('모두 지울까요?'));

    await act(async () => {
      src.emitOpen({kind: 'daily'});
    });
    await act(async () => {}); // pending.tag = 'acct-A' 확정

    currentTag = 'acct-B';
    await press('안 지울래요');
    await waitFor(() => screen.getByTestId('settings-fold'));
    await act(async () => {});

    expect(navRef.getCurrentRoute()?.name).toBe('Settings');
    expect(screen.queryByTestId('photo-polaroid')).toBeNull();
    expect(log).not.toHaveBeenCalledWith('push_opened', expect.anything());
  });
});
