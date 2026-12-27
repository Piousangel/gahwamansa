import {useCallback, useEffect, useRef, useState, type RefObject} from 'react';
import {AppState} from 'react-native';
import {copy, withTitle} from '../../copy/copy';
import {useToast} from '../../ui/Toast';
import {useScreenReader} from '../../ui/a11y';
import {focusLater} from '../../ui/screenTitle';
import {CheerKey, ChildParent, isOffline} from '../types';
import type {Api} from '../types';
import {CheerResultRow, summarizeCheer} from './cheerLogic';
import {track} from '../track';
import {uuidV4} from '../../lib/uuid';

const c = copy.child.cheer;

// 리드 결정(11-18 U10): '되돌리기'할 수 있는 시간 = 이 토스트 표시 시간. 기본 4초 — 화면 읽기(10초)·큰 글자(8초)로 늘리는 것은
//   ds Toast 시간 계산 한 곳(toastDurationMs, D-17·D-17a)이 한다
export const CHEER_UNDO_MS = 4000;

// 응원 보내기(리뷰 M3 + UX U10): 문장을 누르면 확인 없이 "{호칭}께 보냈어요 · 취소" 토스트를 띄우고, 토스트가 떠 있는 동안
// 기다렸다가 실제로 보낸다(그동안 send_cheer 를 부르지 않아 취소한 응원은 하루 한도에 안 셈). '취소'를 누르면 보내지 않는다.
// 화면을 떠나거나 앱이 백그라운드로 가거나 창 포커스를 잃으면(D-29) 기다리던 응원은 그때 바로 보낸다(사용자가 고른 것을 잃지 않게).
// 리뷰 M2: 보내는 시점 = 토스트가 끝나는 시점(Toast onExpire) 하나로 묶는다. 끝나기 시작하면 '취소'는 비활성이라 보낸 뒤 취소할 틈이 없다.
// 리뷰 L1(수용): 대기 중 앱을 강제 종료하면 백그라운드 전환에서 보내기를 시작하지만, 응답 전에 프로세스가 죽으면 그 응원은 사라질 수 있다.
//   최근 앱 화면에서 밀어 끄는 흔한 경로는 화면을 여는 순간(blur) 보내기를 시작해 끄기 전까지 시간이 있다(D-29). 남는 경우는 설정의 강제 종료 등.
// 보낼 때는 연결된 어르신 한 분씩, 분마다 결과를 따로 받는다(한 분 실패가 다른 분 성공을 지우지 않음).
// "다시 하기"는 이번에 이미 받은 분을 건너뛴다(하루 한도를 중복으로 쓰지 않게). 기다리는 중·보내는 중에는 다시 누르기 무시.
// returnFocusRef: 화면 읽기가 켜진 채 '되돌리기' 토스트가 닫히면(시간 끝·되돌리기) 초점을 돌려줄 곳 = 응원 보내기 버튼(#158 리뷰 M —
//   초점을 가진 토스트 버튼이 사라지면 TalkBack 초점이 화면 처음으로 튄다)
export type SendCheerCallbacks = {
  toastText?: string;
  onUndo?: () => void;
  onFail?: () => void;
};

