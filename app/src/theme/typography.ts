import {Platform, type TextStyle} from 'react-native';

/**
 * 가화만사성 하이브리드 Gate 0 공식 SIL-OFL 로컬 한글 폰트 토큰 (MaruBuri + Pretendard).
 * - 시스템 폴백 0%, 외부 CDN 0%.
 * - Android 네이티브에서는 커스텀 폰트 + fontWeight 동시 지정 시 Roboto 폴백·페이크 볼드가
 *   발생하므로, 굵기별 정본 파일명(assets/fonts/*.ttf|*.otf)으로 직접 매핑하고 fontWeight를 생략한다.
 * - Web/Playwright 실구동 캡처에서는 @font-face 패밀리명('MaruBuri'/'Pretendard') + 수치 weight를 사용한다.
 */
export const HYBRID_FONT_FILES = [
  'MaruBuri-Regular.ttf',
  'MaruBuri-SemiBold.ttf',
  'MaruBuri-Bold.ttf',
  'Pretendard-Regular.otf',
  'Pretendard-Medium.otf',
  'Pretendard-SemiBold.otf',
  'Pretendard-Bold.otf',
] as const;

export const HYBRID_FONT_FAMILIES = {
  serifRegular: 'MaruBuri-Regular',
  serifSemiBold: 'MaruBuri-SemiBold',
  serifBold: 'MaruBuri-Bold',
  sansRegular: 'Pretendard-Regular',
  sansMedium: 'Pretendard-Medium',
  sansSemiBold: 'Pretendard-SemiBold',
  sansBold: 'Pretendard-Bold',
} as const;

export type HybridFontWeightKey =
  | 'serifRegular'
  | 'serifSemiBold'
  | 'serifBold'
  | 'sansRegular'
  | 'sansMedium'
  | 'sansSemiBold'
  | 'sansBold';

const WEB_FONT_MAP: Record<HybridFontWeightKey, {fontFamily: string; fontWeight: TextStyle['fontWeight']}> = {
  serifRegular: {fontFamily: "'MaruBuri', serif", fontWeight: '400'},
  serifSemiBold: {fontFamily: "'MaruBuri', serif", fontWeight: '600'},
  serifBold: {fontFamily: "'MaruBuri', serif", fontWeight: '700'},
  sansRegular: {fontFamily: "'Pretendard', sans-serif", fontWeight: '400'},
  sansMedium: {fontFamily: "'Pretendard', sans-serif", fontWeight: '500'},
  sansSemiBold: {fontFamily: "'Pretendard', sans-serif", fontWeight: '600'},
  sansBold: {fontFamily: "'Pretendard', sans-serif", fontWeight: '700'},
};

/**
 * 플랫폼 정합 폰트 스타일 반환.
 * - Android: 커스텀 폰트 + fontWeight 충돌 방지(fontWeight 생략, 파일명 직접 지정)
 * - iOS: Info.plist UIAppFonts에 등록된 PostScript/패밀리명 직접 지정
 * - Web: 로컬 @font-face('MaruBuri' / 'Pretendard') + 정확한 weight
 */
export function hybridFontStyle(
  key: HybridFontWeightKey,
  platformOs: string = Platform.OS,
): TextStyle {
  if (platformOs === 'web') {
    return WEB_FONT_MAP[key];
  }
  return {
    fontFamily: HYBRID_FONT_FAMILIES[key],
  };
}

export const hybridTypography = {
  serifRegular: (): TextStyle => hybridFontStyle('serifRegular'),
  serifSemiBold: (): TextStyle => hybridFontStyle('serifSemiBold'),
  serifBold: (): TextStyle => hybridFontStyle('serifBold'),
  sansRegular: (): TextStyle => hybridFontStyle('sansRegular'),
  sansMedium: (): TextStyle => hybridFontStyle('sansMedium'),
  sansSemiBold: (): TextStyle => hybridFontStyle('sansSemiBold'),
  sansBold: (): TextStyle => hybridFontStyle('sansBold'),
} as const;
