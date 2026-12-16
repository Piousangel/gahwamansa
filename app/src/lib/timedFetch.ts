// 앱 공통 요청 시간 제한(리드 결정 11-20, dev-app-notes '앱 공통 요청 시간 제한', D-25).
// RN 안드로이드 기본 OkHttp 는 연결·읽기·쓰기 시간 제한이 0(무한)이다(OkHttpClientProvider "No timeouts by default").
// 와이파이는 붙었는데 인터넷이 안 되는 곳에서는 요청이 끝나지 않아 화면이 계속 돈다 → supabase 클라이언트의 fetch 를 감싸
// 정한 시간에 끊는다. 끊긴 요청은 postgrest 가 'AbortError: …'(code 없음)로, auth 가 AuthRetryableFetchError 로 바꾸고,
// realApi 가 둘 다 끊김(OfflineError → '인터넷이 잠깐 끊겼어요 · 다시 하기')으로 분류한다.
// 시간 초과 뒤 사람이 '다시 하기'로 같은 쓰기를 다시 보내도 되는지는 서버 쓰기 RPC 재시도 표(dev-server-notes 20절, 0059)로 확인했다.

/** 묶음별 시간(ms). dev-app-notes 3절 표 */
export const REQUEST_TIMEOUT_MS = {
  /** 읽기: 결과가 작다. 첫 화면을 오래 막지 않는다 */
  read: 10_000,
  /** 쓰기·표에 없는 RPC: 서버 처리 한 번 */
  write: 15_000,
  /** 계측(log_event): 실패해도 무시(이미 catch) */
  event: 5_000,
  /** 인증(익명 로그인·토큰 갱신·이메일 인증번호·소셜 교환): 메일 발송·외부 IdP */
  auth: 20_000,
  /** 계정 삭제: realApi 의 개별 제한(DELETE_RPC_TIMEOUT_MS 30초 → TimeoutError → '알 수 없어요' 화면)이 먼저 걸리도록 그보다 길게 둔 안전망 */
  delete: 40_000,
} as const;

/** 앱이 부르는 읽기 전용 RPC(realApi 기준). 여기 없는 RPC 는 쓰기 시간 */
const READ_RPCS = new Set([
  'get_today_content',
  'preview_content',
  'child_summary',
  'child_answer_history',
  'parent_history',
  'parent_family_list',
  'parent_preview_child_view',
  'my_week_stamps',
  'peek_invite_code',
  'get_my_cheers',
  'delete_scope_preview',
  'my_push_settings',
  'my_terms_status',
]);

export function timeoutFor(url: string, method = 'GET'): number {
  if (url.includes('/auth/v1/')) {
    return REQUEST_TIMEOUT_MS.auth;
  }
  const rpc = /\/rest\/v1\/rpc\/([A-Za-z0-9_]+)/.exec(url)?.[1];
  if (rpc === 'log_event') {
    return REQUEST_TIMEOUT_MS.event;
  }
  if (rpc === 'delete_my_account') {
    return REQUEST_TIMEOUT_MS.delete;
  }
  if (rpc) {
    return READ_RPCS.has(rpc) ? REQUEST_TIMEOUT_MS.read : REQUEST_TIMEOUT_MS.write;
  }
  const m = method.toUpperCase();
  return m === 'GET' || m === 'HEAD' ? REQUEST_TIMEOUT_MS.read : REQUEST_TIMEOUT_MS.write;
}

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const urlOf = (input: RequestInfo | URL): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : ((input as {url?: string}).url ?? String(input));

/**
 * 시간 제한 fetch. 호출자가 준 signal(supabase `.abortSignal()`)도 그대로 존중한다.
 * RN fetch 는 본문까지 다 받은 뒤 약속을 끝내므로, 약속이 끝나면 타이머를 지운다.
 * base 는 부를 때 찾는다(시험이 globalThis.fetch 를 바꿔 끼울 수 있게).
 */
export function timedFetch(pick: (url: string, method: string) => number = timeoutFor, base?: Fetch): Fetch {
  return (input, init) => {
    const ctrl = new AbortController();
    const outer = init?.signal ?? undefined;
    const follow = () => ctrl.abort();
    if (outer?.aborted) {
      ctrl.abort();
    } else {
      outer?.addEventListener('abort', follow);
    }
    const timer = setTimeout(follow, pick(urlOf(input), init?.method ?? 'GET'));
    const send = base ?? (globalThis.fetch as Fetch);
    return send(input, {...init, signal: ctrl.signal}).finally(() => {
      clearTimeout(timer);
      outer?.removeEventListener('abort', follow);
    });
  };
}