export function useSendCheer(api: Api, onReload: () => void, returnFocusRef?: RefObject<unknown>) {
  const {show, hide} = useToast();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  const pending = useRef<{fire: () => void; toastId: number} | null>(null);
  const screenReader = useScreenReader();
  const hideRef = useRef(hide);
  hideRef.current = hide;
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  // requestIds: 보내기 한 번(누름)에 어르신마다 하나. '다시 하기'는 같은 표를 넘겨 같은 id 로 다시 보낸다(서버 0059 — 응답만 끊긴 응원이 두 번 가지 않게).
  //   새로 누르면 새 표(send), 끝나면 표를 들고 있는 것은 '다시 하기' 버튼뿐이라 토스트가 사라지면 함께 버려진다
  const deliver = useCallback(
    async (
      key: CheerKey,
      targets: ChildParent[],
      requestIds: Map<string, string>,
      already: CheerResultRow[] = [],
      announced = false,
      callbacks?: SendCheerCallbacks,
    ) => {
      if (busy.current) {
        return; // 같은 틱·진행 중 '다시 하기' 중복 전송 차단(AP-14)
      }
      busy.current = true;
      if (alive.current) {
        setSending(true);
      }
      const rows: CheerResultRow[] = [...already];
      const skip = new Set(already.map(r => r.parentId));
      for (const p of targets.filter(x => !skip.has(x.parentId))) {
        try {
          let rid = requestIds.get(p.parentId);
          if (!rid) {
            rid = uuidV4();
            requestIds.set(p.parentId, rid);
          }
          const r = await api.sendCheer(p.parentId, key, rid);
          rows.push({parentId: p.parentId, title: p.title, outcome: r.ok ? 'ok' : r.reason});
        } catch (e) {
          rows.push({parentId: p.parentId, title: p.title, outcome: isOffline(e) ? 'offline' : 'server'});
        }
      }
      busy.current = false;
      if (alive.current) {
        setSending(false);
      }
      if (rows.length > already.length && rows.slice(already.length).some(r => r.outcome === 'ok')) {
        track(api, 'cheer_sent', {message_key: key}); // AC-05: 이번에 한 분이라도 받았을 때 한 번(받는 분·수는 싣지 않음)
      }

      const s = summarizeCheer(rows);
      // 다시 하기: 이번에 받은 분(ok)은 결과를 들고 가서 건너뛴다
      const again = {label: copy.errors.offline.button, onPress: () => deliver(key, targets, requestIds, rows.filter(r => r.outcome === 'ok'), false, callbacks)};
      if (s.kind === 'sent') {
        if (!announced) {
          show({text: callbacks?.toastText ?? withTitle(c.sent, s.titles.join('·'))}); // 취소 토스트로 이미 알렸으면 다시 띄우지 않는다
        }
      } else if (s.kind === 'partial') {
        show({text: withTitle(c.partial, s.titles.join('·')), action: s.retry ? again : undefined});
      } else if (s.kind === 'daily_limit') {
        callbacks?.onFail?.();
        show({text: c.daily_limit});
      } else if (s.kind === 'disconnected') {
        callbacks?.onFail?.();
        show({text: withTitle(c.disconnected, s.titles.join('·'))});
      } else if (s.retry) {
        callbacks?.onFail?.();
        show({text: s.kind === 'offline' ? copy.errors.offline.title : copy.errors.server.title, kind: 'error', action: again});
      } else {
        callbacks?.onFail?.();
        show({text: copy.errors.server.title});
      }
      if (s.reload && alive.current) {
        onReload(); // 연결 상태가 바뀌었다 → 배너·버튼을 서버 기준으로
      }
    },
    [api, onReload, show],
  );

  const send = useCallback(
    (key: CheerKey, targets: ChildParent[], callbacks?: SendCheerCallbacks) => {
      if (busy.current || pending.current || targets.length === 0) {
        return;
      }
      let done = false;
      const fire = () => {
        if (done) {
          return;
        }
        done = true;
        pending.current = null;
        setSending(false);
        deliver(key, targets, new Map(), [], true, callbacks); // 이 누름의 request id 표(어르신마다 처음 보낼 때 만든다)
      };
      const refocus = () => {
        if (screenReader && returnFocusRef) {
          focusLater(() => returnFocusRef.current);
        }
      };
      setSending(true);
      const toastId = show({
        durationMs: CHEER_UNDO_MS,
        focusAction: screenReader, // D-17a: 화면 읽기 사용자는 토스트를 찾아갈 틈이 없다 → 초점을 '되돌리기'로
        onExpire: () => {
          fire(); // 시간 끝·다른 토스트로 바뀜·닫힘 → 보낸다
          refocus();
        },
        text: callbacks?.toastText ?? withTitle(c.sent, targets.map(p => p.title).join('·')),
        action: {
          label: c.undo,
          onPress: () => {
            if (done) {
              return;
            }
            done = true;
            pending.current = null;
            setSending(false);
            callbacks?.onUndo?.();
            show({text: c.undone});
            refocus();
          },
        },
      });
      pending.current = {fire, toastId};
    },
    [deliver, show, screenReader, returnFocusRef],
  );

  // 앱이 백그라운드로 가면 기다리던 응원을 바로 보낸다(리드 결정 11-18)
  // D-29(12-17 에뮬레이터): Android 10+ 은 최근 앱 화면을 열어도 앱이 일시정지되지 않아 'change' 가 오지 않는다.
  //   카드를 밀어 끄는 순간에야 background 가 와서 보내기 시작 35ms 뒤 프로세스가 죽었다(응원 유실).
  //   그래서 창 포커스를 잃는 순간(blur — 최근 앱 화면·알림창·시스템 창)에도 보낸다. 응원 창(Modal)이 열릴 때의 blur 는
  //   기다리는 응원이 없을 때라 아무 일도 없다.
  //   받아들인 대가(리뷰 12-17): 앱이 보이는 채 포커스만 잃어도(분할 화면의 다른 창·알림창·시스템 창, TalkBack 메뉴일 수도) 4초 안이면
  //   '되돌리기' 없이 바로 보낸다. 고른 문장을 일찍 보내는 것이 '보냈어요'를 보여 주고 잃는 것보다 낫다. 'blur 뒤 잠깐 기다려 포커스가
  //   안 돌아오면 보내기'는 분할 화면(포커스가 안 돌아옴)을 못 막고 밀어 끄기 여유만 줄여 쓰지 않는다
  useEffect(() => {
    const flush = () => {
      const p = pending.current;
      if (p) {
        p.fire();
        hide(p.toastId); // 보낸 뒤라 '취소' 토스트를 거둔다
      }
    };
    const sub = AppState.addEventListener('change', st => {
      if (st !== 'active') {
        flush();
      }
    });
    const blur = AppState.addEventListener('blur', flush);
    return () => {
      sub.remove();
      blur.remove();
    };
  }, [hide]);

  // 화면을 떠나면 기다리던 응원은 바로 보내고, 남은 '취소' 토스트를 거둔다(재검토 R1: 보낸 뒤 취소가 보이지 않게)
  useEffect(
    () => () => {
      const p = pending.current;
      if (p) {
        p.fire();
        hideRef.current(p.toastId);
      }
    },
    [], // 언마운트 때만(hide 가 바뀌어도 기다리던 응원을 일찍 보내지 않게)
  );

  return {send, sending};
}
