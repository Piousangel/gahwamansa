// 보안 검토(2026-11-17 social-login-security) 후속 테스트
import {createRealApi} from '../src/features/realApi';
import type {SocialAuth} from '../src/features/socialAuth';
import {OfflineError, ServerError} from '../src/features/types';
import {makeNonce, sha256Hex} from '../src/lib/sha256';

const social = (over: Partial<SocialAuth> = {}): SocialAuth => ({
  init: async () => {},
  kakao: jest.fn(async () => ({idToken: 'k'})),
  google: jest.fn(async () => ({idToken: 'g'})),
  signOut: jest.fn(async () => {}),
  unlinkKakao: jest.fn(async () => {}),
  ...over,
});

type Sess = {user: {id: string; is_anonymous?: boolean; app_metadata?: Record<string, unknown>}} | null;
type SbErr = {message: string; code?: string; status?: number; name?: string};
function sb(opts: {
  session: Sess;
  parentProfile?: boolean;
  deleteError?: boolean;
  sessionError?: SbErr;
  profileError?: SbErr;
  verifyOtpErrors?: (SbErr | null)[];
  discardReject?: boolean;
  signOutReject?: boolean;
}) {
  const calls: string[] = [];
  let currentSession: Sess = opts.session;
  const verifyQueue = opts.verifyOtpErrors ? [...opts.verifyOtpErrors] : null;
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'eq']) {
    builder[m] = () => builder;
  }
  builder.maybeSingle = async () =>
    opts.profileError ? {data: null, error: opts.profileError} : {data: opts.parentProfile ? {id: 'p'} : null, error: null};
  const client = {
    calls,
    auth: {
      getSession: async () => (opts.sessionError ? {data: {session: null}, error: opts.sessionError} : {data: {session: currentSession}, error: null}),
      signOut: jest.fn(async (o?: {scope?: string}) => {
        calls.push(`signOut:${o?.scope ?? 'global'}`);
        if (opts.signOutReject) {
          throw new Error('signout_failed');
        }
        currentSession = null;
        return {error: null};
      }),
      signInWithIdToken: jest.fn(async (a: {provider: string}) => {
        calls.push(`idToken:${a.provider}`);
        return {data: {}, error: null};
      }),
      signInWithOtp: jest.fn(async () => {
        calls.push('otp:send');
        return {error: null};
      }),
      verifyOtp: jest.fn(async () => {
        calls.push('otp:verify');
        if (verifyQueue && verifyQueue.length > 0) {
          const err = verifyQueue.shift() ?? null;
          if (err) {
            return {data: {session: null}, error: err};
          }
        }
        return {data: {session: {}}, error: null};
      }),
    },
    from: () => builder,
    rpc: jest.fn(async (name: string) => {
      calls.push(`rpc:${name}`);
      if (name === 'discard_anonymous_session' && opts.discardReject) {
        throw new Error('discard_failed');
      }
      if (name === 'delete_my_account') {
        return opts.deleteError ? {data: null, error: {code: 'P0001', message: 'no_profile'}} : {data: {scope: 'child'}, error: null};
      }
      return {data: {discarded: true}, error: null};
    }),
  };
  return client;
}

// ---- #4 어르신 기기 차단을 API 에도, 고아 익명 정리
test('연결된 어르신(익명+parent 프로필) 기기는 API 에서도 소셜 로그인을 막는다(SDK 호출 없음, code SOCIAL)', async () => {
  const c = sb({session: {user: {id: 'a', is_anonymous: true}}, parentProfile: true});
  const s = social();
  await expect(createRealApi(c as never, s).signInWithSocial('kakao')).rejects.toMatchObject({reason: 'parent_device', code: 'SOCIAL'});
  expect(s.kakao).not.toHaveBeenCalled();
  expect(c.calls).not.toContain('idToken:kakao');
});

test('연결된 어르신(익명+parent 프로필) 기기는 API 에서도 이메일 OTP 발송·검증을 막는다(code EMAIL)', async () => {
  const c1 = sb({session: {user: {id: 'a', is_anonymous: true}}, parentProfile: true});
  await expect(createRealApi(c1 as never).sendEmailCode('kid@example.test')).rejects.toMatchObject({reason: 'parent_device', code: 'EMAIL'});
  expect(c1.calls).toEqual([]);

  const c2 = sb({session: {user: {id: 'a', is_anonymous: true}}, parentProfile: true});
  await expect(createRealApi(c2 as never).verifyEmailCode('kid@example.test', '123456')).rejects.toMatchObject({reason: 'parent_device', code: 'EMAIL'});
  expect(c2.calls).toEqual([]);
});

