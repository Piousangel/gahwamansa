// 부모↔자녀 핵심 감정 루프 복구·세션 오류 분류·중복 제출 차단 회귀 테스트(4순위 감사)
import React from 'react';
import {AppState, PermissionsAndroid, Platform, Text} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {createRealApi} from '../src/features/realApi';
import {OfflineError, ServerError, type ChildParent} from '../src/features/types';
import {useSendCheer} from '../src/features/home/useSendCheer';
import {TitleDupNotice} from '../src/features/home/TitleDupNotice';
import {FamilyPushRow} from '../src/features/child/FamilyPushRow';
import {ToastProvider} from '../src/ui/Toast';
import {createPrefs, setPrefsForTest} from '../src/lib/prefs';
import {memoryStore} from '../src/lib/kvStore';
import {enterCode, press, pressCourseNext, toHomeConsented} from '../testUtils/flow';
import {renderChildScreen} from '../testUtils/childScreen';
import {setupWarmAppRoot} from '../testUtils/warm';

setupWarmAppRoot();

afterEach(() => {
  setPrefsForTest(null);
  jest.restoreAllMocks();
});

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
};

describe('realApi ensureSession: 세션 만료 오류 분류 및 동시 익명 로그인 중복 방지', () => {
  test('getSession 비네트워크 AuthApiError(400 refresh_token_not_found)는 OfflineError 가 아니라 ServerError 로 분류한다', async () => {
    const signIn = jest.fn();
    const sb = {
      auth: {
        getSession: jest.fn().mockResolvedValue({
          data: {session: null},
          error: {name: 'AuthApiError', status: 400, code: 'refresh_token_not_found', message: 'Invalid Refresh Token'},
        }),
        signInAnonymously: signIn,
      },
      rpc: jest.fn(),
    };
    const api = createRealApi(sb as never);
    const err = await api.getTodayContent().catch(e => e);
    expect(err).toBeInstanceOf(ServerError);
    expect(err).not.toBeInstanceOf(OfflineError);
    expect(err).toMatchObject({code: 'refresh_token_not_found'});
    expect(signIn).not.toHaveBeenCalled();
    expect(sb.rpc).not.toHaveBeenCalled();
  });

  test('세션이 없을 때 동시 호출(startToday·peekInviteCode)은 익명 로그인을 한 번만 실행한다', async () => {
    const signInDef = deferred<{error: null}>();
    let hasSession = false;
    const signIn = jest.fn(() =>
      signInDef.promise.then(r => {
        hasSession = true;
        return r;
      }),
    );
    const sb = {
      auth: {
        getSession: jest.fn(async () => ({data: {session: hasSession ? {user: {id: 'anon-1', is_anonymous: true}} : null}, error: null})),
        signInAnonymously: signIn,
      },
      rpc: jest.fn(async (name: string) => {
        if (name === 'peek_invite_code') {
          return {data: {ok: true, parent_title: '엄마'}, error: null};
        }
        return {data: null, error: null};
      }),
    };
    const api = createRealApi(sb as never);
    const p1 = api.startToday();
    const p2 = api.peekInviteCode('123456');
    await act(async () => {
      await Promise.resolve();
      signInDef.resolve({error: null});
      await Promise.all([p1, p2]);
    });
    expect(signIn).toHaveBeenCalledTimes(1);
  });
});

describe('AppRoot 시작 whoAmI 오류 구분 및 복구', () => {
  test('시작 whoAmI 가 ServerError 로 실패하면 오프라인이 아니라 서버 오류 문구를 보여 주고 다시 하기로 복구한다', async () => {
    const api = createFakeApi({linked: true, consented: true});
    jest.spyOn(api, 'whoAmI').mockRejectedValueOnce(new ServerError('세션 확인', 'refresh_token_not_found', 'refresh_token_not_found'));
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByText('잠깐 문제가 생겼어요'));
    expect(screen.queryByText('인터넷이 잠깐 끊겼어요')).toBeNull();
    await press('다시 하기');
    await waitFor(() => screen.getByTestId('date-line'));
  });
});

