import {Platform} from 'react-native';
import {hybridColors, hybridRadii} from '../../theme/hybridTokens';
import {HYBRID_FONT_FAMILIES} from '../../theme/typography';

// 하이브리드 Gate 0 정본 토큰 (Option B 킨포크 한지 본체 + Option A True Black OLED 야간 액자 · 전 조합 WCAG AAA >= 8.90:1).
export const stageAColors = {
  paper: hybridColors.cottonHanji,
  paperSoft: hybridColors.pressedPaper,
  card: hybridColors.warmCream,
  border: 'transparent',
  borderStrong: hybridColors.inkTrack,
  inkPrimary: hybridColors.espresso,
  inkWalnut: hybridColors.espresso,
  inkMuted: hybridColors.espressoMetaSoft,
  pine: hybridColors.waxInk,
  pinePressed: '#541B0D',
  pineInkOnLight: hybridColors.waxInk,
  waxCta: hybridColors.waxCta,
  waxAccent: hybridColors.waxAccent,
  olive: hybridColors.oliveSage,
  sage: hybridColors.pressedPaper,
  sageBorder: 'transparent',
  walnut: hybridColors.espresso,
  walnutSoft: hybridColors.pressedPaper,
  record: hybridColors.waxInk,
  recordSoft: hybridColors.recordSoft,
  onDark: hybridColors.warmCream,
  onDarkMuted: '#ECA27E',
  standbyBg: hybridColors.oledBlack,
  standbySurface: hybridColors.oledSurface,
  standbyBorder: 'transparent',
  standbyActive: hybridColors.oledAmberPill,
  standbyAmber: hybridColors.oledAmber,
  standbyCream: hybridColors.oledAmberCream,
  standbyMeta: hybridColors.oledAmberMeta,
  standbyPillText: hybridColors.oledAmberPillText,
  scrim: hybridColors.scrim,
} as const;

export const stageAFonts = {
  serif: Platform.OS === 'web' ? "'MaruBuri', serif" : HYBRID_FONT_FAMILIES.serifSemiBold,
  serifRegular: Platform.OS === 'web' ? "'MaruBuri', serif" : HYBRID_FONT_FAMILIES.serifRegular,
  serifBold: Platform.OS === 'web' ? "'MaruBuri', serif" : HYBRID_FONT_FAMILIES.serifBold,
  sans: Platform.OS === 'web' ? "'Pretendard', sans-serif" : HYBRID_FONT_FAMILIES.sansRegular,
  sansMedium: Platform.OS === 'web' ? "'Pretendard', sans-serif" : HYBRID_FONT_FAMILIES.sansMedium,
  sansSemiBold: Platform.OS === 'web' ? "'Pretendard', sans-serif" : HYBRID_FONT_FAMILIES.sansSemiBold,
  sansBold: Platform.OS === 'web' ? "'Pretendard', sans-serif" : HYBRID_FONT_FAMILIES.sansBold,
} as const;

export const stageARadii = {
  card: hybridRadii.surface,
  photo: hybridRadii.photo,
  button: hybridRadii.capsule,
  pill: hybridRadii.surface,
  thumb: hybridRadii.tile,
} as const;

export const stageASpace = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 20,
  xl: 28,
} as const;
