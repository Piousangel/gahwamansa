import {useEffect, useState} from 'react';
import {Keyboard} from 'react-native';

/** 지금 자판 높이(닫혀 있으면 0). 알림을 못 받은 동안(마운트 전·꺼진 동안)의 상태를 읽는다 */
function keyboardNow(): number {
  if (typeof Keyboard.isVisible !== 'function' || !Keyboard.isVisible()) {
    return 0;
  }
  return Math.max(1, Math.round(Keyboard.metrics()?.height ?? 1));
}

/**
 * 자판 높이(dp, 닫혀 있으면 0). 열림 여부는 > 0. ds Screen(R-12 예외)·옛 Screen(D-49 Dock 내비 가림)이 같이 쓴다.
 * 자판이 열린 채 마운트되거나, 꺼진(enabled false) 동안 닫혀도 켜질 때 지금 상태로 맞춘다(D-49 리뷰 I2·I4).
 */
export function useKeyboardHeight(enabled: boolean) {
  const [h, setH] = useState(() => (enabled ? keyboardNow() : 0));
  useEffect(() => {
    if (!enabled) {
      return;
    }
    setH(keyboardNow());
    const show = Keyboard.addListener('keyboardDidShow', e => setH(Math.max(1, Math.round(e?.endCoordinates?.height ?? 1))));
    const hide = Keyboard.addListener('keyboardDidHide', () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [enabled]);
  return enabled ? h : 0;
}