describe('어르신 핵심 루프: 초대 연결·초기 재시도·질문/떠올리기 중복 제출 차단·응원/지난 날 복구', () => {
  test('Connect: [이 번호로 연결하기] 같은 틱 두 번 누름은 redeemInviteCode 를 한 번만 호출한다', async () => {
    const api = createFakeApi({consented: true});
    const d = deferred<{ok: true; family_id: string; profile_id: string}>();
    const redeem = jest.spyOn(api, 'redeemInviteCode').mockImplementation(() => d.promise);
    render(<AppRoot api={api} role="parent" />);
    await enterCode('123456', false);
    const btn = await waitFor(() => screen.getByRole('button', {name: '이 번호로 연결하기'}));
    await act(async () => {
      fireEvent.press(btn);
      fireEvent.press(btn);
    });
    expect(redeem).toHaveBeenCalledTimes(1);
    await act(async () => {
      d.resolve({ok: true, family_id: 'f1', profile_id: 'p1'});
      await Promise.resolve();
    });
    await waitFor(() => screen.getByText('고르신 답을 가족과 나눠요'));
  });

  test('Connect: [다른 번호 쓰기](other) 직후 같은 틱 [이 번호로 연결하기](redeem) 탭 시 redeemInviteCode 미호출 및 새 6자리 입력 시 peek 정상 동작', async () => {
    const api = createFakeApi({consented: true});
    const redeem = jest.spyOn(api, 'redeemInviteCode');
    const peek = jest.spyOn(api, 'peekInviteCode');
    render(<AppRoot api={api} role="parent" />);
    await enterCode('123456', false);
    const otherBtn = await waitFor(() => screen.getByRole('button', {name: '다른 번호 쓰기'}));
    const yesBtn = screen.getByRole('button', {name: '이 번호로 연결하기'});
    await act(async () => {
      fireEvent.press(otherBtn);
      fireEvent.press(yesBtn);
    });
    expect(redeem).not.toHaveBeenCalled();
    await waitFor(() => screen.getByText('가족에게 받은 번호를 써 주세요'));
    // busyRef 영구 잠금 없이 새 6자리 입력 시 peek 가 정상 동작한다
    await enterCode('123456', false);
    await waitFor(() => screen.getByRole('button', {name: '이 번호로 연결하기'}));
    expect(peek).toHaveBeenCalledTimes(2);
    expect(redeem).not.toHaveBeenCalled();
  });

  test('Connect: 연결 실패(step=redeem)에서 뒤로(other) 직후 같은 틱 [다시 하기](redeem) 탭 시 redeemInviteCode 미호출 및 새 6자리 입력 시 peek 정상 동작', async () => {
    const api = createFakeApi({consented: true});
    const redeem = jest.spyOn(api, 'redeemInviteCode').mockRejectedValueOnce(new OfflineError('net'));
    const peek = jest.spyOn(api, 'peekInviteCode');
    render(<AppRoot api={api} role="parent" />);
    await enterCode('123456');
    const retryBtn = await waitFor(() => screen.getByRole('button', {name: '다시 하기'}));
    const backBtn = screen.getByRole('button', {name: '번호 쓰기로'});
    expect(redeem).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.press(backBtn);
      fireEvent.press(retryBtn);
    });
    expect(redeem).toHaveBeenCalledTimes(1); // other 뒤 같은 틱 redeem 차단
    await waitFor(() => screen.getByText('가족에게 받은 번호를 써 주세요'));
    await enterCode('123456', false);
    await waitFor(() => screen.getByRole('button', {name: '이 번호로 연결하기'}));
    expect(peek).toHaveBeenCalledTimes(2);
  });

  test('CourseHome: 첫 진입 startToday 가 오프라인 실패 뒤 [다시 하기] 같은 틱 두 번 누름은 startToday 를 한 번만 호출해 커서를 전진한다', async () => {
    const api = createFakeApi({linked: true, consented: true});
    const origStart = api.startToday.bind(api);
    const retryDef = deferred<Awaited<ReturnType<typeof origStart>>>();
    const start = jest
      .spyOn(api, 'startToday')
      .mockRejectedValueOnce(new OfflineError('net'))
      .mockImplementation(() => retryDef.promise);
    render(<AppRoot api={api} role="parent" restore />);
    const retryBtn = await waitFor(() => screen.getByRole('button', {name: '다시 하기'}));
    await act(async () => {
      fireEvent.press(retryBtn);
      fireEvent.press(retryBtn);
    });
    expect(start).toHaveBeenCalledTimes(2); // 최초 1 + 재시도 1(같은 틱 중복 0)
    const content = await origStart();
    await act(async () => {
      retryDef.resolve(content);
      await Promise.resolve();
    });
    await waitFor(() => screen.getByTestId('date-line'));
  });

  test('RecallStep·QuestionStep: 같은 틱 두 번 누름은 saveRecall·saveAnswer 를 한 번만 호출한다', async () => {
    const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
    const recallDef = deferred<{ok: true}>();
    const saveRecall = jest.spyOn(api, 'saveRecall').mockImplementation(() => recallDef.promise);
    const answerDef = deferred<void>();
    const saveAnswer = jest.spyOn(api, 'saveAnswer').mockImplementation(() => answerDef.promise);

    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));
    // ② 떠올려 보기 진입
    await pressCourseNext();
    const firstOpt = await waitFor(() => screen.getAllByRole('radio')[0]);
    fireEvent.press(firstOpt);
    const recallBtn = screen.getByTestId('recall-confirm');
    await act(async () => {
      fireEvent.press(recallBtn);
      fireEvent.press(recallBtn);
    });
    expect(saveRecall).toHaveBeenCalledTimes(1);
    await act(async () => {
      recallDef.resolve({ok: true});
      await Promise.resolve();
    });
    await waitFor(() => screen.getByTestId('date-line'));

    // ③ 둘 중 고르기 진입
    await pressCourseNext();
    await waitFor(() => screen.getByText('봄'));
    fireEvent.press(screen.getByText('봄'));
    const qBtn = screen.getByRole('button', {name: '정했어요'});
    const skipBtn = screen.getByTestId('five-skip');
    await act(async () => {
      fireEvent.press(qBtn);
      fireEvent.press(qBtn);
      fireEvent.press(skipBtn); // 확정과 넘어가기 동시 탭도 차단
    });
    expect(saveAnswer).toHaveBeenCalledTimes(1);
    await act(async () => {
      answerDef.resolve(undefined);
      await Promise.resolve();
    });
    await waitFor(() => screen.getByTestId('date-line'));
  });

  test('CheerDialog: 첫 조회가 오프라인 실패해도 포그라운드 복귀 시 다시 불러와 응원을 보여 주고, 알겠어요 중복 탭은 읽음 처리를 한 번만 부른다', async () => {
    const prefs = createPrefs(memoryStore());
    await prefs.markFirstGreetingSeen();
    setPrefsForTest(prefs);
    const handlers: ((s: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => {
      handlers.push(h);
      return {remove: () => {}};
    }) as never);

    const api = createFakeApi({linked: true, consented: true, cheers: ['love_you']});
    const origGet = api.getMyCheers.bind(api);
    const getCheers = jest.spyOn(api, 'getMyCheers').mockRejectedValueOnce(new OfflineError('net')).mockImplementation(origGet);
    const mark = jest.spyOn(api, 'markCheersRead');

    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));
    await waitFor(() => expect(getCheers).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull();

    // 온라인 복귀 후 포그라운드 전환 → 응원 다시 불러와 표시
    await act(async () => {
      handlers.forEach(h => h('active'));
    });
    const ack = await waitFor(() => screen.getByRole('button', {name: '알겠어요'}));
    await act(async () => {
      fireEvent.press(ack);
      fireEvent.press(ack);
    });
    expect(mark).toHaveBeenCalledTimes(1);
    expect(mark).toHaveBeenCalledWith(['cheer-1']);
  });

  test('HistoryScreen: 실패 후 [다시 하기] 같은 틱 두 번 누름은 parentHistory 를 한 번만 호출한다', async () => {
    const api = createFakeApi({linked: true, consented: true, parentDays: []});
    const retryDef = deferred<{days: []}>();
    const hist = jest
      .spyOn(api, 'parentHistory')
      .mockRejectedValueOnce(new OfflineError('net'))
      .mockImplementation(() => retryDef.promise);

    await toHomeConsented(api);
    await press('지난 날 보기');
    const retryBtn = await waitFor(() => screen.getByRole('button', {name: '다시 하기'}));
    await act(async () => {
      fireEvent.press(retryBtn);
      fireEvent.press(retryBtn);
    });
    expect(hist).toHaveBeenCalledTimes(2); // 최초 1 + 재시도 1(중복 0)
    await act(async () => {
      retryDef.resolve({days: []});
      await Promise.resolve();
    });
    await waitFor(() => screen.getByText('사진을 보면 여기에 모여요'));
  });
});

