import React, {useCallback, useEffect, useRef, useState, type RefObject} from 'react';
import {AccessibilityInfo, AppState} from 'react-native';
import {useIsFocused} from '@react-navigation/native';
import {Dialog} from '../../ui/ds';
import {audio} from '../../audio';
import {ReadAloud, ttsText} from './ReadAloud';
import {AFTER_FOCUS_FALLBACK_MS} from './useAfterTransition';
import {focusNode, FOCUS_DELAY_MS, lastFocusSent} from '../../ui/screenTitle';
import {copy} from '../../copy/copy';
import {isCheerKey, type MyCheers} from '../../api/contract/cheers';
import type {CachedCheer} from '../../lib/lastCheerCache';
import {latestCheerFromBatch, saveLastCheerFor} from './lastCheer';
import type {Api} from '../types';

// P8 응원 도착(시안 P8_cheer): 코스 홈을 열면 안 읽은 응원(get_my_cheers)을 대화상자(U0 Dialog)로 한 번 보여 준다.
// - 아는 키(api/contract/cheers.ts)는 그 문장, 모르는 키(빈 키 포함)는 기본 줄 하나로 보여 준다.
//   서버가 이 앱보다 먼저 새 키를 열어도 한마디를 놓치지 않게(DECISIONS 11-24 키 확대 배포 순서 ①). 모르는 키의 원래 문장은 보이지 않는다.
//   모르는 키만: copy.cheer.unknown(제목과 겹치지 않는 말, 개수는 제목이 말함). 아는 키와 섞임: copy.cheer.unknown_more('그 밖에 {n}개 더').
//   제목 개수는 받은 한마디 전체.
// - 바깥을 눌러도 닫히지 않고 "알겠어요"(·안드로이드 뒤로)로만 닫힌다 = 읽음 처리.
// - 닫히면 포커스를 코스 홈 제목으로 돌려준다(R12, returnFocusRef). 그러려면 닫힌 뒤에도 Dialog 를 visible=false 로 남겨 둔다.
// - 받아 오지 못하면 조용히 아무것도 하지 않는다(장식이라 코스를 막지 않음).
// - 해님은 그리지 않는다(U0 Dialog 표준, 해님 말은 첫 만남·완료·오류만 — 리뷰 10).
// - 덮개 큐(useCover)는 아직 쓰지 않는다: 옛 ui/Dialog → ds Dialog 이행만 하고 뜨는 시점(안 읽은 응원이 있으면 앱을 연 뒤 한 번)은 그대로 뒀다. 큐 편입 여부는 따로 리드 결정(DECISIONS N1 절은 P8 을 덮개로 셈, #228 QA-1 L4).
// - D-13: 화면 읽기가 켜져 있으면 코스 홈 제목이 앱의 마지막 포커스가 된 뒤에 띄운다(talkback-spec R12, 닫히면 제목으로).
//   TalkBack 은 별도 창이 닫히면 아래 창에서 마지막으로 포커스했던 곳으로 되돌리고, 이것이 앱의 300ms 복귀(returnFocusRef)보다 늦게 와서 덮어쓴다(#364).
//   응원이 제목 포커스(마운트 300ms 뒤, R2)보다 먼저 뜨면 TalkBack 은 제목을 읽기만 하고 포커스는 대화상자 창에 두었다.
//   그래서 닫으면 '지금 할 차례' 행으로 갔다(12-17 에뮬레이터, evidence/2026-12-17-d13-speech).
//   - 화면의 포커스 이동(진입 제목 300ms, 돌아오면 전환 뒤 누른 행 D-10)이 끝날 때까지 CHEER_QUIET_MS 기다린다.
//   - 그때 마지막 포커스가 제목이 아니면(로딩 화면 제목이었거나, 돌아와 행으로 갔거나) 제목으로 옮기고 CHEER_SETTLE_MS 뒤에 띄운다.
//   - 받아 온 응원은 띄울 때까지 pending 으로 남는다. 기다리는 사이 화면을 떠나거나 조건이 바뀌어도, 다시 앞에 오면 처음부터 다시 기다린다(응원을 잃지 않음).
//   화면 읽기가 꺼져 있으면 전처럼 바로 띄운다.
// TODO(읽어주기): 오디오 스파이크 결론 뒤 응원 문장 아래 '읽어 주세요'(화면 읽기 켜짐이면 숨김 R16).

/** D-13: 화면의 포커스 이동이 끝날 때까지(돌아오면 전환 대기 최대 600ms + 포커스 300ms) 기다리는 시간. */
export const CHEER_QUIET_MS = AFTER_FOCUS_FALLBACK_MS + FOCUS_DELAY_MS + 100;
/** D-13: 제목으로 포커스를 옮긴 뒤 TalkBack 이 자리 잡을 때까지 기다리는 시간. */
export const CHEER_SETTLE_MS = 700;

