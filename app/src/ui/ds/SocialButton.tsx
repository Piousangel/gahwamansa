import React from 'react';
import {Image, Pressable, StyleSheet, Text as RNText, View} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import {brand} from '../tokens';
import {assetRegistry} from '../assets/registry';
import {KakaoSymbol} from '../assets/kakaoSymbol';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {roleText} from './roles';

// 타사 로그인 버튼(v4, ui/ 로 이동한 판). 규정: design-system/assets/third-party-login/GUIDELINES.md & Apple HIG (App Store 4.8).
// 브랜드 예외(R-17 단서, tokens-v4 dock.socialGroup): 색·로고는 각 회사 가이드, 글자 굵기 500(역할 토큰 밖).
// 크기·확대 상한은 자녀 button 역할(18, 1.5)을 따르고 줄바꿈을 허용한다(말줄임 없음). 높이는 minHeight 만.
export type SocialProvider = 'kakao' | 'google' | 'apple';
export type SocialButtonProps = {provider: SocialProvider; label: string; onPress: () => void; disabled?: boolean; testID?: string};

/** 브랜드 버튼 최소 높이(앱 터치 56 이상, 카카오 레이블 20 ≤ 60/3) */
export const SOCIAL_MIN_HEIGHT = 60;
const role = roleText('buttonPrimary', 'child');
/** 글자: 자녀 button 역할 크기·줄높이·상한 + 굵기 500(브랜드 예외) */
const BRAND_LABEL = {
  fontSize: role.style.fontSize as number,
  lineHeight: role.style.lineHeight as number,
  fontWeight: '500' as const,
  scaleCap: role.maxFontSizeMultiplier,
};

function AppleSymbol({size = 20}: {size?: number}) {
  const h = Math.round(size * 1.2);
  return (
    <Svg
      testID="apple-symbol"
      width={size}
      height={h}
      viewBox="0 0 170 200"
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Path
        fill="#FFFFFF"
        d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.13-1.9-14.34-6.08-3.69-3.03-7.61-7.82-11.77-14.37-5.93-9.28-10.72-19.99-14.38-32.14-3.66-12.16-5.49-23.95-5.49-35.38 0-13.11 3.29-24.16 9.88-33.14 6.59-8.98 14.78-13.56 24.59-13.75 4.8 0 10.39 1.48 16.78 4.44 6.39 2.96 10.49 4.47 12.31 4.53 1.45 0 6.02-1.76 13.72-5.28 7.7-3.52 14.21-4.97 19.52-4.35 14.42 1.16 25.25 6.84 32.51 17.07-12.88 7.81-19.22 18.73-19.01 32.77.2 10.92 4.18 20.01 11.94 27.27 3.55 3.37 7.73 5.98 12.54 7.83-1.01 2.93-2.08 5.75-3.22 8.45zM119.22 31.01c0 8.56-3.13 16.56-9.38 23.99-7.54 8.81-16.66 13.9-26.55 13.09-.13-1.03-.2-2.12-.2-3.26 0-8.21 3.57-17.01 10.71-25.12 3.41-3.91 7.74-7.16 12.99-9.75 5.25-2.59 10.22-4.01 14.9-4.26.2 1.8.3 3.58.3 5.31z"
      />
    </Svg>
  );
}

export function SocialButton({provider, label, onPress, disabled, testID}: SocialButtonProps) {
  const kakao = provider === 'kakao';
  const apple = provider === 'apple';
  const labelColor = kakao ? brand.kakaoLabel : apple ? '#FFFFFF' : brand.googleLabel;

  return (
    <Pressable
      testID={testID ?? `social-${provider}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled: !!disabled}}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.base,
        kakao ? styles.kakao : apple ? styles.apple : styles.google,
        disabled ? styles.off : null,
      ]}>
      {kakao ? (
        <KakaoSymbol size={BRAND_LABEL.fontSize} />
      ) : apple ? (
        <AppleSymbol size={20} />
      ) : (
        <Image testID="google-g" source={assetRegistry['google-g']!} style={styles.g} accessibilityElementsHidden importantForAccessibility="no" />
      )}
      <RNText
        {...koreanTextProps}
        maxFontSizeMultiplier={BRAND_LABEL.scaleCap}
        style={[styles.text, {color: labelColor}]}>
        {keepAllChildren(label)}
      </RNText>
      <View style={kakao ? styles.kakaoBalance : apple ? styles.appleBalance : styles.gBalance} />
    </Pressable>
  );
}

// 카카오·구글·Apple 공식 가이드 버튼 모서리(12). 우리 반경 4단(v5)과 상관없이 브랜드 가이드를 따른다
const BRAND_RADIUS = 12;

const styles = StyleSheet.create({
  base: {minHeight: SOCIAL_MIN_HEIGHT, width: '100%', alignSelf: 'stretch', borderRadius: BRAND_RADIUS, flexDirection: 'row', alignItems: 'center', paddingVertical: 8},
  kakao: {backgroundColor: brand.kakaoYellow, paddingHorizontal: 16},
  google: {backgroundColor: brand.googleSurface, borderWidth: 1, borderColor: brand.googleBorder, paddingHorizontal: 12},
  apple: {backgroundColor: '#000000', paddingHorizontal: 16},
  off: {opacity: 0.6},
  g: {width: 24, height: 24, marginRight: 10},
  text: {flex: 1, textAlign: 'center', fontSize: BRAND_LABEL.fontSize, lineHeight: BRAND_LABEL.lineHeight, fontWeight: BRAND_LABEL.fontWeight},
  kakaoBalance: {width: BRAND_LABEL.fontSize},
  appleBalance: {width: 20},
  gBalance: {width: 34},
});
