import {useContext} from 'react';
import {SafeAreaInsetsContext, type EdgeInsets} from 'react-native-safe-area-context';

const ZERO_INSETS: EdgeInsets = {top: 0, bottom: 0, left: 0, right: 0};

/**
 * SafeAreaProvider 유무와 관계없이 안전하게 기기 안전 영역 인셋을 읽는다.
 * - 실제 Android(1080x2400 등) / iOS 앱 실행에서는 상태바·하단 제스처 바 인셋을 그대로 반영한다.
 * - 단위 테스트에서 화면을 단독 렌더할 때도 예외 없이 {0,0,0,0} 으로 안전 폴백한다.
 */
export function useSafeInsetsOptional(): EdgeInsets {
  return useContext(SafeAreaInsetsContext) ?? ZERO_INSETS;
}