test('프로필 없는 익명 세션이면 SDK 로그인 뒤 서버에서 정리하고(로컬 로그아웃) 교환한다', async () => {
  const c = sb({session: {user: {id: 'a', is_anonymous: true}}, parentProfile: false});
  await createRealApi(c as never, social()).signInWithSocial('google');
  expect(c.calls).toEqual(['rpc:discard_anonymous_session', 'signOut:local', 'idToken:google']);
});

test('프로필 없는 익명 세션이면 이메일 OTP 발송 때는 세션을 유지하고, 검증 직전에 서버 정리 + 로컬 로그아웃한다', async () => {
  const c1 = sb({session: {user: {id: 'a', is_anonymous: true}}, parentProfile: false});
  await createRealApi(c1 as never).sendEmailCode('kid@example.test');
  expect(c1.calls).toEqual(['otp:send']);

  const c2 = sb({session: {user: {id: 'a', is_anonymous: true}}, parentProfile: false});
  await createRealApi(c2 as never).verifyEmailCode('kid@example.test', '123456');
  expect(c2.calls).toEqual(['rpc:discard_anonymous_session', 'signOut:local', 'otp:verify']);
});

test('이메일 OTP 검증: 익명 정리나 로컬 로그아웃이 실패해도 로그인을 막지 않는다', async () => {
  const c = sb({session: {user: {id: 'a', is_anonymous: true}}, parentProfile: false, discardReject: true, signOutReject: true});
  await createRealApi(c as never).verifyEmailCode('kid@example.test', '123456');
  expect(c.calls).toEqual(['rpc:discard_anonymous_session', 'signOut:local', 'otp:verify']);
});

test('이메일 OTP: 오프라인(세션·프로필 조회 끊김)이면 익명 세션을 지우지 않고 끊김 오류로 멈춘다', async () => {
  const c1 = sb({session: null, sessionError: {message: 'Network request failed'}});
  await expect(createRealApi(c1 as never).sendEmailCode('kid@example.test')).rejects.toBeInstanceOf(OfflineError);
  expect(c1.calls).toEqual([]);

  const c1b = sb({session: null, sessionError: {name: 'AuthRetryableFetchError', status: 0, message: 'fetch failed'}});
  await expect(createRealApi(c1b as never).verifyEmailCode('kid@example.test', '123456')).rejects.toBeInstanceOf(OfflineError);
  expect(c1b.calls).toEqual([]);

  const c2 = sb({session: {user: {id: 'a', is_anonymous: true}}, profileError: {message: 'Network request failed'}});
  await expect(createRealApi(c2 as never).verifyEmailCode('kid@example.test', '123456')).rejects.toBeInstanceOf(OfflineError);
  expect(c2.calls).toEqual([]);
});

test('세션 확인 비네트워크 AuthApiError(400 refresh_token_not_found·500)는 OfflineError 가 아니라 ServerError 로 분류한다', async () => {
  const auth400 = {name: 'AuthApiError', status: 400, code: 'refresh_token_not_found', message: 'Invalid Refresh Token: Refresh Token Not Found'};
  const c1 = sb({session: null, sessionError: auth400});
  const s1 = social();
  const e1 = await createRealApi(c1 as never, s1).signInWithSocial('kakao').catch(e => e);
  expect(e1).toBeInstanceOf(ServerError);
  expect(e1).not.toBeInstanceOf(OfflineError);
  expect(e1).toMatchObject({code: 'refresh_token_not_found'});
  expect(s1.kakao).not.toHaveBeenCalled();
  expect(c1.calls).toEqual([]);

  const c2 = sb({session: null, sessionError: auth400});
  await expect(createRealApi(c2 as never).sendEmailCode('kid@example.test')).rejects.toBeInstanceOf(ServerError);
  expect(c2.calls).toEqual([]);

  const auth500 = {name: 'AuthApiError', status: 500, message: 'Internal server error'};
  const c3 = sb({session: null, sessionError: auth500});
  const e3 = await createRealApi(c3 as never).verifyEmailCode('kid@example.test', '123456').catch(e => e);
  expect(e3).toBeInstanceOf(ServerError);
  expect(e3).not.toBeInstanceOf(OfflineError);
  expect(c3.calls).toEqual([]);
});

