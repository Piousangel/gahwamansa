import React, {useCallback, useRef} from 'react';
import {Image, StyleSheet, View, type ImageSourcePropType} from 'react-native';
import {GHDS_COLORS} from '../../design-system';

export const CAMELLIA_BRAND_MARK_SOURCE: ImageSourcePropType = require('../../assets/brand/v5-splash-mark.png');

/**
 * 가화만사성 v5 동백 브랜드 엠블럼 (SplashOverlay와 100% 브랜드 일관성).
 * - 따뜻한 한지(#F5EFE6) 바탕 위 Wave B 동백꽃 마크(v5-splash-mark.png)를 사용한다.
 * - onLoad: 첫 로드 시 1회 호출해 SplashOverlay 인계 완료를 알린다.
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

  return (
    <View
      style={[styles.wrap, {width: size, height: size, borderRadius: radius}]}
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Image
        testID="brand-symbol"
        source={CAMELLIA_BRAND_MARK_SOURCE}
        onLoad={notifyOnce}
        resizeMode="contain"
        style={{width: size, height: size}}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
