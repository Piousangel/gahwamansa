import type {SupabaseClient} from '@supabase/supabase-js';
import {OfflineError, ServerError, TimeoutError} from './types';
import type {SocialAuth} from './socialAuth';
import {makeNonce, sha256Hex} from '../lib/sha256';
import {settleWithin} from '../lib/timeout';
import {parseMarkCheersRead, parseMyCheers} from '../api/contract/cheers';
import {parseLogEventResult, type EventName, type EventProps} from '../api/contract/events';
import {clampDays, parseParentHistory} from '../api/contract/history';
import {pairShort} from '../lib/childFormat';
import {parsePeekResult} from '../api/contract/invite';
import {clearPushToken, endPushSignOut, releasePushTokenOnSignOut, stopPushAutoInit} from '../lib/pushToken';
import {parseParentFamily} from '../api/contract/family';
import {parseMyPushSettings, parseRegisterPushToken, parseSetPushEnabled, type PushPlatform} from '../api/contract/push';
import {parseMyTermsStatus, parseRecordTerms} from '../api/contract/terms';
import {parseMonth} from '../api/contract/month';
import {parseDeleteScope, type DeleteScope} from '../api/contract/deleteScope';
import {FOUR_STEP_COURSE_LEN, TODAY_FIVE_STEP_KEYS, parseSavePassOnResult, parseSaveRecallResult, parseTodayFiveSteps, type TodayFiveSteps} from '../api/contract/fiveSteps';
import {
  clampVoiceReplyDays,
  FAMILY_MEDIA_BUCKET,
  FAMILY_PHOTO_MIME,
  FAMILY_VOICE_MIME,
  isFamilyMediaMime,
  isFamilyPhotoPath,
  isFamilyVoicePath,
  isMediaSizeOk,
  isUuid,
  mimeTypeForFamilyMediaPath,
  parseChildVoiceReplies,
  parseMarkFamilyLettersRead,
  parseParentLatestLetter,
  parseSaveParentVoiceReplyResult,
  parseSendFamilyLetterResult,
} from '../api/contract/familyLetters';
import {isFeatureOn} from '../lib/features';
import {uuidV4} from '../lib/uuid';
import type {
  Api, ChildParent, PeekResult, ChildState, ChildSummary, CreateFamilyResult, LoginMethod, ParentHistory, RecordStepResult, RedeemResult,
  SendCheerResult, StepName, TodayContent,
} from './types';

export interface RealApi extends Api {
  // 통합 테스트용 이메일·비밀번호 가입(앱의 자녀 로그인은 메일 인증번호: sendEmailCode/verifyEmailCode)
  signUpChild(email: string, password: string): Promise<void>;
}

type SbError = {message: string; code?: string; status?: number; name?: string};
// 서버가 응답한 오류에는 Postgres 코드가 붙는다. 코드가 없는 실패만 네트워크 문제 후보로 본다
// (fetch 실패는 supabase-js 가 코드 없이 TypeError 메시지로 감싼다).
// 시간 제한으로 끊은 요청(lib/timedFetch)은 postgrest-js 2.119 가 {message: 'AbortError: Aborted', code: ''} 로 바꾸고
// 오류 객체에 status 를 두지 않는다 → 'abort' 도 끊김으로 본다(D-25).
const NETWORK_RE = /network request failed|failed to fetch|fetch failed|timed? ?out|abort|ECONN|ENOTFOUND/i;
const looksOffline = (e: SbError) =>
  !e.code && (e.status === 0 || e.name === 'AuthRetryableFetchError' || NETWORK_RE.test(e.message));
// 서버가 raise 한 예외 이름과 정확히 같은지(P0001 + 메시지 일치)
const isRaised = (e: SbError, reason: string) => e.code === 'P0001' && e.message === reason;

// 자녀 C4 child_summary 모양 → ChildSummary(어르신 미리보기 0050 summary 도 같은 모양이라 같이 쓴다).
// parent_id·title·connected 는 0019·0021(dev-server-notes §1). 옛 서버(필드 없음)면 id 는 ''(보낼 대상 아님, 리뷰 L3)·가족 호칭·연결됨
// shared:false 면 서버가 무엇을 보내도 답을 쓰지 않는다(리뷰 L2)
function parseChildSummary(data: Record<string, any>): ChildSummary {
  const family: string = data.parent_title ?? '부모님';
  const parents: ChildParent[] = (data.parents ?? []).map((p: Record<string, any>) => ({
    parentId: p.parent_id ?? '',
    title: p.title ?? family,
    shared: !!p.shared,
    connected: p.connected ?? true,
    latest: p.shared && p.latest
      ? {prompt: p.latest.prompt ?? null, choiceLabel: p.latest.choice_label, answeredDate: p.latest.answered_date}
      : null,
    starter: p.shared ? (p.latest?.starter ?? null) : null, // 0027 기능 회의 B3
    connectedDate: typeof p.connected_date === 'string' ? p.connected_date : null, // 0041(처음 연결된 날). 옛 서버면 null
    month: p.shared ? parseMonth(p.month) : undefined, // 0068(v6 이상 동의만). 키 없음·모양 틀림 = undefined → 지금 화면
  }));
  const first = parents[0];
  return {
    parentTitle: family,
    shared: first ? first.shared : true, // 어르신이 아직 없으면 "지금은 답이 보이지 않아요"라 하지 않는다
    latest: first?.latest ?? null,
    parents,
  };
}