test('프로필 조회 PGRST301 오류는 ServerError 로 멈추고 익명 정리·로그인을 호출하지 않는다(calls=[])', async () => {
  const pgrst = {code: 'PGRST301', message: 'JWT expired'};
  const c1 = sb({session: {user: {id: 'a', is_anonymous: true}}, profileError: pgrst});
  const s1 = social();
  await expect(createRealApi(c1 as never, s1).signInWithSocial('kakao')).rejects.toMatchObject({code: 'PGRST301'});
  await expect(createRealApi(c1 as never, s1).signInWithSocial('kakao')).rejects.toBeInstanceOf(ServerError);
  expect(s1.kakao).not.toHaveBeenCalled();
  expect(c1.calls).toEqual([]);

  const c2 = sb({session: {user: {id: 'a', is_anonymous: true}}, profileError: pgrst});
  await expect(createRealApi(c2 as never).sendEmailCode('kid@example.test')).rejects.toBeInstanceOf(ServerError);
  expect(c2.calls).toEqual([]);

  const c3 = sb({session: {user: {id: 'a', is_anonymous: true}}, profileError: pgrst});
  await expect(createRealApi(c3 as never).verifyEmailCode('kid@example.test', '123456')).rejects.toBeInstanceOf(ServerError);
  expect(c3.calls).toEqual([]);
});

test('verifyEmailCode: dropAnon 직후 otp_expired 로 실패하고 재시도하면 discard_anonymous_session 을 중복 호출하지 않는다', async () => {
  const c = sb({
    session: {user: {id: 'a', is_anonymous: true}},
    parentProfile: false,
    verifyOtpErrors: [{code: 'otp_expired', status: 403, message: 'Token has expired or is invalid'}, null],
  });
  const api = createRealApi(c as never);
  await expect(api.verifyEmailCode('kid@example.test', '000000')).rejects.toMatchObject({reason: 'otp_expired', code: 'otp_expired'});
  expect(c.calls).toEqual(['rpc:discard_anonymous_session', 'signOut:local', 'otp:verify']);

  await api.verifyEmailCode('kid@example.test', '123456');
  expect(c.calls).toEqual(['rpc:discard_anonymous_session', 'signOut:local', 'otp:verify', 'otp:verify']);
  expect(c.calls.filter(x => x === 'rpc:discard_anonymous_session')).toHaveLength(1);
});

test('익명이 아닌 세션·세션 없음은 정리하지 않는다', async () => {
  const c1 = sb({session: null});
  await createRealApi(c1 as never, social()).signInWithSocial('google');
  expect(c1.calls).toEqual(['idToken:google']);
  const c2 = sb({session: {user: {id: 'c', is_anonymous: false}}});
  await createRealApi(c2 as never, social()).signInWithSocial('google');
  expect(c2.calls).toEqual(['idToken:google']);

  const e1 = sb({session: null});
  await createRealApi(e1 as never).sendEmailCode('kid@example.test');
  await createRealApi(e1 as never).verifyEmailCode('kid@example.test', '123456');
  expect(e1.calls).toEqual(['otp:send', 'otp:verify']);
  const e2 = sb({session: {user: {id: 'c', is_anonymous: false}}});
  await createRealApi(e2 as never).sendEmailCode('kid@example.test');
  await createRealApi(e2 as never).verifyEmailCode('kid@example.test', '123456');
  expect(e2.calls).toEqual(['otp:send', 'otp:verify']);
});

test('취소하면 고아 정리도 하지 않는다(세션 유지)', async () => {
  const c = sb({session: {user: {id: 'a', is_anonymous: true}}});
  expect(await createRealApi(c as never, social({kakao: jest.fn(async () => 'cancelled' as const)})).signInWithSocial('kakao')).toBe('cancelled');
  expect(c.calls).toEqual([]);
});

// ---- #1·#2·#5 탈퇴 경로
test('탈퇴: 데이터 삭제 실패면 unlink·로그아웃을 하지 않는다', async () => {
  const c = sb({session: {user: {id: 'c', app_metadata: {provider: 'kakao', providers: ['kakao']}}}, deleteError: true});
  const s = social();
  await expect(createRealApi(c as never, s).deleteMyAccount()).rejects.toBeTruthy();
  expect(s.unlinkKakao).not.toHaveBeenCalled();
  expect(c.calls).not.toContain('signOut:local');
});

test('탈퇴: unlink 가 실패해도 SDK 로그아웃·Supabase 로그아웃은 진행(인증 계정은 서버가 삭제해 로컬만)', async () => {
  const c = sb({session: {user: {id: 'c', app_metadata: {provider: 'kakao', providers: ['kakao']}}}});
  const s = social({unlinkKakao: jest.fn(async () => Promise.reject(new Error('x')))});
  await createRealApi(c as never, s).deleteMyAccount();
  expect(s.signOut).toHaveBeenCalledWith('kakao');
  expect(c.calls).toContain('signOut:local');
});