export function CheerDialog({
  api,
  enabled,
  returnFocusRef,
  onCheerUpdated,
}: {
  api: Api;
  enabled: boolean;
  returnFocusRef?: RefObject<unknown>;
  onCheerUpdated?: (cheer: CachedCheer) => void;
}) {
  const focused = useIsFocused();
  const [batch, setBatch] = useState<MyCheers['cheers']>([]);
  const [pending, setPending] = useState(false); // 받아 왔고 아직 띄우지 않음
  const [open, setOpen] = useState(false);
  const pendingRef = useRef(false);
  const openRef = useRef(false);
  const inFlight = useRef(false);
  const marked = useRef(false); // 같은 묶음에 대한 중복 읽음 처리(알겠어요·뒤로 같은 틱 두 번 누름) 차단
  // 읽음 처리 요청이 진행 중인 응원 id: 응답 전 포커스·포그라운드 복귀가 겹쳐도 방금 닫은 응원을 다시 띄우지 않는다.
  // 요청이 실패하면 finally 에서 markingIds 만 비워 다음 복귀 때 다시 보인다(주석 계약 이행).
  // markedReadIds: 서버 읽음 처리에 성공한 응원 id — markCheersRead 직전 출발한 구 getMyCheers 스냅샷이 늦게 도착해도 중복 재표시 차단.
  const markingIds = useRef(new Set<string>());
  const markedReadIds = useRef(new Set<string>());
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  useEffect(() => {
    markingIds.current.clear();
    markedReadIds.current.clear();
  }, [api]);
  const fetchCheers = useCallback(() => {
    if (!enabled || inFlight.current || openRef.current || pendingRef.current) {
      return;
    }
    inFlight.current = true;
    api
      .getMyCheers()
      .then(r => {
        if (!mounted.current || openRef.current || pendingRef.current) {
          return;
        }
        const fresh = r.cheers.filter(c => !markingIds.current.has(c.id) && !markedReadIds.current.has(c.id));
        if (fresh.length === 0) {
          return; // 닫힌 뒤 returnFocusRef 복귀를 위해 기존 batch 의 visible=false Dialog 는 유지
        }
        const latest = latestCheerFromBatch(fresh);
        if (latest) {
          saveLastCheerFor(api, latest).catch(() => {});
        }
        marked.current = false;
        pendingRef.current = true;
        setBatch(fresh);
        setPending(true);
      })
      .catch(() => {})
      .finally(() => {
        inFlight.current = false;
      });
  }, [api, enabled]);
  useEffect(() => {
    if (focused) {
      fetchCheers();
    }
  }, [focused, fetchCheers]);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active' && focused) {
        fetchCheers();
      }
    });
    return () => sub.remove();
  }, [enabled, focused, fetchCheers]);

  useEffect(() => {
    if (!pending || !enabled || !focused) {
      return;
    }
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const show = () => {
      if (alive) {
        pendingRef.current = false;
        openRef.current = true;
        setPending(false);
        setOpen(true);
      }
    };
    Promise.resolve(AccessibilityInfo.isScreenReaderEnabled())
      .catch(() => false)
      .then(reader => {
        if (!alive) {
          return;
        }
        if (!reader) {
          show();
          return;
        }
        timers.push(
          setTimeout(() => {
            const title = returnFocusRef?.current;
            if (!title || lastFocusSent() === title) {
              show();
              return;
            }
            focusNode(title);
            timers.push(setTimeout(show, CHEER_SETTLE_MS));
          }, CHEER_QUIET_MS),
        );
      });
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [pending, enabled, focused, returnFocusRef]);

  const known = batch.flatMap(c => (isCheerKey(c.message_key) ? [copy.cheers[c.message_key]] : []));
  const unknown = batch.length - known.length;
  const extra = unknown === 0 ? [] : known.length === 0 ? [copy.cheer.unknown] : [copy.cheer.unknown_more.split('{n}').join(String(unknown))];
  const lines = [...known, ...extra];
  const close = () => {
    if (marked.current) {
      return;
    }
    marked.current = true;
    openRef.current = false;
    setOpen(false);
    if (audio().isSpeaking()) {
      audio().stopSpeaking(); // 대화상자를 닫으면 읽기도 멈춘다
    }
    const latest = latestCheerFromBatch(batch);
    if (latest) {
      saveLastCheerFor(api, latest).catch(() => {});
      onCheerUpdated?.(latest);
    }
    const ids = batch.map(c => c.id);
    ids.forEach(id => markingIds.current.add(id));
    // 본 뒤에만 읽음 처리: 확인한 묶음 전체(모르는 키 포함). 그 사이 새로 온 응원은 다음에 보인다. 실패하면 다음에 다시 보인다
    api
      .markCheersRead(ids)
      .then(() => {
        ids.forEach(id => markedReadIds.current.add(id));
      })
      .catch(() => {})
      .finally(() => {
        ids.forEach(id => markingIds.current.delete(id));
      });
  };
  if (batch.length === 0) {
    return null;
  }
  const title = batch.length === 1 ? copy.cheer.title : copy.cheer.title_many.split('{n}').join(String(batch.length));
  return (
    <Dialog
      visible={open && focused}
      title={title}
      body={lines.join('\n')}
      dismiss="ack" // '알겠어요' = 받은 응원을 확인함(읽음 처리). 하는 쪽 버튼 없는 알림 상자
      onDismiss={close}
      returnFocusRef={returnFocusRef ?? null}
      testID="cheer-dialog">
      {/* AP-03 읽어 주기: 응원 문장 위(ds Dialog 는 children 을 body 앞에 그림, 이행 전과 같은 배치) */}
      <ReadAloud text={ttsText.cheer(lines)} />
    </Dialog>
  );
}
