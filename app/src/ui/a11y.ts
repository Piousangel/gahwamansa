import {useCallback, useEffect, useRef, useState, type RefObject} from 'react';
import {AccessibilityInfo, Platform, TextInput} from 'react-native';
import {focusLater} from './screenTitle';

// TalkBack 명세(docs/design/v3/a11y/talkback-spec.md) 공통 규칙 중 공용 컴포넌트가 지키는 것의 도우미.
// 포커스 이동 자체는 screenTitle.ts(focusNode·focusLater·FOCUS_DELAY_MS) 한 벌만 쓴다.

/** R11: 상태 변화는 한 번만 알린다. liveRegion 과 같이 쓰면 두 번 읽혀 이 경로 하나만 쓴다. */
export function announce(text: string) {
  AccessibilityInfo.announceForAccessibility(text);
}

/** D-52: Android 에서 연 버튼이 바뀌어 TalkBack 이 되돌릴 곳이 없을 때 앱이 되돌리는 시각(닫힘부터). TalkBack 되돌림(0.7~1.3초)·그 읽기를 끊지 않게 뒤로, 토스트 '되돌리기'(2.5초)보다는 앞 */
export const MODAL_RETURN_FALLBACK_MS = 2000;

/**
 * 대화상자·시트 포커스(R2·R12): onShow 에서 openFocus() → 300ms 뒤 제목으로.
 * visible 이 true→false 가 되면 연 버튼(returnFocusRef)으로 — iOS 는 300ms 뒤. Android 는 아래. 닫힘·언마운트 때 대기 중인 타이머는 정리.
 *
 * D-52(12-17 에뮬레이터): Android 는 창이 닫히면 TalkBack 이 아래 창에서 마지막으로 포커스했던 곳(= 사용자가 두 번 눌러 연 버튼)으로
 * 스스로 되돌린다(닫히고 약 0.7~1.3초). 앱이 300ms 에 보낸 되돌리기는 창이 닫히는 중이라 연 버튼 이름을 한 번 더 읽기만 했고,
 * 되돌림 뒤(1.5초)로 미루면 TalkBack 의 '…, Button' 읽기를 끊어 역할·안내가 빠졌다. 그래서 Android 는 되돌리지 않는다.
 * 단, 열리는 동안(여는 커밋 포함) 연 버튼이 다른 요소로 바뀌었으면(200% 자판 열림의 '다 썼어요' → 자판이 닫히며 같은 ref 에 Dock 버튼)
 * TalkBack 은 되돌아갈 요소가 없다 → 그때만 MODAL_RETURN_FALLBACK_MS 에 앱이 되돌린다(리뷰). 그래서 닫혀 있는 동안 그릴 때마다 연 버튼 요소를 적어 둔다.
 * - 닫힐 때 비어 있어도(사라짐) 잡아 두고 보낼 때 다시 읽는다. 그때도 비어 있으면 보내지 않는다.
 * - 보낼 때 입력 칸에 포커스가 있으면 빼앗지 않는다('다시 써 볼게요'처럼 앱이 닫으며 입력 칸으로 보낸 경우).
 * - 이 컴포넌트가 다시 그려지지 않는 커밋에서 연 버튼이 바뀌면 적어 둔 요소가 낡아, 필요 없을 때 되돌릴 수 있다(= 고치기 전처럼 두 번 읽음). 받아들인다.
 * 연 버튼 없이 뜨는 창은 띄우기 전에 돌아갈 곳을 마지막 포커스로 만든다(D-13 CheerDialog). iOS VoiceOver 는 되돌림이 없어 앱이 되돌린다.
 */
export function useModalFocus(visible: boolean, titleRef: RefObject<unknown>, returnFocusRef?: RefObject<unknown>) {
  const cancelOpen = useRef<(() => void) | null>(null);
  const was = useRef(visible);
  const closedNode = useRef<unknown>(undefined); // 닫혀 있을 때 마지막으로 본 연 버튼 요소(D-52). undefined = 아직 못 봄

  const openFocus = useCallback(() => {
    cancelOpen.current?.();
    cancelOpen.current = focusLater(() => titleRef.current);
  }, [titleRef]);

  useEffect(() => {
    let cancelReturn: (() => void) | undefined;
    if (was.current && !visible) {
      cancelOpen.current?.();
      cancelOpen.current = null;
      if (returnFocusRef && Platform.OS !== 'android') {
        cancelReturn = focusLater(() => returnFocusRef.current);
      } else if (returnFocusRef && returnFocusRef.current !== closedNode.current) {
        cancelReturn = focusLater(() => (TextInput.State.currentlyFocusedInput() ? null : returnFocusRef.current), MODAL_RETURN_FALLBACK_MS);
      }
    }
    was.current = visible;
    return () => cancelReturn?.();
  }, [visible, returnFocusRef]);

  // 닫혀 있는 동안 커밋마다 적는다(의존성 없음 — 연 버튼이 바뀌는 커밋은 이 컴포넌트도 다시 그린다). 열리는 커밋은 적지 않아 그 전 요소가 남는다.
  // 위 되돌리기 효과 뒤에 둔다: 닫히는 커밋에서 비교를 먼저 하고 적는다(효과는 선언 순서대로 돈다).
  // 처음부터 열린 채 그려지면 닫힌 때가 없으니 첫 커밋의 요소를 적는다
  useEffect(() => {
    if (!visible || closedNode.current === undefined) {
      closedNode.current = returnFocusRef?.current ?? null;
    }
  });

  useEffect(() => () => cancelOpen.current?.(), []);
  return openFocus;
}

/** R16: 화면 읽기(TalkBack·VoiceOver)가 켜져 있는지. 확인 전에는 false, 바뀌면 따라간다. */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    // 네이티브 모듈이 없을 때(테스트·일부 기기) undefined 를 돌려줘도 죽지 않게 감싼다
    Promise.resolve(AccessibilityInfo.isScreenReaderEnabled())
      .then(v => alive && v && setOn(true))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', v => setOn(!!v));
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return on;
}
