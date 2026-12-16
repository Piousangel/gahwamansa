// D-25(기기 대기열 "무한 로딩 0")·dev-app-notes '앱 공통 요청 시간 제한'(리드 결정 11-20, 서버 멱등 0059 뒤):
// RN 안드로이드 기본 OkHttp 는 연결·읽기 시간 제한이 0(무한)이라, 와이파이는 붙었는데 인터넷이 안 되는 곳에서
// supabase 요청이 끝나지 않아 화면이 계속 돈다. 모든 supabase 요청을 시간 제한 fetch 로 감싸고,
// 끊긴 요청은 기존 끊김(OfflineError → '인터넷이 잠깐 끊겼어요 · 다시 하기') 경로로 보낸다.
import {createRealApi, DELETE_RPC_TIMEOUT_MS} from '../src/features/realApi';
import {isOffline, ServerError} from '../src/features/types';
import {createSupabase} from '../src/lib/supabase';
import {REQUEST_TIMEOUT_MS, timedFetch, timeoutFor} from '../src/lib/timedFetch';

const BASE = 'https://example.supabase.co';
const social = {init: jest.fn(), kakao: jest.fn(), google: jest.fn(), signOut: jest.fn(() => Promise.resolve()), unlinkKakao: jest.fn()};

/** 응답이 오지 않는 fetch(죽은 와이파이). RN fetch(whatwg-fetch)처럼 이미 끊긴 signal 이면 바로, 나중에 끊기면 그때 AbortError 로 거절한다 */
function hangingFetch() {
  const signals: (AbortSignal | undefined)[] = [];
  const f = jest.fn(
    (_input: unknown, init?: {signal?: AbortSignal}) =>
      new Promise<Response>((_resolve, reject) => {
        signals.push(init?.signal);
        const abort = () => reject(Object.assign(new Error('Aborted'), {name: 'AbortError'}));
        if (init?.signal?.aborted) {
          abort();
        }
        init?.signal?.addEventListener('abort', abort);
      }),
  );
  return {f, signals};
}

