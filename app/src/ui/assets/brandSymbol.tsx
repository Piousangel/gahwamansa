import React, {useCallback, useRef} from 'react';
import {StyleSheet, View} from 'react-native';
import Svg, {Circle, Defs, G, LinearGradient, Path, Rect, Stop} from 'react-native-svg';

/**
 * 가화만사성 v4 정밀 기하학 매화·책장 브랜드 심볼 (상용 1등 앱급 벡터 엠블럼).
 * - 기존 흐리고 거친 래스터 PNG 엠블럼을 정밀 베지어 벡터(에스프레소 스쿼클 + 미세 내곽 림 +
 *   펼쳐진 한지 책장 곡선 + 5엽 매화·테라코타 인장 심)로 전면 업그레이드.
 * - onLoad: 첫 레이아웃(실기기) 또는 테스트 `load` 이벤트 시 정확히 1회 호출해 SplashOverlay 인계(app/splash.ts)를 완료한다.
 */
export function BrandSymbol({size = 46, onLoad}: {size?: number; onLoad?: () => void}) {
  const notifiedRef = useRef(false);
  const notifyOnce = useCallback(() => {
    if (!notifiedRef.current) {
      notifiedRef.current = true;
      onLoad?.();
    }
  }, [onLoad]);

  const radius = Math.round(size * 0.27);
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
        <Defs>
          <LinearGradient id="gahwaBg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#2C221D" />
            <Stop offset="55%" stopColor="#1D1814" />
            <Stop offset="100%" stopColor="#14100D" />
          </LinearGradient>
          <LinearGradient id="gahwaAccent" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#E89872" />
            <Stop offset="100%" stopColor="#A8462E" />
          </LinearGradient>
          <LinearGradient id="gahwaPaper" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#FCF9F3" />
            <Stop offset="100%" stopColor="#EBE2D5" />
          </LinearGradient>
        </Defs>

        {/* 정밀 스쿼클 바탕 + 미세 내곽 광택 림 */}
        <Rect x={0} y={0} width={64} height={64} rx={17} fill="url(#gahwaBg)" />
        <Rect
          x={1.5}
          y={1.5}
          width={61}
          height={61}
          rx={15.5}
          fill="none"
          stroke="rgba(252, 249, 243, 0.22)"
          strokeWidth={1.25}
        />

        {/* 펼쳐진 한지 사진책 곡선 (하단 앵커) */}
        <Path
          d="M14 45.5C19.2 42.2 25.4 42.0 32 45.4C38.6 42.0 44.8 42.2 50 45.5V49.2C44.6 46.2 38.5 46.0 32 49.4C25.5 46.0 19.4 46.2 14 49.2V45.5Z"
          fill="url(#gahwaPaper)"
        />
        <Path
          d="M16.5 41.2C21.2 38.4 26.4 38.5 32 41.6C37.6 38.5 42.8 38.4 47.5 41.2"
          fill="none"
          stroke="rgba(252, 249, 243, 0.45)"
          strokeWidth={1.4}
          strokeLinecap="round"
        />

        {/* 5엽 기하학 매화 엠블럼 (황금비 중심 32, 25.5) */}
        <G transform="translate(32, 25.5)">
          <Circle cx={0} cy={-8.2} r={5.3} fill="url(#gahwaPaper)" />
          <Circle cx={7.8} cy={-2.5} r={5.3} fill="url(#gahwaPaper)" />
          <Circle cx={4.8} cy={6.6} r={5.3} fill="url(#gahwaPaper)" />
          <Circle cx={-4.8} cy={6.6} r={5.3} fill="url(#gahwaPaper)" />
          <Circle cx={-7.8} cy={-2.5} r={5.3} fill="url(#gahwaPaper)" />
          {/* 따뜻한 테라코타 밀랍 꽃술 */}
          <Circle cx={0} cy={0} r={4.2} fill="url(#gahwaAccent)" />
          <Circle cx={0} cy={0} r={1.6} fill="#FCF9F3" />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
  },
});
