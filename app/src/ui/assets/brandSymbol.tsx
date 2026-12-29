import React from 'react';
import {Image} from 'react-native';

// 하이브리드 Gate 0 에스프레소 린넨 매화 브랜드 엠블럼 (구형 흐릿한 복숭아 '家' 아이콘 완전 대체).
const EMBLEM_KINFOLK_PLUM = require('../../assets/hybrid/emblem-kinfolk-plum.png');

// onLoad: 그림이 불러와지면(못 불러와도) 한 번 — 스플래시 넘겨주기가 기다린다(app/splash.ts)
export function BrandSymbol({size = 46, onLoad}: {size?: number; onLoad?: () => void}) {
  const radius = Math.round(size * 0.225);
  return (
    <Image
      testID="brand-symbol"
      source={EMBLEM_KINFOLK_PLUM}
      style={{width: size, height: size, borderRadius: radius}}
      resizeMode="cover"
      // Android 기본 300ms 서서히 나타남을 끈다: 시스템 스플래시를 이어받는 164 심볼이 투명에서 시작해 빈 화면이 깜빡였다(D-22)
      fadeDuration={0}
      onLoad={onLoad}
      onError={onLoad}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