/** 약속이 지금까지 끝났는지(성공·실패 모두) */
function track<T>(p: Promise<T>) {
  const s = {settled: false, value: undefined as T | undefined, error: undefined as unknown};
  p.then(
    v => Object.assign(s, {settled: true, value: v}),
    e => Object.assign(s, {settled: true, error: e}),
  );
  return s;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('주소별 시간(dev-app-notes 3절 표)', () => {
  test.each([
    ['오늘 콘텐츠 읽기', `${BASE}/rest/v1/rpc/get_today_content`, 'POST', REQUEST_TIMEOUT_MS.read],
    ['자녀 요약 읽기', `${BASE}/rest/v1/rpc/child_summary`, 'POST', REQUEST_TIMEOUT_MS.read],
    ['표 읽기(GET)', `${BASE}/rest/v1/profiles?select=id&user_id=eq.x`, 'GET', REQUEST_TIMEOUT_MS.read],
    ['단계 기록 쓰기', `${BASE}/rest/v1/rpc/record_session_step`, 'POST', REQUEST_TIMEOUT_MS.write],
    ['연결 번호 쓰기', `${BASE}/rest/v1/rpc/redeem_invite_code`, 'POST', REQUEST_TIMEOUT_MS.write],
    ['표에 없는 새 RPC', `${BASE}/rest/v1/rpc/some_new_rpc`, 'POST', REQUEST_TIMEOUT_MS.write],
    ['계측', `${BASE}/rest/v1/rpc/log_event`, 'POST', REQUEST_TIMEOUT_MS.event],
    ['익명 로그인', `${BASE}/auth/v1/signup`, 'POST', REQUEST_TIMEOUT_MS.auth],
    ['토큰 갱신', `${BASE}/auth/v1/token?grant_type=refresh_token`, 'POST', REQUEST_TIMEOUT_MS.auth],
    ['계정 삭제', `${BASE}/rest/v1/rpc/delete_my_account`, 'POST', REQUEST_TIMEOUT_MS.delete],
  ])('%s', (_name, url, method, ms) => {
    expect(timeoutFor(url, method)).toBe(ms);
  });

  test('계정 삭제는 realApi 의 개별 제한(TimeoutError → "알 수 없어요" 화면)이 먼저 걸리도록 그보다 길다', () => {
    expect(REQUEST_TIMEOUT_MS.delete).toBeGreaterThan(DELETE_RPC_TIMEOUT_MS);
  });
});

describe('timedFetch', () => {
  test('응답이 오지 않으면 정한 시간에 요청을 끊는다(그 전에는 기다린다)', async () => {
    const {f, signals} = hangingFetch();
    const r = track(timedFetch(() => 10_000, f as never)(`${BASE}/rest/v1/rpc/x`, {method: 'POST'}));
    await jest.advanceTimersByTimeAsync(9_999);
    expect(r.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(r.settled).toBe(true);
    expect((r.error as Error).name).toBe('AbortError');
    expect(signals[0]?.aborted).toBe(true);
  });

  test('제때 오면 그대로 돌려주고, 시간이 지나도 끊지 않는다(타이머 정리)', async () => {
    let seen: AbortSignal | undefined;
    const ok = {ok: true} as unknown as Response;
    const f = jest.fn((_i: unknown, init?: {signal?: AbortSignal}) => {
      seen = init?.signal;
      return Promise.resolve(ok);
    });
    await expect(timedFetch(() => 1_000, f as never)(`${BASE}/rest/v1/rpc/x`)).resolves.toBe(ok);
    await jest.advanceTimersByTimeAsync(5_000);
    expect(seen?.aborted).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('호출자가 준 signal 을 존중한다(이미 끊긴 것·나중에 끊는 것 모두)', async () => {
    const {f, signals} = hangingFetch();
    const run = timedFetch(() => 60_000, f as never);
    const already = new AbortController();
    already.abort();
    const a = track(run(`${BASE}/rest/v1/rpc/x`, {signal: already.signal}));
    const later = new AbortController();
    const b = track(run(`${BASE}/rest/v1/rpc/x`, {signal: later.signal}));
    await jest.advanceTimersByTimeAsync(0);
    expect(a.settled).toBe(true);
    expect(b.settled).toBe(false);
    later.abort();
    await jest.advanceTimersByTimeAsync(0);
    expect(b.settled).toBe(true);
    expect(signals.map(s => s?.aborted)).toEqual([true, true]);
  });

  test('method·headers·body 는 그대로 넘긴다', async () => {
    const f = jest.fn((_i: unknown, _init?: RequestInit) => Promise.resolve({} as Response));
    await timedFetch(() => 1_000, f as never)(`${BASE}/rest/v1/rpc/x`, {method: 'POST', headers: {a: '1'}, body: '{}'});
    expect(f.mock.calls[0][1]).toMatchObject({method: 'POST', headers: {a: '1'}, body: '{}'});
  });
});

describe('앱 supabase 클라이언트 + realApi(끝나지 않는 네트워크)', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  test('읽기 RPC: 10초 뒤 끊김(OfflineError)으로 끝난다 — 서버 오류가 아니다', async () => {
    const {f} = hangingFetch();
    globalThis.fetch = f as never;
    const api = createRealApi(createSupabase(BASE, 'anon-key'), social as never);
    const r = track(api.fetchChildSummary());
    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS.read - 1);
    expect(r.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(r.settled).toBe(true);
    expect(isOffline(r.error)).toBe(true);
  });

  test('어르신 연결 번호 확인(세션 없음 → 익명 로그인): 인증 요청도 20초 뒤 끊김으로 끝난다', async () => {
    const {f} = hangingFetch();
    globalThis.fetch = f as never;
    const api = createRealApi(createSupabase(BASE, 'anon-key'), social as never);
    const r = track(api.peekInviteCode('123456'));
    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS.auth);
    expect(r.settled).toBe(true);
    expect(isOffline(r.error)).toBe(true);
  });
});

describe('끊긴 요청의 분류(postgrest-js 2.119 가 fetch 실패를 바꾸는 모양)', () => {
  // postgrest-js 는 fetch 가 throw 하면 {message: `${name}: ${message}`, code: ''} 로 바꾸고 오류 객체에 status 를 두지 않는다
  const aborted = {message: 'AbortError: Aborted', details: '', hint: 'Request was aborted (timeout or manual cancellation)', code: ''};
  const sbReturning = (error: unknown) => ({rpc: jest.fn(() => Promise.resolve({data: null, error})), auth: {getSession: jest.fn()}}) as never;

  test('AbortError 는 끊김이다', async () => {
    const api = createRealApi(sbReturning(aborted), social as never);
    expect(isOffline(await api.fetchChildSummary().catch(x => x))).toBe(true);
  });

  test('코드가 붙은 서버 오류는 그대로 서버 오류다(abort 라는 낱말이 있어도)', async () => {
    const api = createRealApi(sbReturning({message: 'transaction aborted', code: '25P02'}), social as never);
    const e = await api.fetchChildSummary().catch(x => x);
    expect(e).toBeInstanceOf(ServerError);
    expect(isOffline(e)).toBe(false);
  });
});
