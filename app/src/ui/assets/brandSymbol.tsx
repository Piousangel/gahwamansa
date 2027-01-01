import React, {useCallback, useRef} from 'react';
import {StyleSheet, View} from 'react-native';
import Svg, {Circle, Path, Rect} from 'react-native-svg';

/**
 * 가화만사성 v4.1 미니멀 럭셔리 에디토리얼 브랜드 모노그램.
 * - 외곽 이중 림·그림자 0px: 매트 에스프레소(#1D1814) 단일 스쿼클 안에 여백 30% 이상 확보.
 * - 단아한 1색 따뜻한 한지(#F5EFE6) 기하학 펼친 책장 곡선 + 테라코타(#C86D51) 1점 인장 포인트.
 * - onLoad: 첫 레이아웃(실기기) 또는 테스트 `load` 이벤트 시 1회 호출해 SplashOverlay 인계 완료.
 */
export function BrandSymbol({size = 46, onLoad}: {size?: number; onLoad?: () => void}) {
  const notifiedRef = useRef(false);
  const notifyOnce = useCallback(() => {
    if (!notifiedRef.current) {
      notifiedRef.current = true;
      onLoad?.();
    }
  }, [onLoad]);

  const radius = Math.round(size * 0.305);
  const compatLoadProp = {onLoad: notifyOnce} as Record<string, unknown>;

  return (
    <View
      testID="brand-symbol"
      onLayout={notifyOnce}
      {...compatLoadProp}
      style={[styles.wrap, {width: size, height: size, borderRadius: radius}]}
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {/* 매트 에스프레소 단일 스쿼클 (외곽 이중 림/그림자 없음) */}
        <Rect x={0} y={0} width={64} height={64} rx={18} fill="#1D1814" />

        {/* 단아한 1색 한지 기하학 펼친 사진책 모노그램 (여백 >= 30%) */}
        <Path
          d="M18 28.5C22.4 26.8 27.6 27.4 32 30.8C36.4 27.4 41.6 26.8 46 28.5V43.5C41.5 41.7 36.4 42.3 32 45.4C27.6 42.3 22.5 41.7 18 43.5V28.5Z"
          fill="none"
          stroke="#F5EFE6"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M32 30.8V45.4"
          fill="none"
          stroke="#F5EFE6"
          strokeWidth={2.2}
          strokeLinecap="round"
        />

        {/* 미세한 테라코타 1점 인장 포인트 (책등 위) */}
        <Circle cx={32} cy={21.5} r={3.2} fill="#C86D51" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
  },
});