// 자녀 C5 child_answer_history 모양 → ParentHistory[](어르신 미리보기 0050 history 도 같은 모양). 짧은 질문은 서버 prompt_short 우선
function parseChildHistory(data: Record<string, any>): ParentHistory[] {
  return (data?.parents ?? []).map((p: Record<string, any>) => ({
    parentId: p.parent_id,
    title: p.title ?? '부모님',
    shared: !!p.shared,
    items: (p.shared ? (p.answers ?? []) : []).map((a: Record<string, any>) => ({
      answeredDate: a.session_date,
      promptShort: a.prompt_short ?? pairShort(a.option_a, a.option_b),
      optionA: a.option_a,
      optionB: a.option_b,
      choiceLabel: a.choice_label,
    })),
  }));
}

function fail(what: string, error: SbError): never {
  throw looksOffline(error)
    ? new OfflineError(`${what}: ${error.message}`)
    : new ServerError(what, error.message, error.code);
}

// 서버 RPC/테이블을 그대로 감싼 구현. reason 같은 도메인 실패는 throw 하지 않고 반환값으로 돌려준다.
// social: 네이티브 소셜 로그인 모듈(테스트에서 바꿔 끼움). 기본값은 필요할 때 불러온다(통합 테스트(node)는 네이티브 모듈 없이 돈다).
// platform: 이 기기 OS(selectApi 가 Platform.OS 로 넘김, iOS 준비 N3). 통합 테스트(node)는 기본 android
/** 서버 삭제 뒤 기기 정리 하나당 시간 제한(ms, #208 리뷰 H1) */
export const CLEANUP_MS = 3000;
/** 계정 지우기 RPC 시간 제한(ms, #208) — 넘기면 요청을 끊는다 */
export const DELETE_RPC_TIMEOUT_MS = 30000;