test('탈퇴: 이메일로 가입 후 구글이 합쳐진 사용자(providers 배열)는 구글 SDK 도 정리', async () => {
  const c = sb({session: {user: {id: 'c', app_metadata: {provider: 'email', providers: ['email', 'google']}}}});
  const s = social();
  await createRealApi(c as never, s).deleteMyAccount();
  expect(s.signOut).toHaveBeenCalledWith('google');
  expect(s.unlinkKakao).not.toHaveBeenCalled();
});

test('#208 리뷰 H1: 서버 삭제 뒤 기기 정리(카카오 연결 끊기·로그아웃)가 응답하지 않아도 결과를 돌려준다(결과 화면으로 가게)', async () => {
  jest.useFakeTimers();
  try {
    const c = sb({session: {user: {id: 'c', app_metadata: {provider: 'kakao', providers: ['kakao']}}}});
    const hang = () => new Promise<never>(() => {});
    const s = social({unlinkKakao: jest.fn(hang), signOut: jest.fn(hang)});
    c.auth.signOut.mockImplementation(hang as never);
    let out: unknown = null;
    createRealApi(c as never, s)
      .deleteMyAccount()
      .then(r => {
        out = r;
      });
    const flush = () => new Promise<void>(r => setImmediate(() => r())); // setImmediate 는 가짜 시계 대상이 아니다(jest.config)
    for (let i = 0; i < 10 && out === null; i++) {
      await flush();
      jest.advanceTimersByTime(3000); // 정리 하나당 3초 제한
      await flush();
    }
    expect(out).toEqual({scope: 'child'});
  } finally {
    jest.useRealTimers();
  }
});

test('#208 리드: 지우기 RPC 는 30초에 요청 자체를 끊는다(abortSignal) → 끊김(OfflineError), 기기 정리는 하지 않는다', async () => {
  jest.useFakeTimers();
  try {
    const c = sb({session: {user: {id: 'c', app_metadata: {provider: 'kakao', providers: ['kakao']}}}});
    let signal: AbortSignal | null = null;
    c.rpc.mockImplementation(((name: string) => {
      const pending = new Promise((_, reject) => {
        // supabase-js 처럼 끊으면 거절
        setTimeout(() => {}, 0);
        const wait = () => (signal?.aborted ? reject(new Error('AbortError')) : setTimeout(wait, 1000));
        setTimeout(wait, 1000);
      });
      return Object.assign(pending, {
        abortSignal: (s: AbortSignal) => {
          signal = s;
          return pending;
        },
        name,
      });
    }) as never);
    const s = social();
    let err: unknown = null;
    createRealApi(c as never, s)
      .deleteMyAccount()
      .catch(e => {
        err = e;
      });
    const flush = () => new Promise<void>(r => setImmediate(() => r()));
    for (let i = 0; i < 40 && err === null; i++) {
      await flush();
      jest.advanceTimersByTime(1000);
      await flush();
    }
    expect(err).toBeInstanceOf(OfflineError);
    expect(signal && (signal as AbortSignal).aborted).toBe(true);
    expect(s.unlinkKakao).not.toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});

// ---- nonce·SHA-256
test('nonce 는 64자 hex, 로그인마다 다르다', async () => {
  const a = makeNonce();
  const b = makeNonce();
  expect(a).toMatch(/^[0-9a-f]{64}$/);
  expect(a).not.toBe(b);
  const seen: string[] = [];
  const c = sb({session: null});
  const api = createRealApi(
    c as never,
    social({
      kakao: jest.fn(async (h: string) => {
        seen.push(h);
        return {idToken: 'k'};
      }),
    }),
  );
  await api.signInWithSocial('kakao');
  await api.signInWithSocial('kakao');
  expect(seen[0]).not.toBe(seen[1]);
});

test('SHA-256 경계(55·56·64바이트)와 NIST 2블록 벡터', () => {
  const node: {createHash(a: string): {update(s: string, e: string): {digest(e: string): string}}} = require('crypto');
  for (const n of [55, 56, 63, 64, 65, 119, 120]) {
    const s = 'a'.repeat(n);
    expect(sha256Hex(s)).toBe(node.createHash('sha256').update(s, 'utf8').digest('hex'));
  }
  expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
    '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
  );
});
