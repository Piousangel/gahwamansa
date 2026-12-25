import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Keyboard, StyleSheet, View} from 'react-native';
import {CommonActions, useNavigation} from '@react-navigation/native';
import {useSession} from '../../app/session';
import {useBackAction, useBackDestination} from '../../app/BackBar';
import {Dialog, DsScreen, Field, Heading, StateView, Text, type ButtonHandle} from '../../ui/ds';
import type {ScreenScroll} from '../../ui/Screen';
import {ds} from '../../ui/ds/roles';
import {appCopy, copy, withTitle, Message} from '../../copy/copy';
import {isServerError, TimeoutError, type DeleteScope} from '../types';
import {clearAccountKeys} from '../../lib/accountStore';
import {clearMediaOutbox} from '../../lib/mediaOutbox';
import {defaultStore} from '../../lib/kvStore';
import {errorMessage} from '../course/useFinishStep';
import {useBusyLatch} from '../../ui/useBusyLatch';
import {prefs} from '../../lib/prefs';
import {contactMail, openContactMail} from './contactMail';
import {settleWithin, withTimeout} from '../../lib/timeout';
import {announce} from '../../ui/a11y';

/** 지우기 화면 안전망 시간 제한(#208 리뷰 H1). 요청 자체는 realApi 가 30초에 끊는다(DELETE_RPC_TIMEOUT_MS, abortSignal).
 *  화면은 그 30초 + 서버 삭제 뒤 기기 정리(하나당 3초 × 최대 5) + 여유를 기다린 뒤에도 답이 없으면 끊김으로 본다 — 다시 하기, 뒤 문구는 #156 분기(unsure).
 *  앱 전체 공통 시간 제한은 서버 멱등성 점검 뒤 L4 가 넣는다 — 그때 이 안전망과 겹치지 않게 맞출 것 */
export const DELETE_TIMEOUT_MS = 50000;
/** 지우기 전 확인(사전 조회·계정 표)도 화면을 오래 붙잡지 않게 */
const PREP_TIMEOUT_MS = 5000;
/** D-06: 자판이 열린 뒤 글자 칸을 다시 맞추는 때(ms). 자판 이벤트 직후에는 본문 창 크기가 아직 옛 값일 수 있다(에뮬레이터 실측 150ms 194dp → 450ms 170dp, 차이 24는 처음 나온 띠 — 띠 자리는 이제 showRange 가 미리 뺀다). 기기마다 배치가 늦을 수 있어 세 번 맞춘다(이미 보이면 움직이지 않음) */
const TYPE_KEEP_MS = [150, 450, 900] as const;
/** 자판이 열린 직후·칸을 탭한 직후 본문 영역이 바뀌었을 때, 또는 자판이 열린 채 칸을 탭했을 때 맞추는 때(ms): 배치가 끝난 뒤, 띠가 새로 나온 뒤 */
const TYPE_REFIT_MS = [50, 300] as const;
/** 자판이 열리거나 칸을 탭한 뒤 이만큼은 본문 영역 변화를 따라 맞춘다(느린 기기의 늦은 배치). 그 뒤의 영역 변화(위 글을 읽는 중)에는 움직이지 않는다 */
const TYPE_FOLLOW_MS = 2000;

type Props = {role: 'parent' | 'child'};