export function createRealApi(sb: SupabaseClient, social?: SocialAuth, platform: PushPlatform | null = 'android'): RealApi {
  const socialAuth = (): SocialAuth => social ?? require('./socialAuth').nativeSocialAuth;
  // 어르신 기기: 세션이 없으면 익명 로그인한다. 세션을 "못 읽은" 것과 "없는" 것은 다르므로
  // 못 읽었으면(오프라인) 새 익명 사용자를 만들지 않는다.
  // 세션이 생기기 전에 난 이벤트(AC-05: 역할 고르기의 app_first_open). 서버는 세션 없는 log_event 를 auth_required 로 버리므로
  // 여기 잠깐 들고 있다가 세션이 생긴 뒤 첫 ensureSession·logEvent 때 먼저 보낸다. 앱을 새로 켜면 사라진다(app_first_open 1개만).
  // 로그아웃·계정 삭제 때 비운다(앞 사람의 역할 고르기가 다음 계정 세션으로 나가지 않게, PR #61 리뷰 L1).
  const waiting: {name: EventName; props: EventProps}[] = [];
  const flushWaiting = () => {
    for (const x of waiting.splice(0)) {
      Promise.resolve(sb.rpc('log_event', {p_name: x.name, p_props: x.props})).catch(() => {});
    }
  };
  let ensuring: Promise<void> | null = null;
  const ensureSession = () => {
    if (ensuring) {
      return ensuring;
    }
    ensuring = (async () => {
      const {data, error} = await sb.auth.getSession();
      if (error) fail('세션 확인', error);
      if (!data.session) {
        const {error: e} = await sb.auth.signInAnonymously();
        if (e) fail('익명 로그인', e);
      }
      flushWaiting();
    })().finally(() => {
      ensuring = null;
    });
    return ensuring;
  };
  // 스위치 경로(0061·0067): 서버가 five_steps_supported·four_steps_supported 를 둘 다 준 뒤에만 true. 스위치(fiveSteps)와 함께 켜져 있으면
  // record_session_step 모든 호출에 p_course_len 4 를 붙인다(이 한 곳 — 리뷰 L-a). 옛 서버(키 없음)면 새 인자를 보내지 않는다
  // (0061 전: 함수 없음 오류, 0067 전: invalid_course_len).
  let serverFive = false;
  const fiveOn = () => serverFive && isFeatureOn('fiveSteps');
  // 오늘 콘텐츠의 5단계 칸만 계약 파서로 읽어 덮어쓴다. 모양이 틀리면 5단계 칸 없이(앱은 3단계) — 3단계 화면을 막지 않는다
  const withFive = <T extends object>(base: T, raw: unknown): T & Partial<TodayFiveSteps> => {
    const five = parseTodayFiveSteps(raw);
    serverFive = !!five?.five_steps_supported && !!five?.four_steps_supported;
    if (!five || !serverFive) {
      const rest = {...base} as Record<string, unknown>;
      for (const k of TODAY_FIVE_STEP_KEYS) {
        delete rest[k];
      }
      return rest as T & Partial<TodayFiveSteps>;
    }
    return {...base, ...five};
  };
  // get_today_content(읽기 전용)·start_today(0024, 커서 전진 + 같은 객체 + advanced) 공용. 미연결이면 미리 보기.
  const loadToday = async (rpc: 'get_today_content' | 'start_today'): Promise<TodayContent | null> => {
    // 처음 설치한 기기는 세션이 없다. anon 은 RPC 권한이 없으므로 먼저 익명 로그인한다(서버 권한은 열지 않음).
    await ensureSession();
    const {data, error} = await sb.rpc(rpc);
    if (error) {
      // 프로필이 없는(연결이 풀린) 기기는 미연결 열람 모드로 코스만 보여 준다.
      // 서버는 프로필 없음도 parent_required 로 알려 주어 자녀와 구분되지 않는다. preview_content 가
      // 프로필 유무를 판정하므로(있으면 linked_use_get_today_content) 그 경우 원래 오류를 그대로 올린다.
      if (isRaised(error, 'parent_required') || isRaised(error, 'no_profile')) {
        const {data: pv, error: pe} = await sb.rpc('preview_content');
        if (pe) {
          if (isRaised(pe, 'linked_use_get_today_content')) fail(rpc, error);
          fail('preview_content', pe);
        }
        if (!pv) return null;
        return withFive(
          {
            day_index: pv.day_index,
            photo: pv.photo,
            question: pv.question,
            answered_choice: null,
            consented: false,
            completed_steps: [],
            streak: 0,
            linked: false,
          } as TodayContent,
          pv,
        );
      }
      fail(rpc, error);
    }
    return data ? withFive({...data, linked: true} as TodayContent, data) : null;
  };
  // 로그아웃 본문(signOut 이 감싸 푸시 로그아웃 상태를 끝낸다)
  const signOutNow = async (): Promise<void> => {
    waiting.length = 0; // 리뷰 L1
    // 푸시 토큰 해제가 먼저(0032: 로그아웃 뒤에는 auth.uid 가 없어 해제가 실패한다). 등록한 토큰이 없으면 부르지 않는다. 실패해도 로그아웃은 계속
    // 진행 중인 등록 기다림·늦은 등록 무시·해제 실패 시 기기 토큰 무효화는 lib/pushToken(#262 리뷰·QA-3 M1)
    await releasePushTokenOnSignOut(async token => {
      const {error} = await sb.rpc('unregister_push_token', {p_token: token});
      return !error;
    });
    // 소셜 SDK 세션 정리(실패해도 계속) → 이 기기 세션만 지운다(다른 기기 로그인은 그대로)
    try {
      const {data} = await sb.auth.getSession();
      const meta = data.session?.user.app_metadata ?? {};
      const list: string[] = Array.isArray(meta.providers) ? meta.providers : meta.provider ? [meta.provider] : [];
      const auth = socialAuth();
      if (list.includes('kakao')) {
        await auth.signOut('kakao');
      }
      if (list.includes('google')) {
        await auth.signOut('google');
      }
    } catch {
      // 무시
    }
    const {error} = await sb.auth.signOut({scope: 'local'});
    if (error) {
      // 리뷰 L5(리드 결정): 오프라인이면 supabase-js 가 세션을 남긴다 → 이 기기 저장 세션을 직접 지운다(서버 토큰은 만료로 정리)
      const removeLocal = (sb.auth as unknown as {_removeSession?: () => Promise<void>})._removeSession;
      if (!looksOffline(error) || !removeLocal) {
        fail('로그아웃', error);
      }
      await removeLocal.call(sb.auth);
    }
  };
  // 어르신 기기 차단을 API 에서도(보안 검토 #4): 익명 세션이 연결된 어르신이면 소셜·이메일 OTP 모두 막는다.
  // 프로필 없는 익명 세션(미연결 열람)이면 그 사용자를 돌려줘 실제 로그인 직전에 정리할 수 있게 한다.
  const checkAnonBeforeChildLogin = async (what: 'social_login' | 'send_email_code' | 'verify_email_code') => {
    const {data: cur, error: se} = await sb.auth.getSession();
    if (se) fail('세션 확인', se);
    const anon = cur.session?.user.is_anonymous ? cur.session.user : null;
    if (anon) {
      const {data: p, error: pe} = await sb.from('profiles').select('id').eq('user_id', anon.id).eq('role', 'parent').maybeSingle();
      if (pe) fail('프로필 조회', pe);
      if (p) {
        throw new ServerError(what, 'parent_device', what === 'social_login' ? 'SOCIAL' : 'EMAIL');
      }
    }
    return anon;
  };
  // 프로필 없는 익명 세션(미연결 열람)은 서버에서 정리하고 이 기기 세션도 지운 다음 교환·검증한다
  // (덮어쓰면 고아 익명 사용자가 서버에 남기 때문). 정리 실패는 로그인을 막지 않는다.
  const dropAnon = async (anon: {id: string} | null) => {
    if (!anon) {
      return;
    }
    await sb.rpc('discard_anonymous_session').then(
      () => undefined,
      () => undefined,
    );
    await sb.auth.signOut({scope: 'local'}).catch(() => undefined);
  };
  return {
    async signUpChild(email, password) {
      const {error} = await sb.auth.signUp({email, password});
      if (error) fail('가입', error);
    },
    async deleteScopePreview() {
      const {data, error} = await sb.rpc('delete_scope_preview');
      if (error) fail('delete_scope_preview', error);
      const r = parseDeleteScope(data); // 0049: 가족 연결 전 계정은 'none'
      if (!r) throw new ServerError('delete_scope_preview', 'contract_mismatch');
      return r;
    },
    async deleteMyAccount() {
      // clearPushToken 은 이 기기 저장소만 지운다(네트워크 없음)
      waiting.length = 0; // 리뷰 L1
      // #208 리드 지시: 화면만 풀면 요청은 남는다 → 요청 자체를 RPC_TIMEOUT_MS 에 끊는다(supabase-js abortSignal).
      //   끊으면 끊김(OfflineError) — 서버에서 끝났을 수도 있어 화면은 unsure(#156 분기·done_unsure)로 간다.
      //   앱 공통 시간 제한(lib/timedFetch, D-25)은 delete_my_account 를 이보다 긴 40초로 둔 안전망이라 이 개별 제한이 먼저 걸린다.
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), DELETE_RPC_TIMEOUT_MS);
      const q = sb.rpc('delete_my_account') as unknown as PromiseLike<{data: unknown; error: unknown}> & {abortSignal?: (s: AbortSignal) => PromiseLike<{data: unknown; error: unknown}>};
      let res: {data: unknown; error: unknown};
      try {
        res = await (typeof q.abortSignal === 'function' ? q.abortSignal(ctrl.signal) : q);
      } catch (e) {
        throw ctrl.signal.aborted ? new TimeoutError('delete_my_account 시간 초과(요청 끊음)') : e;
      } finally {
        clearTimeout(timer);
      }
      if (ctrl.signal.aborted) {
        throw new TimeoutError('delete_my_account 시간 초과(요청 끊음)');
      }
      const {data, error} = res as {data: {scope: DeleteScope}; error: never};
      if (error) fail('delete_my_account', error);
      await clearPushToken(); // 서버가 토큰 행을 함께 지웠다(0032). 이 기기 기억만 지운다
      await stopPushAutoInit(); // 동의한 계정이 없어졌다 — SDK 가 스스로 토큰을 갱신하지 않게(리드 결정 11-25)
      // 서버가 앱 데이터와 함께 본인 인증 계정(소셜 식별 정보 포함)까지 지웠다(0017). 이 기기의 정리만 남는다.
      // 소셜 SDK 세션: 연결된 방법 전체(providers, 자동 합쳐진 경우 포함)를 정리하고, 카카오는 연결 끊기(unlink, 기기 토큰 기준).
      // 기기 토큰이 없으면 unlink 는 조용히 실패한다 → 서버(Admin 키) unlink 는 설계만(TODO). 실패해도 다음 정리는 계속.
      // #208 리뷰 H1: 서버 삭제가 끝났으면 사용자는 결과 화면으로 가야 한다 — 기기 정리 하나하나에 짧은 시간 제한(CLEANUP_MS).
      //   응답하지 않는 SDK(반쯤 끊긴 연결)가 '지우는 중' 화면에 가두지 않게. 늦게 끝나는 정리는 그대로 두고(결과만 안 기다림) 넘어간다
      try {
        let list: string[] = [];
        await settleWithin(
          sb.auth.getSession().then(({data: s}) => {
            const meta = s.session?.user.app_metadata ?? {};
            list = Array.isArray(meta.providers) ? meta.providers : meta.provider ? [meta.provider] : [];
          }),
          CLEANUP_MS,
        );
        const auth = socialAuth();
        if (list.includes('kakao')) {
          await settleWithin(auth.unlinkKakao(), CLEANUP_MS);
          await settleWithin(auth.signOut('kakao'), CLEANUP_MS);
        }
        if (list.includes('google')) {
          await settleWithin(auth.signOut('google'), CLEANUP_MS);
        }
      } catch {
        // 무시(데이터는 이미 지워짐)
      }
      await settleWithin(sb.auth.signOut({scope: 'local'}), CLEANUP_MS); // 인증 계정이 이미 없으므로 서버 호출 없이 이 기기 세션만 지운다
      return {scope: data.scope};
    },
    async signInWithSocial(provider) {
      // 어르신 기기 차단을 API 에서도(보안 검토 #4): 익명 세션이 연결된 어르신이면 SDK 를 부르지 않는다.
      const anon = await checkAnonBeforeChildLogin('social_login');
      if (provider === 'kakao') {
        // nonce: 카카오에는 원문의 SHA-256 hex, Supabase 에는 원문(서버가 sha256(원문) 과 토큰 nonce 를 비교)
        let raw: string;
        try {
          raw = makeNonce();
        } catch {
          throw new ServerError('kakao_login', 'no_secure_random', 'SOCIAL'); // 화면: "로그인이 안 됐어요"
        }
        const r = await socialAuth().kakao(sha256Hex(raw));
        if (r === 'cancelled') {
          return 'cancelled';
        }
        await dropAnon(anon);
        const {error} = await sb.auth.signInWithIdToken({provider: 'kakao', token: r.idToken, nonce: raw});
        if (error) fail('kakao_id_token', error);
        return 'ok';
      }
      // 구글 공개판은 nonce 미지원: 토큰·요청 둘 다 nonce 없음(서버 검사 통과, Skip nonce checks 불필요)
      const r = await socialAuth().google();
      if (r === 'cancelled') {
        return 'cancelled';
      }
      await dropAnon(anon);
      const {error} = await sb.auth.signInWithIdToken({provider: 'google', token: r.idToken});
      if (error) fail('google_id_token', error);
      return 'ok';
    },
    async sendEmailCode(email) {
      // 어르신 기기 차단을 API 에서도(보안 검토 #4): 연결된 어르신이면 인증 메일을 보내지 않는다.
      // 미연결 익명 세션은 아직 검증 전(취소 가능)이라 여기서는 정리하지 않는다.
      await checkAnonBeforeChildLogin('send_email_code');
      const {error} = await sb.auth.signInWithOtp({email, options: {shouldCreateUser: true}});
      if (error) {
        if (error.status === 429 || error.code === 'over_email_send_rate_limit') {
          throw new ServerError('send_email_code', 'rate_limited', String(error.status ?? ''));
        }
        if (error.code === 'email_address_invalid' || error.code === 'validation_failed') {
          throw new ServerError('send_email_code', 'invalid_email', error.code);
        }
        fail('send_email_code', error);
      }
    },
    async verifyEmailCode(email, code) {
      // 어르신 기기 차단(보안 검토 #4) + 미연결 익명 세션 정리: verifyOtp 가 세션을 덮어쓰기 전에 고아 익명 계정을 지운다.
      const anon = await checkAnonBeforeChildLogin('verify_email_code');
      await dropAnon(anon);
      const {error} = await sb.auth.verifyOtp({email, token: code, type: 'email'});
      if (error) {
        if (error.code === 'otp_expired' || error.status === 403) {
          throw new ServerError('verify_email_code', 'otp_expired', error.code);
        }
        fail('verify_email_code', error);
      }
    },
    async getChildState(): Promise<ChildState> {
      const {data, error} = await sb.rpc('child_summary');
      if (error) {
        if (isRaised(error, 'child_required')) return {kind: 'no_family'}; // 자녀 프로필(가족)이 아직 없음
        fail('child_summary', error);
      }
      const linked = (data.parents ?? []).length > 0;
      let code: {code: string; expiresAt: string} | null = null;
      let hadExpired = false;
      if (!linked) {
        // 아직 쓰지 않은 가입 번호(재연결 번호 제외) 중 가장 늦게 끝나는 것 1개
        const {data: row, error: ce} = await sb
          .from('invite_codes')
          .select('code, expires_at')
          .is('used_at', null)
          .is('target_profile_id', null)
          .gt('expires_at', new Date().toISOString())
          .order('expires_at', {ascending: false})
          .limit(1)
          .maybeSingle();
        if (ce) fail('invite_codes', ce);
        code = row ? {code: row.code, expiresAt: row.expires_at} : null;
        if (!code) {
          // 살아 있는 번호가 없으면: 쓰지 않은 지난 가입 번호(만료·새 번호로 무효화)가 있었는지
          const {count, error: pe} = await sb
            .from('invite_codes')
            .select('id', {count: 'exact', head: true})
            .is('used_at', null)
            .is('target_profile_id', null);
          if (pe) fail('invite_codes', pe);
          hadExpired = (count ?? 0) > 0;
        }
      }
      return {kind: 'family', parentTitle: data.parent_title ?? '부모님', linked, code, hadExpired};
    },
    async whoAmI() {
      const {data, error} = await sb.auth.getSession();
      if (error) fail('세션 확인', error);
      const user = data.session?.user;
      if (!user) return 'none';
      if (!user.is_anonymous) return 'child';
      const {data: p, error: pe} = await sb.from('profiles').select('id').eq('user_id', user.id).eq('role', 'parent').maybeSingle();
      if (pe) fail('프로필 조회', pe);
      return p ? 'parent' : 'none';
    },
    async createFamily(): Promise<CreateFamilyResult> {
      const {data, error} = await sb.rpc('create_family');
      if (error) fail('create_family', error);
      return data as CreateFamilyResult;
    },
    async issueInviteCode(target) {
      const {data, error} = await sb.rpc('issue_invite_code', {p_target: target ?? null});
      if (error) fail('issue_invite_code', error);
      return data as string;
    },
    async redeemInviteCode(code): Promise<RedeemResult> {
      await ensureSession();
      const {data, error} = await sb.rpc('redeem_invite_code', {p_code: code});
      if (error) fail('redeem_invite_code', error);
      return data as RedeemResult;
    },
    async parentFamilyList() {
      const {data, error} = await sb.rpc('parent_family_list');
      if (error) fail('parent_family_list', error);
      const r = parseParentFamily(data);
      if (!r) throw new ServerError('parent_family_list', 'contract_mismatch');
      return r;
    },
    async peekInviteCode(code): Promise<PeekResult> {
      await ensureSession();
      const {data, error} = await sb.rpc('peek_invite_code', {p_code: code});
      if (error) fail('peek_invite_code', error);
      const r = parsePeekResult(data); // 계약 밖이면 일반 서버 오류(리뷰 M3)
      if (!r) throw new ServerError('peek_invite_code', 'contract_mismatch');
      return r;
    },
    async giveConsent(version) {
      const {error} = await sb.rpc('give_consent', {p_version: version});
      if (error) fail('give_consent', error);
    },
    async getWeekStamps() {
      const {data, error} = await sb.rpc('my_week_stamps');
      if (error) fail('my_week_stamps', error);
      return {weekStart: data.week_start, doneDates: data.done_dates ?? []};
    },
    getTodayContent: () => loadToday('get_today_content'),
    startToday: () => loadToday('start_today'),
    async parentHistory(days = 30) {
      const {data, error} = await sb.rpc('parent_history', {p_days: clampDays(days)});
      if (error) fail('parent_history', error);
      const r = parseParentHistory(data);
      if (!r) throw new ServerError('parent_history', 'contract_mismatch');
      return r;
    },
    async logEvent(name, props = {}) {
      // 세션 전에는 익명 사용자를 만들지 않는다(자녀는 곧 카카오 등으로 로그인한다). 들고 있다가 세션이 생기면 보낸다
      const {data: cur} = await sb.auth.getSession();
      if (!cur?.session) {
        // 보관은 app_first_open 만(PR #61 리뷰 L1): 다른 이벤트는 세션이 있어야 생기는 행동이라 세션 없음 = 버림이 맞다
        if (name === 'app_first_open' && waiting.length < 1) {
          waiting.push({name, props});
        }
        return {ok: false, reason: 'no_user'};
      }
      flushWaiting();
      const {data, error} = await sb.rpc('log_event', {p_name: name, p_props: props});
      if (error) fail('log_event', error);
      const r = parseLogEventResult(data);
      if (!r) throw new ServerError('log_event', 'contract_mismatch');
      return r;
    },
    async saveAnswer({questionId, choice}) {
      const {error} = await sb.rpc('save_answer', {p_question: questionId, p_choice: choice});
      if (error) fail('save_answer', error);
    },
    async recordSessionStep(step: StepName | 'stop_here', durationSec: number, opts?: {skipped?: boolean}): Promise<RecordStepResult> {
      // 3단계(스위치 꺼짐·옛 서버): 옛 2인자 그대로. 스위치 경로(4단계): 모든 호출에 p_skipped·p_course_len 4(0067)
      const args = fiveOn()
        ? {p_step: step, p_duration: durationSec, p_skipped: !!opts?.skipped, p_course_len: FOUR_STEP_COURSE_LEN}
        : {p_step: step, p_duration: durationSec};
      const {data, error} = await sb.rpc('record_session_step', args);
      if (error) fail('record_session_step', error);
      return {completed: !!data.completed, streak: Number(data.streak ?? 0), steps: data.steps};
    },
    // 5단계 ② save_recall·⑤ save_pass_on(0061). 거절은 값({ok:false, reason}), 역할·끊김은 예외
    async saveRecall(dayIndex, slot) {
      const {data, error} = await sb.rpc('save_recall', {p_day_index: dayIndex, p_slot: slot});
      if (error) fail('save_recall', error);
      const r = parseSaveRecallResult(data);
      if (!r) throw new ServerError('save_recall', 'contract_mismatch');
      return r;
    },
    async savePassOn(dayIndex, key) {
      const {data, error} = await sb.rpc('save_pass_on', {p_day_index: dayIndex, p_key: key});
      if (error) fail('save_pass_on', error);
      const r = parseSavePassOnResult(data);
      if (!r) throw new ServerError('save_pass_on', 'contract_mismatch');
      return r;
    },
    async fetchChildSummary(): Promise<ChildSummary> {
      const {data, error} = await sb.rpc('child_summary');
      if (error) fail('child_summary', error);
      return parseChildSummary(data);
    },
    // 어르신 P13 '가족에게 이렇게 보여요'(0050): 자녀 child_summary·child_answer_history 와 같은 내부 함수로 계산한 본인 항목 1개.
    // 자녀 화면과 같은 파서(parseChildSummary·parseChildHistory)를 그대로 쓴다(PR #11 리뷰 M1)
    async parentPreviewChildView() {
      const {data, error} = await sb.rpc('parent_preview_child_view');
      if (error) fail('parent_preview_child_view', error);
      return {summary: parseChildSummary(data?.summary ?? {}), history: parseChildHistory(data?.history ?? {})};
    },
    async setParentTitle(title) {
      const {data, error} = await sb.rpc('set_parent_title', {p_title: title});
      if (error) fail('set_parent_title', error);
      return data.ok ? {ok: true} : {ok: false, reason: data.reason === 'duplicate_title' ? 'duplicate_title' : 'invalid_title'};
    },
    async setParentTitleFor(parentId, title) {
      const {data, error} = await sb.rpc('set_parent_title_for', {p_parent: parentId, p_title: title});
      if (error) fail('set_parent_title_for', error);
      const reason = data.reason === 'invalid_target' || data.reason === 'duplicate_title' ? data.reason : 'invalid_title';
      return data.ok ? {ok: true} : {ok: false, reason};
    },
    // TODO(계약 검증기): ARCHITECTURE §5 contracts 런타임 검증이 생기면 아래 세 매핑을 그 검증기로 통과시킨다
    async fetchAnswerHistory(): Promise<ParentHistory[]> {
      const {data, error} = await sb.rpc('child_answer_history');
      if (error) fail('child_answer_history', error);
      return parseChildHistory(data);
    },
    async sendCheer(parentId, key, requestId): Promise<SendCheerResult> {
      const {data, error} = await sb.rpc('send_cheer', {p_parent: parentId, p_key: key, p_request_id: requestId ?? null});
      if (error) fail('send_cheer', error);
      return data.ok ? {ok: true, cheerId: data.cheer_id} : {ok: false, reason: data.reason};
    },
    async getLoginMethod(): Promise<LoginMethod | null> {
      const {data, error} = await sb.auth.getSession();
      if (error) fail('세션 확인', error);
      const p = data.session?.user.app_metadata?.provider;
      return p === 'kakao' || p === 'google' || p === 'email' ? p : null;
    },
    async accountTag() {
      const {data} = await sb.auth.getSession();
      const id = data.session?.user.id;
      return id ? sha256Hex(id).slice(0, 16) : null;
    },
    async signOut() {
      try {
        await signOutNow();
      } finally {
        endPushSignOut(); // 세션을 지운 뒤(또는 실패) 푸시 등록을 다시 받는다(#262 QA-1 L2)
      }
    },
    async withdrawConsent() {
      const {error} = await sb.rpc('withdraw_consent');
      if (error) fail('withdraw_consent', error);
    },
    // 0020 응원(계약: api/contract/cheers.ts, 통합 테스트 __integration__/cheers.test.ts)
    async getMyCheers() {
      const {data, error} = await sb.rpc('get_my_cheers');
      if (error) fail('get_my_cheers', error);
      const parsed = parseMyCheers(data);
      if (!parsed) throw new ServerError('get_my_cheers', 'contract_mismatch');
      return parsed;
    },
    async markCheersRead(ids) {
      const {data, error} = await sb.rpc('mark_cheers_read', {p_ids: ids});
      if (error) fail('mark_cheers_read', error);
      const n = parseMarkCheersRead(data);
      if (n === null) throw new ServerError('mark_cheers_read', 'contract_mismatch');
      return n;
    },
    // 0032·0036·0037 푸시(계약 api/contract/push.ts)
    async registerPushToken(token) {
      if (!platform) {
        return {ok: false, reason: 'invalid_platform'}; // 서버가 받지 않는 OS(web 등)는 부르지 않는다
      }
      const {data, error} = await sb.rpc('register_push_token', {p_token: token, p_platform: platform});
      if (error) fail('register_push_token', error);
      const r = parseRegisterPushToken(data);
      if (!r) throw new ServerError('register_push_token', 'contract_mismatch');
      return r;
    },
    async setPushEnabled(enabled) {
      const {data, error} = await sb.rpc('set_push_enabled', {p_enabled: enabled});
      if (error) fail('set_push_enabled', error);
      const r = parseSetPushEnabled(data);
      if (!r) throw new ServerError('set_push_enabled', 'contract_mismatch');
      return r;
    },
    async myPushSettings() {
      const {data, error} = await sb.rpc('my_push_settings');
      if (error) fail('my_push_settings', error);
      const r = parseMyPushSettings(data);
      if (!r) throw new ServerError('my_push_settings', 'contract_mismatch');
      return r;
    },
    async recordTermsAgreement(termsVersion, privacyVersion) {
      const {data, error} = await sb.rpc('record_terms_agreement', {p_terms_version: termsVersion, p_privacy_version: privacyVersion});
      if (error) fail('record_terms_agreement', error);
      const r = parseRecordTerms(data);
      if (!r) throw new ServerError('record_terms_agreement', 'contract_mismatch');
      return r;
    },
    async myTermsStatus() {
      const {data, error} = await sb.rpc('my_terms_status');
      if (error) fail('my_terms_status', error);
      const r = parseMyTermsStatus(data);
      if (!r) throw new ServerError('my_terms_status', 'contract_mismatch');
      return r;
    },
    // 0073 가족 편지·어르신 음성 답장(계약 api/contract/familyLetters.ts, 표 직접 접근 0건 — RPC 전용, 스위치 OFF 시 네트워크 호출 0)
    async sendFamilyLetter(input) {
      if (!isFeatureOn('voicePhotoLetters')) {
        return {ok: false, reason: 'feature_disabled'};
      }
      if (input.photoPath && mimeTypeForFamilyMediaPath(input.photoPath) !== FAMILY_PHOTO_MIME) {
        return {ok: false, reason: 'invalid_media_path'};
      }
      if (input.voicePath && mimeTypeForFamilyMediaPath(input.voicePath) !== FAMILY_VOICE_MIME) {
        return {ok: false, reason: 'invalid_media_path'};
      }
      const {data, error} = await sb.rpc('send_family_letter', {
        p_parent: input.parentId,
        p_key: input.messageKey,
        p_photo_path: input.photoPath ?? null,
        p_voice_path: input.voicePath ?? null,
        p_duration_ms: input.voiceDurationMs ?? null,
        p_request_id: input.requestId ?? null,
      });
      if (error) fail('send_family_letter', error);
      const r = parseSendFamilyLetterResult(data);
      if (!r) throw new ServerError('send_family_letter', 'contract_mismatch');
      return r;
    },
    async getParentLatestLetter() {
      if (!isFeatureOn('voicePhotoLetters')) {
        return {unreadCount: 0, letter: null};
      }
      const {data, error} = await sb.rpc('get_parent_latest_letter');
      if (error) fail('get_parent_latest_letter', error);
      const r = parseParentLatestLetter(data);
      if (!r) throw new ServerError('get_parent_latest_letter', 'contract_mismatch');
      return r;
    },
    async markFamilyLettersRead(ids) {
      if (!isFeatureOn('voicePhotoLetters')) {
        return 0;
      }
      const {data, error} = await sb.rpc('mark_family_letters_read', {p_ids: ids});
      if (error) fail('mark_family_letters_read', error);
      const n = parseMarkFamilyLettersRead(data);
      if (n === null) throw new ServerError('mark_family_letters_read', 'contract_mismatch');
      return n;
    },
    async saveParentVoiceReply(input) {
      if (!isFeatureOn('voicePhotoLetters')) {
        return {ok: false, reason: 'feature_disabled'};
      }
      if (mimeTypeForFamilyMediaPath(input.voicePath) !== FAMILY_VOICE_MIME) {
        return {ok: false, reason: 'invalid_media_path'};
      }
      const {data, error} = await sb.rpc('save_parent_voice_reply', {
        p_voice_path: input.voicePath,
        p_duration_ms: input.durationMs,
        p_request_id: input.requestId ?? null,
      });
      if (error) fail('save_parent_voice_reply', error);
      const r = parseSaveParentVoiceReplyResult(data);
      if (!r) throw new ServerError('save_parent_voice_reply', 'contract_mismatch');
      return r;
    },
    async getChildVoiceReplies(days) {
      if (!isFeatureOn('voicePhotoLetters')) {
        return [];
      }
      const {data, error} = await sb.rpc('get_child_voice_replies', {
        p_days: clampVoiceReplyDays(days),
      });
      if (error) fail('get_child_voice_replies', error);
      const r = parseChildVoiceReplies(data);
      if (!r) throw new ServerError('get_child_voice_replies', 'contract_mismatch');
      return r;
    },
    async uploadFamilyMedia(input) {
      if (!isFeatureOn('voicePhotoLetters')) {
        throw new ServerError('upload_family_media', 'feature_disabled');
      }
      if (!isFamilyMediaMime(input.mimeType) || !isMediaSizeOk(input.sizeBytes) || !input.localUri.trim()) {
        throw new ServerError('upload_family_media', 'invalid_media_path');
      }
      const {data: sess, error: sessErr} = await sb.auth.getSession();
      if (sessErr) fail('upload_family_media', sessErr);
      const uid = sess.session?.user?.id;
      if (!uid) {
        throw new ServerError('upload_family_media', 'auth_required');
      }
      const {data: prof, error: profErr} = await sb
        .from('profiles')
        .select('id, family_id')
        .eq('user_id', uid)
        .maybeSingle();
      if (profErr) fail('upload_family_media', profErr);
      if (!prof || !isUuid(prof.id) || !isUuid(prof.family_id)) {
        throw new ServerError('upload_family_media', 'profile_required');
      }
      const objectId = input.objectId && isUuid(input.objectId) ? input.objectId : uuidV4();
      const ext = input.mimeType === FAMILY_PHOTO_MIME ? 'jpg' : 'm4a';
      const path = `${prof.family_id}/${prof.id}/${objectId}.${ext}`;
      let body: ArrayBuffer;
      try {
        const resp = await fetch(input.localUri);
        if (!resp.ok) {
          throw new ServerError('upload_family_media', 'invalid_media_path', undefined, 404);
        }
        body = await resp.arrayBuffer();
      } catch (err) {
        if (err instanceof ServerError) {
          throw err;
        }
        // M-2: 로컬 임시 파일 유실·읽기 실패는 재시도로 복구 불가 → 영구 실패(invalid_media_path)로 정규화
        throw new ServerError('upload_family_media', 'invalid_media_path');
      }
      if (!isMediaSizeOk(body.byteLength)) {
        throw new ServerError('upload_family_media', 'invalid_media_size', undefined, 413);
      }
      const {error: upErr} = await sb.storage.from(FAMILY_MEDIA_BUCKET).upload(path, body, {
        contentType: input.mimeType,
        upsert: false,
      });
      if (upErr) {
        const rawStatus =
          (upErr as {statusCode?: string | number; status?: number}).statusCode ??
          (upErr as {status?: number}).status;
        const httpStatus =
          typeof rawStatus === 'number'
            ? rawStatus
            : typeof rawStatus === 'string' && /^\d+$/.test(rawStatus)
              ? Number(rawStatus)
              : undefined;
        const alreadyExists = httpStatus === 409 || /already exists|duplicate/i.test(upErr.message ?? '');
        if (!alreadyExists) {
          // M-2: Storage 4xx(408·429 제외)는 HTTP status 와 도메인 영구 사유를 보존해 mediaOutbox 가 permanent 로 판정하게 한다
          if (httpStatus !== undefined && httpStatus >= 400 && httpStatus < 500 && httpStatus !== 408 && httpStatus !== 429) {
            const msg = upErr.message ?? '';
            const permanentReason =
              httpStatus === 413
                ? 'invalid_media_size'
                : httpStatus === 403 && /consent/i.test(msg)
                  ? 'consent_required'
                  : 'invalid_media_path';
            throw new ServerError('upload_family_media', permanentReason, undefined, httpStatus);
          }
          if (httpStatus !== undefined && (httpStatus === 408 || httpStatus === 429 || httpStatus >= 500)) {
            throw new ServerError('upload_family_media', upErr.message ?? 'storage_retry', undefined, httpStatus);
          }
          fail('upload_family_media', upErr as SbError);
        }
      }
      return {path};
    },
    async getFamilyMediaUrl(path) {
      if (!isFeatureOn('voicePhotoLetters')) {
        return null;
      }
      if (!isFamilyPhotoPath(path) && !isFamilyVoicePath(path)) {
        return null;
      }
      const {data, error} = await sb.storage.from(FAMILY_MEDIA_BUCKET).createSignedUrl(path, 3600);
      if (error || !data?.signedUrl) {
        return null;
      }
      return data.signedUrl;
    },
  };
}