describe('자녀 핵심 루프: 응원 재시도 중복 차단·연결 끊김 문구·초대/호칭/알림 중복 제출 차단', () => {
  const parent: ChildParent = {parentId: 'parent-1', title: '엄마', shared: true, connected: true, latest: null, starter: null};

  test('useSendCheer: 오프라인 실패 뒤 [다시 하기] 같은 틱 두 번 누름은 sendCheer 를 한 번만 호출한다', async () => {
    jest.useFakeTimers();
    try {
      const api = createFakeApi({consented: true, parentTitle: '엄마'});
      const retryDef = deferred<{ok: true; cheerId: string}>();
      const send = jest
        .spyOn(api, 'sendCheer')
        .mockRejectedValueOnce(new OfflineError('net'))
        .mockImplementation(() => retryDef.promise);
      function Harness() {
        const {send: go} = useSendCheer(api, () => {});
        return <Text onPress={() => go('love_you', [parent])}>보내기</Text>;
      }
      render(
        <ToastProvider>
          <Harness />
        </ToastProvider>,
      );
      fireEvent.press(screen.getByText('보내기'));
      await act(async () => {
        jest.advanceTimersByTime(4100);
      });
      const retry = await waitFor(() => screen.getByRole('button', {name: '다시 하기'}));
      await act(async () => {
        fireEvent.press(retry);
        fireEvent.press(retry);
      });
      expect(send).toHaveBeenCalledTimes(2); // 최초 1 + 재시도 1(중복 0)
      await act(async () => {
        retryDef.resolve({ok: true, cheerId: 'cheer-1'});
        await Promise.resolve();
      });
      await waitFor(() => screen.getByText('엄마께 보냈어요'));
    } finally {
      jest.useRealTimers();
    }
  });

  test('useSendCheer: 연결 풀림(disconnected)은 전용 문구로 안내하고 다시 하기 버튼 없이 요약을 다시 불러온다', async () => {
    jest.useFakeTimers();
    try {
      const api = createFakeApi({consented: true, parentTitle: '엄마'});
      jest.spyOn(api, 'sendCheer').mockResolvedValueOnce({ok: false, reason: 'disconnected'});
      const reload = jest.fn();
      function Harness() {
        const {send: go} = useSendCheer(api, reload);
        return <Text onPress={() => go('love_you', [parent])}>보내기</Text>;
      }
      render(
        <ToastProvider>
          <Harness />
        </ToastProvider>,
      );
      fireEvent.press(screen.getByText('보내기'));
      await act(async () => {
        jest.advanceTimersByTime(4100);
      });
      await waitFor(() => screen.getByText('엄마 폰의 연결이 풀려서 응원이 가지 않았어요'));
      expect(screen.queryByRole('button', {name: '다시 하기'})).toBeNull();
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  test('ChildHome 연결 끊김 [번호 만들기] 같은 틱 두 번 누름은 issueInviteCode 를 한 번만 호출한다', async () => {
    const api = createFakeApi({consented: true, parentTitle: '엄마', disconnected: true});
    const codeDef = deferred<string>();
    const issue = jest.spyOn(api, 'issueInviteCode').mockImplementation(() => codeDef.promise);
    render(<AppRoot api={api} role="child" />);
    const btn = await waitFor(() => screen.getByRole('button', {name: '번호 만들기'}));
    await act(async () => {
      fireEvent.press(btn);
      fireEvent.press(btn);
    });
    expect(issue).toHaveBeenCalledTimes(1);
    await act(async () => {
      codeDef.resolve('654321');
      await Promise.resolve();
    });
  });

  test('ChildWaitScreen 만료 후 [새 번호 만들기] 같은 틱 두 번 누름은 issueInviteCode 를 한 번만 호출한다', async () => {
    const api = createFakeApi({who: 'child', childFamily: true, parentTitle: '엄마', childCodeExpired: true});
    const codeDef = deferred<string>();
    const issue = jest.spyOn(api, 'issueInviteCode').mockImplementation(() => codeDef.promise);
    render(<AppRoot api={api} restore />);
    const btn = await waitFor(() => screen.getByRole('button', {name: '새 번호 만들기'}));
    await act(async () => {
      fireEvent.press(btn);
      fireEvent.press(btn);
    });
    expect(issue).toHaveBeenCalledTimes(1);
    await act(async () => {
      codeDef.resolve('654321');
      await Promise.resolve();
    });
  });

  test('ChildSettings 부르는 이름 [저장] 같은 틱 두 번 누름은 setParentTitleFor 를 한 번만 호출한다', async () => {
    const api = createFakeApi({consented: true, parentTitle: '엄마'});
    const saveDef = deferred<{ok: true}>();
    const saveTitle = jest.spyOn(api, 'setParentTitleFor').mockImplementation(() => saveDef.promise);
    await renderChildScreen({api});
    await waitFor(() => screen.getByRole('button', {name: /부르는 이름/}));
    await press(/부르는 이름/);
    const opt = await waitFor(() => screen.getByRole('radio', {name: '어머니'}));
    await act(async () => {
      fireEvent.press(opt);
    });
    const saveBtn = screen.getByRole('button', {name: '저장'});
    await act(async () => {
      fireEvent.press(saveBtn);
      fireEvent.press(saveBtn);
    });
    expect(saveTitle).toHaveBeenCalledTimes(1);
    await act(async () => {
      saveDef.resolve({ok: true});
      await Promise.resolve();
    });
  });

  test('FamilyPushRow 스위치 같은 틱 두 번 누름은 setPushEnabled 를 한 번만 호출한다', async () => {
    const origOs = Platform.OS;
    const origVer = Platform.Version;
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
    Object.defineProperty(Platform, 'Version', {value: 34, configurable: true});
    try {
      jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
      const api = createFakeApi({consented: true, parentTitle: '엄마', childFamily: true});
      const toggleDef = deferred<{ok: true; enabled: boolean}>();
      const setPush = jest.spyOn(api, 'setPushEnabled').mockImplementation(() => toggleDef.promise);
      render(
        <ToastProvider>
          <FamilyPushRow api={api} />
        </ToastProvider>,
      );
      const sw = await waitFor(() => screen.getByRole('switch', {name: /가족 연결/}));
      await act(async () => {
        fireEvent.press(sw);
        fireEvent.press(sw);
      });
      expect(setPush).toHaveBeenCalledTimes(1);
      await act(async () => {
        toggleDef.resolve({ok: true, enabled: false});
        await Promise.resolve();
      });
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
      Object.defineProperty(Platform, 'Version', {value: origVer, configurable: true});
    }
  });

  test('TitleDupNotice: [이 이름으로 바꾸기] 같은 틱 두 번 누름은 setParentTitleFor 를 한 번만 호출한다', async () => {
    const api = createFakeApi({consented: true, parentTitle: '부모님'});
    const saveDef = deferred<{ok: true}>();
    const saveTitle = jest.spyOn(api, 'setParentTitleFor').mockImplementation(() => saveDef.promise);
    const p1: ChildParent = {parentId: 'p1', title: '부모님', shared: true, connected: true, latest: null, starter: null};
    const p2: ChildParent = {parentId: 'p2', title: '부모님', shared: true, connected: true, latest: null, starter: null};
    render(
      <ToastProvider>
        <TitleDupNotice api={api} dup={{target: p2, taken: ['부모님']}} parents={[p1, p2]} onChanged={() => {}} />
      </ToastProvider>,
    );
    await press('이름 고르기');
    const opt = await waitFor(() => screen.getByRole('radio', {name: '엄마'}));
    await act(async () => {
      fireEvent.press(opt);
    });
    const saveBtn = screen.getByRole('button', {name: '이 이름으로 바꾸기'});
    await act(async () => {
      fireEvent.press(saveBtn);
      fireEvent.press(saveBtn);
    });
    expect(saveTitle).toHaveBeenCalledTimes(1);
    await act(async () => {
      saveDef.resolve({ok: true});
      await Promise.resolve();
    });
  });

  test('ChildGate: 오류 뒤 [다시 하기] 같은 틱 두 번 누름은 whoAmI 를 한 번만 호출한다', async () => {
    const api = createFakeApi({who: 'child'});
    const retryDef = deferred<'child'>();
    const who = jest
      .spyOn(api, 'whoAmI')
      .mockRejectedValueOnce(new OfflineError('net'))
      .mockImplementation(() => retryDef.promise);
    render(<AppRoot api={api} />);
    await act(async () => {
      fireEvent.press(screen.getByText(/자녀 휴대폰이에요/));
    });
    const retryBtn = await waitFor(() => screen.getByRole('button', {name: '다시 하기'}));
    await act(async () => {
      fireEvent.press(retryBtn);
      fireEvent.press(retryBtn);
    });
    expect(who).toHaveBeenCalledTimes(2); // 최초 1 + 재시도 1(중복 0)
    await act(async () => {
      retryDef.resolve('child');
      await Promise.resolve();
    });
    await waitFor(() => screen.getByTestId('title-group'));
  });
});