// 계정 지우기(어르신 P9·자녀 C8 공용). v4(시안 없음, 토큰 효과만): 배치는 그대로, 부품만 ui/ds.
// 단계: 어르신 = 이 화면(1단계) → 확인 상자 '정말 모두 지울까요? / 되돌릴 수 없어요'(2단계, DECISIONS 153·감사 H1, 상자는 ui/Dialog 그대로 — ds 에 Dialog 없음).
//       자녀 = 계정 지우기 → (마지막 자녀면 '지우기' 입력) → 계정 지우기.
// Dock: 주 = 안전한 '안 지울래요'(#134 닫기 말 — 질문의 거절), 보조 = 위험 외곽선(ds Button danger). 실패하면 본문 맨 위에 위험 상자 + 보조가 '다시 하기'.
// 측정: account_deleted 는 서버(삭제 RPC)가 기록한다 — 이 화면은 api.deleteMyAccount 만 부른다(바꾸지 않음).
// audience: 자녀는 자녀 스택 루트, 어르신은 기본(elder).
export function DeleteAccountScreen({role}: Props) {
  const navigation = useNavigation();
  const backTo = useBackDestination();
  const {api, clear} = useSession();
  const [stage, setStage] = useState<1 | 2>(1);
  const [typed, setTyped] = useState('');
  const {busy, begin: beginBusy, end: endBusy} = useBusyLatch(); // 같은 틱 두 번 누름도 막는다(AP-14)
  // #198 리뷰 M: 지우는 중에는 떠날 수 없다 — 떠나도 요청은 계속 돌아 계정이 지워지므로, '취소한 줄 알았는데 지워짐'을 막는다.
  //   하드웨어 뒤로는 삼키고(BackHandler), 스와이프 뒤로(iOS)는 끄고, 뒤로 링크는 눌러도 무시, '안 지울래요'는 비활성.
  //   usePreventRemove 는 쓰지 않는다 — 지운 뒤 DeleteDone 으로 가는 reset 까지 막는다
  useBackAction(busy ? noop : undefined);
  useEffect(() => {
    navigation.setOptions({gestureEnabled: !busy});
  }, [navigation, busy]);
  const leave = () => {
    if (busy) {
      return;
    }
    // #198 리뷰 L: 스택 아래 화면이 없으면(지금 경로에는 없음 — 늘 설정·연결된 가족에서 push) 설정으로
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.dispatch(CommonActions.navigate({name: 'Settings'}));
    }
  };
  const [failed, setFailed] = useState<Message | null>(null);
  const [confirm2, setConfirm2] = useState(false); // 어르신 2단계 확인 상자
  const yesRef = useRef<ButtonHandle>(null);
  const child = role === 'child';
  const dp = copy.delete.parent;
  const dc = copy.delete.child;
  const so = copy.delete.signed_out;
  const sop = copy.delete.signed_out_parent;
  const tm = copy.delete.timeout;
  const dl = copy.delete.deleting; // 지우는 동안 위험 버튼 글자(진행 표시, #206 후속)

  // 삭제 범위 사전 조회. 실패하면 가장 강한 경고(family)로 대체한다(보수적).
  const [scope, setScope] = useState<DeleteScope | null>(null);
  const [title, setTitle] = useState('부모님');
  // 사전 조회의 실제 결과(실패면 null). 위 scope 는 화면 경고용이라 실패하면 'family'(가장 강한 경고)로 채우지만,
  //   지운 뒤 문구 판단(어르신 none)에는 '모름'을 '가족 기록 있음'으로 읽으면 안 된다(#156 리뷰 1·2 H)
  const previewScope = useRef<DeleteScope | null>(null);
  useEffect(() => {
    let alive = true;
    const loadTitle = () => {
      if (child) {
        api
          .fetchChildSummary()
          .then(x => alive && setTitle(x.parentTitle))
          .catch(() => {});
      }
    };
    api
      .deleteScopePreview()
      .then(r => {
        if (!alive) {
          return;
        }
        setScope(r.scope);
        previewScope.current = r.scope;
        // 호칭은 가족이 있을 때만 쓴다(0049 'none' = 가족 연결 전이면 묻지 않는다, PR1 리뷰 M2)
        if (r.scope !== 'none') {
          loadTitle();
        }
      })
      .catch(() => {
        if (alive) {
          setScope('family'); // 범위를 모르면 가장 강한 경고
          loadTitle();
        }
      });
    return () => {
      alive = false;
    };
  }, [api, child]);
  // 자녀에게 'parent' 범위는 오지 않아야 한다 — 오면 모르는 범위로 보고 조회 실패처럼 가장 강한 경고·글자 확인(12-17 리뷰)
  const strong = child && (scope === 'family' || scope === 'parent');

  // 서버에서 지워졌는데 응답만 끊긴 경우는 세션이 남아 있어, 다시 하기에 0049 가 {scope:'none'} 성공을 준다(따로 처리할 것 없음).
  // 'no_profile'(0049: auth.uid() 없음 = 로그인 정보가 없음)은 지우지 못한 것 — '지웠어요'로 보이면 거짓 안내(#146 리뷰 H1).
  // 그래서 언제든 별도 안내('로그인이 풀려 지워지지 않았어요') + 다시 로그인 경로. 지운 뒤 화면 문구는 서버가 돌려준 scope 만 쓴다.
  const [signedOut, setSignedOut] = useState(false);
  const scrollRef = useRef<ScreenScroll>(null);
  // L4: 실패 상자는 본문 맨 위라, 나타나면 본문을 맨 위로(아래로 스크롤한 채 '다시 하기'를 눌러도 보이게)
  useEffect(() => {
    if (failed) {
      scrollRef.current?.showRange(0, 1);
    }
  }, [failed]);
  // D-06(12-17 에뮬레이터 360×780 100%): 자판이 열리면 안드로이드는 커서 줄만 보이게 맞춰, 마지막 자녀 '지우기' 글자 칸 아래가 '더 있음' 띠 뒤로 갔다.
  //   이 화면의 입력은 그 칸 하나라, 자판이 열리면 칸 아래 끝이 띠 위(간격 12)에 오게 맞춘다. 칸 위치는 본문 스크롤 내용 기준(직접 자식).
  //   범위를 라벨까지 넣지 않는다: 200%에서는 라벨 두 줄 + 칸이 창보다 커서 showRange 가 위쪽(라벨)에 맞춰 칸 아래가 잘렸다(에뮬레이터 실측) — 입력 칸이 먼저
  //   자판 이벤트 뒤 시간만 믿지 않는다(리뷰 medium r1·r2): 띠를 그린 적 없을 때의 띠 자리는 showRange 가 미리 빼고(ui/Screen),
  //   자판이 열린 직후·칸을 탭한 직후(TYPE_FOLLOW_MS)의 본문 영역 변화는 따라 맞추고, 자판이 열린 채 칸을 다시 탭하면 맞춘다.
  //   끌어 스크롤하거나 한참 뒤 영역이 바뀌면 움직이지 않는다(사용자가 위 경고를 읽는 중). 두 일정은 서로 지우지 않는다
  const typeBox = useRef<{bottom: number} | null>(null);
  const typing = stage === 2 && strong;
  const kbOpen = useRef(false);
  const followUntil = useRef(0);
  const keepTimers = useRef<ReturnType<typeof setTimeout>[]>([]); // 자판 열림 일정
  const refitTimers = useRef<ReturnType<typeof setTimeout>[]>([]); // 영역 변화·탭 일정
  const schedule = useCallback((slot: ReturnType<typeof setTimeout>[], delays: readonly number[]) => {
    slot.splice(0).forEach(clearTimeout);
    for (const ms of delays) {
      slot.push(
        setTimeout(() => {
          const b = typeBox.current;
          if (b) {
            scrollRef.current?.showRange(b.bottom - 1, b.bottom);
          }
        }, ms),
      );
    }
  }, []);
  useEffect(() => {
    if (!typing) {
      return;
    }
    const keep = keepTimers.current;
    const refit = refitTimers.current;
    kbOpen.current = Keyboard.isVisible?.() ?? false;
    const show = Keyboard.addListener('keyboardDidShow', () => {
      // 자판이 열린 채 높이만 바뀌어도(한영 전환·추천 줄) 안드로이드는 다시 알린다 — 닫힘 → 열림일 때만 맞춘다(리뷰 high 2).
      //   열린 직후 높이가 자리 잡는 중(따라 맞추는 창 안)이면 영역 변화 계기가 따라간다
      if (kbOpen.current) {
        return;
      }
      kbOpen.current = true;
      followUntil.current = Date.now() + TYPE_FOLLOW_MS;
      schedule(keep, TYPE_KEEP_MS);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      kbOpen.current = false;
      followUntil.current = 0;
    });
    return () => {
      show.remove();
      hide.remove();
      keep.splice(0).forEach(clearTimeout);
      refit.splice(0).forEach(clearTimeout);
    };
  }, [typing, schedule]);
  const onTypeViewport = () => {
    if (kbOpen.current && Date.now() < followUntil.current) {
      schedule(refitTimers.current, TYPE_REFIT_MS);
    }
  };
  const onTypeTap = () => {
    if (kbOpen.current) {
      followUntil.current = Date.now() + TYPE_FOLLOW_MS;
      schedule(refitTimers.current, TYPE_REFIT_MS);
    }
  };
  // 앞선 시도가 응답 없이 실패했다(서버에서는 지워졌을 수 있음) — 그 뒤의 scope none 은 '이미 지워진 뒤'일 수 있다
  const unsure = useRef(false);
  const succeeded = useRef<DeleteScope | null>(null); // 앞선 지우기 요청이 늦게라도 성공한 결과(있으면 지운 것)
  const [timedOutUi, setTimedOutUi] = useState(false);
  const attempts = useRef(0); // 지우기 시도 번호(늦게 온 성공이 지금 시도 것인지)
  const timedOut = useRef(0); // 시간 초과로 끝낸 시도 번호
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const done = (s: DeleteScope) => {
    clear();
    prefs().resetFirstGreeting(); // 같은 기기에서 다시 연결하는 계정은 해님 첫 인사를 다시 받는다(리뷰 l2 L3)
    // 법률 확인(11-20): 어르신 scope none = 다시 설치한 새 익명 계정(프로필 없음)만 지워졌다 — 옛 기록은 남으므로 '모두 지웠어요'가 아니라 사실 + 문의.
    //   단, 앞선 시도가 응답만 끊긴 뒤의 none 은 첫 시도에서 이미 지운 것일 수 있다(#146 H1) — 그때만 '모두 지웠어요'
    //   그 예외는 사전 조회가 실제로 가족 기록 있음(parent·family)을 돌려줬을 때만 — 조회를 모르면(실패) 단정하지 않고 done_unsure(문의 안내)
    //   나눔(라이터 #177): 사전 조회 none 또는 앞선 끊김 없음 → done_none / 조회 모름 + 앞선 끊김 → done_unsure / 조회 parent·family + 앞선 끊김 → '모두 지웠어요'
    const p = previewScope.current;
    const had = p === 'parent' || p === 'family';
    const noneKind: 'none' | 'unsure' | undefined =
      child || s !== 'none' ? undefined : !unsure.current || p === 'none' ? 'none' : p === null ? 'unsure' : had ? undefined : 'unsure';
    navigation.dispatch(CommonActions.reset({index: 0, routes: [{name: 'DeleteDone', params: {scope: s, role, title, noneKind}}]}));
  };

  const run = async () => {
    if (!beginBusy()) {
      return;
    }
    setFailed(null);
    setSignedOut(false);
    setTimedOutUi(false);
    // #208 리뷰 L: 버튼 글자가 바뀐 것을 화면 읽기에도 한 번. 자녀만 — 어르신은 확인 상자가 닫히며 초점이 이 버튼으로 돌아와 같은 말을 이미 듣는다
    if (child) {
      announce(dl);
    }
    const attempt = ++attempts.current;
    // 어르신: 사전 조회가 실패했으면 지우기 전에 한 번 더 묻는다(지운 뒤 문구를 사실로 고르려고, #156 리뷰 H). 또 실패하면 모름 그대로.
    //   앞선 시도가 끊긴 뒤에는 묻지 않는다 — 그 시도가 서버에서 이미 지웠으면 'none'이 와 '가족 기록 없었음'으로 잘못 읽힌다(재확인 M). 모름 = done_unsure
    if (!child && previewScope.current === null && !unsure.current) {
      await settleWithin(
        api.deleteScopePreview().then(r => {
          previewScope.current = r.scope;
          setScope(r.scope);
        }),
        PREP_TIMEOUT_MS,
      );
    }
    let tag: string | null = null; // 지운 뒤에는 세션이 없어 먼저 받아 둔다
    await settleWithin(
      api.accountTag().then(t => {
        tag = t;
      }),
      PREP_TIMEOUT_MS,
    );
    try {
      const req = api.deleteMyAccount().finally(async () => {
        await clearMediaOutbox(tag);
        await clearAccountKeys(defaultStore(), tag);
      }); // 재검토 R2·B3 M-3: 삭제 뒤 signOut 이 실패해도 로컬 임시 미디어 파일 + 기기 기억값 즉시 파기
      // #208 리뷰 H1: 안전망(DELETE_TIMEOUT_MS) 안에 답이 없으면 끊김으로 본다(요청은 서버에서 끝났을 수도 있음 → unsure, 다시 하기 결과는 #156 분기)
      // #208 재확인 H ③: 시간 초과 뒤 원래 요청이 늦게 성공하면 버리지 않는다 — 화면이 살아 있고 그 뒤 새 시도가 없으면 결과 화면으로
      req.then(
        late => {
          succeeded.current = late.scope; // 시도 번호와 상관없이 실제로 지운 결과를 기록(#208 재확인 a097c1b M)
          if (alive.current && attempts.current === attempt && timedOut.current === attempt) {
            done(late.scope);
          }
        },
        () => {},
      );
      const r = await withTimeout(req, DELETE_TIMEOUT_MS, () => {
        timedOut.current = attempt;
        return new TimeoutError('delete_my_account 시간 초과');
      });
      done(r.scope);
    } catch (e) {
      // #208 재확인 H ②: 앞선 시도가 끊긴 뒤(unsure)의 no_profile 은 '그 시도가 서버에서 지우고 이 기기 로그아웃까지 마친 뒤'일 수 있다.
      //   '지워지지 않았어요'라고 단정하지 않는다 — 어르신은 done_unsure(지웠어요 + 남았으면 문의), 자녀는 지운 뒤 화면
      // #208 재확인 M(두 리뷰): 끊긴 뒤 no_profile 은 '앞선 요청이 이 기기에서 실제로 성공해 로그아웃까지 돌았을 때'만 지운 것으로 본다(succeeded 기록).
      //   기록이 없으면(오프라인 실패 뒤 세션만 풀림 등) 지금까지처럼 로그인 풀림 안내(사실) — '지우지 않았는데 지웠다'를 막는다
      if (isServerError(e, 'no_profile') && succeeded.current) {
        done(succeeded.current);
        return;
      }
      if (isServerError(e, 'no_profile')) {
        setSignedOut(true);
        setFailed({title: so.title, body: so.body, button: so.button});
        return;
      }
      unsure.current = true;
      // 시간 제한에 걸린 끊김(라이터 #208 delete.timeout): '끊겼어요'·'지워지지 않았어요' 대신 '지워졌는지 알 수 없어요' + 다시 하기
      const late = e instanceof TimeoutError;
      setTimedOutUi(late);
      setFailed(late ? {title: tm.title, body: tm.body, button: tm.button} : errorMessage(e));
    } finally {
      endBusy();
    }
  };

  const confirmEnabled = !busy && (!strong || typed.trim() === dc.type_word);

  // 위험 보조 버튼: 어르신은 이 화면이 1단계라 누르면 2단계 상자(되돌릴 수 없어요는 상자에서 한 번만, copy 11절 ⑥). 지우기는 상자 안에서만
  // 로그인이 풀렸으면 다시 하기가 아니라 다시 로그인(자녀만 — 어르신은 위 문의 메일, #153). 이 기기 세션 정리 후 이동
  const relogin = () => {
    clear();
    navigation.dispatch(CommonActions.reset({index: 0, routes: [{name: child ? 'Login' : 'Connect'}]}));
  };
  // #153: 어르신은 익명 계정이라 번호를 다시 쓰면 새 계정이 생기고 옛 계정은 앱에서 지울 수 없다 → 다시 로그인(Connect) 대신 문의 메일.
  //   이 화면에서 세션을 지우거나 번호 입력으로 보내지 않는다(그러면 새 빈 계정이 생긴다). 주소가 없으면 버튼 없이 contact_pending 한 줄
  const mail = contactMail();
  const parentSignedOut = signedOut && !child;
  // 리드 11-20: 로그인이 풀린 어르신은 한 갈래(signed_out_parent, 문의 가능). '연결한 적 없음'은 기기 기록으로 확신할 수 없어(재설치 시 사라짐) 나누지 않는다
  const danger = parentSignedOut
    ? null
    : signedOut && failed
    ? {label: failed.button, onPress: relogin}
    : failed
    ? {label: failed.button, onPress: run, loading: busy, loadingLabel: dl, buttonRef: child ? undefined : yesRef} // L1: 다시 하기도 같은 자리라 포커스 되돌림 ref 유지
    : !child
      ? {label: dp.yes, onPress: () => setConfirm2(true), loading: busy, loadingLabel: dl, buttonRef: yesRef}
      : // 12-17: 2단계는 '지우기' 글자 칸이 나오는 마지막 자녀(strong)만. 자녀가 남거나(child) 가족 전(none)이면 바뀌는 것 없는
        //   2단계가 '안 눌린 것'처럼 보여(에뮬레이터 150%·200%) 시안 C8 대로 한 번에 지운다. 범위 조회 중(null)에는 누를 수 없다
        strong && stage === 1
        ? {label: dc.danger, onPress: () => setStage(2)}
        : {label: dc.danger, onPress: run, disabled: scope === null || !confirmEnabled, loading: busy, loadingLabel: dl};

  const heading = !child
    ? dp.title
    : scope === null
      ? null
      : scope === 'none'
        ? copy.child.delete_none.title // 0049: 가족 연결 전 계정 — '{호칭}의 기록은 남아요'는 틀린 안내라 쓰지 않는다
        : strong
          ? null // 마지막 자녀: 제목 대신 위험 상자가 머리글
          : dc.keep_title;

  return (
    <DsScreen
      variant="form"
      scrollRef={scrollRef}
      onViewport={typing ? onTypeViewport : undefined}
      // 뒤로 = ds BackLink(R-14 알약, 목적지 문구 '설정으로' 등 — #194 캡처 뒤 이행, N-01). 돌아갈 화면이 없으면 숨김(옛 BackBar 와 같은 규칙)
      // #206: 지우는 중에는 '사용 안 함'(비활성 모양·읽기). 왜 못 누르는지는 위험 버튼의 진행 글자 '지우고 있어요'가 말한다
      back={backTo ? {to: backTo, onPress: leave, disabled: busy} : undefined}
      header={heading ? <Heading level={1}>{heading}</Heading> : undefined}
      dock={{
        primary: {label: child ? dc.cancel : dp.cancel, onPress: leave, disabled: busy},
        secondary: danger
          ? {kind: 'danger', ...danger}
          : mail
            ? {kind: 'secondary', label: sop.button, onPress: () => openContactMail(mail), testID: 'delete-contact'}
            : undefined,
      }}>
      {failed ? (
        // 실패 상자: 색만이 아니라 굵은 외곽선 + 머리글 문구로 구분(명세 §8 danger). 나타날 때 한 번 읽는다
        <View style={styles.box} accessibilityLiveRegion="polite" testID="delete-fail">
          <Text role="heading" tone="danger">
            {timedOutUi ? tm.title : parentSignedOut ? sop.title : signedOut ? so.title : child ? dc.fail : dp.fail_title}
          </Text>
          {timedOutUi ? (
            <Text role="body">{tm.body}</Text>
          ) : parentSignedOut ? (
            <Text role="body">{sop.body}</Text>
          ) : signedOut ? (
            <Text role="body">{so.body}</Text>
          ) : child ? null : (
            <Text role="body">{dp.fail_body}</Text>
          )}
          {parentSignedOut && !mail ? (
            <Text role="body" testID="delete-contact-pending">
              {copy.app_info.contact_pending}
            </Text>
          ) : null}
        </View>
      ) : null}
      {!child ? (
        <Text role="bodyLg">{dp.step1_body}</Text>
      ) : scope === null ? (
        <StateView kind="loading" title={appCopy.loading} />
      ) : (
        <>
          {scope === 'none' ? (
            <Text role="bodyLg" testID="delete-none-body">
              {copy.child.delete_none.body}
            </Text>
          ) : strong ? (
            <View style={styles.box}>
              <Text role="heading" tone="danger" accessibilityRole="header">
                {withTitle(dc.last_title, title)}
              </Text>
              <Text role="bodyLg">{withTitle(dc.last_body, title)}</Text>
            </View>
          ) : (
            <Text role="bodyLg">{withTitle(dc.keep_body, title)}</Text>
          )}
          <Text role="heading" tone="danger">
            {dc.warn_label}
          </Text>
        </>
      )}

      {stage === 2 && strong ? (
        <View
          testID="delete-type-box"
          onLayout={e => {
            const {y, height} = e.nativeEvent.layout;
            typeBox.current = {bottom: y + height};
          }}>
          <Field label={dc.type_hint} value={typed} onChangeText={setTyped} onTap={onTypeTap} testID="delete-type" />
        </View>
      ) : null}
      {child ? null : (
        <Dialog
          visible={confirm2}
          title={dp.step2_title}
          warning={dp.step2_body}
          action={{
            label: dp.yes,
            kind: 'danger', // 되돌릴 수 없음 → 닫는 쪽('안 지울래요')이 위·주
            onPress: () => {
              setConfirm2(false);
              run();
            },
          }}
          dismiss={{decline: dp.cancel}}
          onDismiss={() => setConfirm2(false)}
          returnFocusRef={yesRef}
          testID="delete-confirm2"
        />
      )}
    </DsScreen>
  );
}

const styles = StyleSheet.create({
  // 위험 상자: dangerSoft 면 + dangerInk 굵은 외곽선(색만으로 알리지 않음 — 머리글 문구와 함께)
  box: {borderWidth: 3, borderColor: ds.color.dangerInk, backgroundColor: ds.color.dangerSoft, borderRadius: ds.radius.card, paddingVertical: 14, paddingHorizontal: 16, gap: 8, alignSelf: 'stretch'},
});

function noop() {}
