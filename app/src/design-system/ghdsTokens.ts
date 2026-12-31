/**
 * 가화만사성 디자인·모션 시스템 정본 토큰 (GHDS v1.2 — Heirloom Senior Warmth Design System).
 * - 100% 비-상업 순수 디자인 시스템 SSOT 모듈로 부모 화면과 자녀 화면 모두에서 안전하게 참조한다.
 * - OKLCH 지각 균일 좌표와 sRGB Hex 정본 값을 2종 테마(hanji / nightOled)로 동시 제공한다.
 * - 시니어 접근성 불변식(18pt+ / 권장 20pt+, 48dp+ 터치, >= 12dp 간격, 2.0x 폰트 스케일링, 0px 톤 리프트 표면)을 코드 레벨에서 고정한다.
 */
export const GHDS_VERSION = '1.2.0' as const;

export type GhdsThemeName = 'hanji' | 'nightOled';

export interface GhdsColorToken {
  readonly hex: string;
  readonly oklch: string;
  readonly usage: string;
}

export interface GhdsColorTheme {
  readonly name: GhdsThemeName;
  readonly displayName: string;
  readonly bgPrimary: GhdsColorToken;
  readonly bgSecondary: GhdsColorToken;
  readonly surfaceElevated: GhdsColorToken;
  readonly surfaceRecording: GhdsColorToken;
  readonly surfacePressed: GhdsColorToken;
  readonly surfaceDisabled: GhdsColorToken;
  readonly surfaceError: GhdsColorToken;
  readonly textPrimary: GhdsColorToken;
  readonly textSecondary: GhdsColorToken;
  readonly textMuted: GhdsColorToken;
  readonly textWarm: GhdsColorToken;
  readonly textAccent: GhdsColorToken;
  readonly textOnAccent: GhdsColorToken;
  readonly textDisabled: GhdsColorToken;
  readonly textError: GhdsColorToken;
  readonly accentPrimary: GhdsColorToken;
  readonly accentSurface: GhdsColorToken;
  readonly accentSecondary: GhdsColorToken;
  readonly accentWarmDot: GhdsColorToken;
  readonly voiceAmberCore: GhdsColorToken;
  readonly voiceAmberGlow: GhdsColorToken;
  readonly voiceAmberEmphasis: GhdsColorToken;
  readonly hanjiPetal: GhdsColorToken;
  readonly hanjiSpine: GhdsColorToken;
  readonly inkTrack: GhdsColorToken;
  readonly statusError: GhdsColorToken;
  readonly scrim: string;
}

export const GHDS_THEMES: Record<GhdsThemeName, GhdsColorTheme> = {
  hanji: {
    name: 'hanji',
    displayName: 'Warm Hanji Heirloom',
    bgPrimary: {
      hex: '#F5EFE6',
      oklch: 'oklch(0.9543 0.0136 78.3)',
      usage: '주 배경 코튼 한지 표면',
    },
    bgSecondary: {
      hex: '#EBE2D5',
      oklch: 'oklch(0.9164 0.0200 77.3)',
      usage: '면지 매트 톤 리프트 표면 (0px 보더)',
    },
    surfaceElevated: {
      hex: '#FAF6F0',
      oklch: 'oklch(0.9746 0.0090 78.3)',
      usage: '따뜻한 한지 크림 카드 및 낙관 위 글자 배경',
    },
    surfaceRecording: {
      hex: '#F5EAE4',
      oklch: 'oklch(0.9440 0.0144 50.8)',
      usage: '음성 녹음·재생 중 부드러운 온기 리프트 표면',
    },
    surfacePressed: {
      hex: '#E3D9CA',
      oklch: 'oklch(0.8892 0.0230 78.2)',
      usage: '누름 상태 한지 눌림 톤',
    },
    surfaceDisabled: {
      hex: '#E3D9CA',
      oklch: 'oklch(0.8892 0.0230 78.2)',
      usage: '비활성 상태 정적 종이 표면',
    },
    surfaceError: {
      hex: '#F7E6E2',
      oklch: 'oklch(0.9374 0.0194 33.4)',
      usage: '부드러운 오류 안내 배경',
    },
    textPrimary: {
      hex: '#231D19',
      oklch: 'oklch(0.2363 0.0120 55.7)',
      usage: '먹빛 에스프레소 주 본문 및 제목',
    },
    textSecondary: {
      hex: '#433931',
      oklch: 'oklch(0.3526 0.0195 60.8)',
      usage: '보조 메타 및 안내 문구',
    },
    textMuted: {
      hex: '#3E342C',
      oklch: 'oklch(0.3332 0.0198 60.7)',
      usage: '면지 매트 위 보조 본문',
    },
    textWarm: {
      hex: '#FAF6F0',
      oklch: 'oklch(0.9746 0.0090 78.3)',
      usage: '먹빛 또는 매화 적갈 표면 위 밝은 크림 글자',
    },
    textAccent: {
      hex: '#682312',
      oklch: 'oklch(0.3587 0.1031 35.0)',
      usage: '매화 잉크 강조 제목 및 활성 상태 텍스트',
    },
    textOnAccent: {
      hex: '#FAF6F0',
      oklch: 'oklch(0.9746 0.0090 78.3)',
      usage: '매화 적갈 주 강조 버튼·낙관 위 텍스트',
    },
    textDisabled: {
      hex: '#4A4038',
      oklch: 'oklch(0.3792 0.0192 60.8)',
      usage: '비활성 상태 고대비 안내 글자',
    },
    textError: {
      hex: '#6E180C',
      oklch: 'oklch(0.3560 0.1217 31.2)',
      usage: '오류 안내 텍스트',
    },
    accentPrimary: {
      hex: '#762A18',
      oklch: 'oklch(0.3943 0.1110 34.6)',
      usage: '매화 적갈 주 강조·밀랍 낙관 인장',
    },
    accentSurface: {
      hex: '#762A18',
      oklch: 'oklch(0.3943 0.1110 34.6)',
      usage: '주 강조 캡슐 배경',
    },
    accentSecondary: {
      hex: '#56614E',
      oklch: 'oklch(0.4773 0.0327 132.2)',
      usage: '솔잎 보조 장식 및 면지 꽃잎',
    },
    accentWarmDot: {
      hex: '#A8462E',
      oklch: 'oklch(0.5201 0.1349 35.0)',
      usage: '비텍스트 밀랍 방점 및 진행선 포인트',
    },
    voiceAmberCore: {
      hex: '#8C4718',
      oklch: 'oklch(0.4761 0.1101 50.6)',
      usage: '어르신 음성 호박빛 호흡 중심 점 및 내부 링',
    },
    voiceAmberGlow: {
      hex: '#7A431D',
      oklch: 'oklch(0.4428 0.0915 52.5)',
      usage: '호박빛 호흡 외곽 파동 링',
    },
    voiceAmberEmphasis: {
      hex: '#9B5624',
      oklch: 'oklch(0.5253 0.1109 53.2)',
      usage: '호박빛 음성 강조 아이콘 및 비텍스트 하이라이트',
    },
    hanjiPetal: {
      hex: '#78634B',
      oklch: 'oklch(0.5138 0.0448 70.3)',
      usage: '닥나무 면지 종이꽃 비텍스트 조각',
    },
    hanjiSpine: {
      hex: '#5D4A36',
      oklch: 'oklch(0.4234 0.0404 67.8)',
      usage: '한지 책등 전개 음영',
    },
    inkTrack: {
      hex: '#786652',
      oklch: 'oklch(0.5220 0.0378 69.8)',
      usage: '만년필 잉크 고대비 진행 트랙 및 구분선',
    },
    statusError: {
      hex: '#7A1C10',
      oklch: 'oklch(0.3838 0.1305 30.8)',
      usage: '오류 아이콘 및 상태 표시기',
    },
    scrim: 'rgba(35, 29, 25, 0.56)',
  },
  nightOled: {
    name: 'nightOled',
    displayName: 'Night True Black OLED',
    bgPrimary: {
      hex: '#000000',
      oklch: 'oklch(0.0000 0.0000 0.0)',
      usage: '순수 블랙 야간 탁상 액자 배경 (눈부심·번인 최소화)',
    },
    bgSecondary: {
      hex: '#12100E',
      oklch: 'oklch(0.1747 0.0052 67.5)',
      usage: '야간 카드 표면',
    },
    surfaceElevated: {
      hex: '#120B07',
      oklch: 'oklch(0.1576 0.0151 53.0)',
      usage: '야간 OLED 웜 보조 표면',
    },
    surfaceRecording: {
      hex: '#1E120C',
      oklch: 'oklch(0.1964 0.0232 47.5)',
      usage: '야간 음성 녹음·재생 온기 표면',
    },
    surfacePressed: {
      hex: '#1F1814',
      oklch: 'oklch(0.2161 0.0136 51.4)',
      usage: '야간 누름 상태 표면',
    },
    surfaceDisabled: {
      hex: '#1B1815',
      oklch: 'oklch(0.2114 0.0075 67.4)',
      usage: '야간 비활성 카드 표면',
    },
    surfaceError: {
      hex: '#24100D',
      oklch: 'oklch(0.2017 0.0345 29.5)',
      usage: '야간 오류 안내 배경',
    },
    textPrimary: {
      hex: '#F3EAE0',
      oklch: 'oklch(0.9414 0.0166 70.5)',
      usage: '야간 주 본문',
    },
    textSecondary: {
      hex: '#DE9A78',
      oklch: 'oklch(0.7449 0.0944 47.4)',
      usage: '야간 보조 메타 및 날짜',
    },
    textMuted: {
      hex: '#D6C5B5',
      oklch: 'oklch(0.8332 0.0291 65.7)',
      usage: '야간 보조 안내 문구',
    },
    textWarm: {
      hex: '#F0D5C2',
      oklch: 'oklch(0.8904 0.0396 57.3)',
      usage: '야간 큰글씨 자막',
    },
    textAccent: {
      hex: '#E89872',
      oklch: 'oklch(0.7516 0.1096 46.0)',
      usage: '야간 호박빛 대형 시계 및 포커스 텍스트',
    },
    textOnAccent: {
      hex: '#F5B896',
      oklch: 'oklch(0.8304 0.0846 50.3)',
      usage: '야간 다크 앰버 캡슐 위 텍스트',
    },
    textDisabled: {
      hex: '#B7A89A',
      oklch: 'oklch(0.7405 0.0263 65.5)',
      usage: '야간 비활성 고대비 텍스트',
    },
    textError: {
      hex: '#FFABA0',
      oklch: 'oklch(0.8201 0.1010 27.7)',
      usage: '야간 오류 안내 텍스트',
    },
    accentPrimary: {
      hex: '#E89872',
      oklch: 'oklch(0.7516 0.1096 46.0)',
      usage: '호박빛 야간 시계·포커스·활성 링',
    },
    accentSurface: {
      hex: '#26170F',
      oklch: 'oklch(0.2220 0.0286 48.9)',
      usage: '야간 단일 조각형 캡슐 배경',
    },
    accentSecondary: {
      hex: '#9EB093',
      oklch: 'oklch(0.7352 0.0455 133.6)',
      usage: '야간 솔잎 보조 장식',
    },
    accentWarmDot: {
      hex: '#F0A882',
      oklch: 'oklch(0.7921 0.0996 48.7)',
      usage: '야간 비텍스트 방점',
    },
    voiceAmberCore: {
      hex: '#E89872',
      oklch: 'oklch(0.7516 0.1096 46.0)',
      usage: '야간 음성 호흡 코어',
    },
    voiceAmberGlow: {
      hex: '#D4855E',
      oklch: 'oklch(0.6909 0.1112 46.6)',
      usage: '야간 음성 호흡 외곽 링',
    },
    voiceAmberEmphasis: {
      hex: '#F5B896',
      oklch: 'oklch(0.8304 0.0846 50.3)',
      usage: '야간 음성 강조 하이라이트',
    },
    hanjiPetal: {
      hex: '#C9B49C',
      oklch: 'oklch(0.7815 0.0409 70.9)',
      usage: '야간 절제 종이꽃 조각',
    },
    hanjiSpine: {
      hex: '#B89F84',
      oklch: 'oklch(0.7176 0.0478 69.1)',
      usage: '야간 한지 책등 여운',
    },
    inkTrack: {
      hex: '#8F7A67',
      oklch: 'oklch(0.5938 0.0382 64.1)',
      usage: '야간 고대비 진행 트랙',
    },
    statusError: {
      hex: '#FF8C7D',
      oklch: 'oklch(0.7619 0.1420 28.6)',
      usage: '야간 오류 상태 아이콘',
    },
    scrim: 'rgba(0, 0, 0, 0.72)',
  },
} as const;

export function getGhdsTheme(theme?: GhdsThemeName | null): GhdsColorTheme {
  if (theme === 'nightOled') {
    return GHDS_THEMES.nightOled;
  }
  return GHDS_THEMES.hanji;
}

export const GHDS_COLORS = {
  hanji: {
    bgPrimary: GHDS_THEMES.hanji.bgPrimary.hex,
    bgSecondary: GHDS_THEMES.hanji.bgSecondary.hex,
    surfaceElevated: GHDS_THEMES.hanji.surfaceElevated.hex,
    surfaceRecording: GHDS_THEMES.hanji.surfaceRecording.hex,
    surfacePressed: GHDS_THEMES.hanji.surfacePressed.hex,
    surfaceDisabled: GHDS_THEMES.hanji.surfaceDisabled.hex,
    surfaceError: GHDS_THEMES.hanji.surfaceError.hex,
    textPrimary: GHDS_THEMES.hanji.textPrimary.hex,
    textSecondary: GHDS_THEMES.hanji.textSecondary.hex,
    textMuted: GHDS_THEMES.hanji.textMuted.hex,
    textWarm: GHDS_THEMES.hanji.textWarm.hex,
    textAccent: GHDS_THEMES.hanji.textAccent.hex,
    textOnAccent: GHDS_THEMES.hanji.textOnAccent.hex,
    textDisabled: GHDS_THEMES.hanji.textDisabled.hex,
    textError: GHDS_THEMES.hanji.textError.hex,
    accentPrimary: GHDS_THEMES.hanji.accentPrimary.hex,
    accentSurface: GHDS_THEMES.hanji.accentSurface.hex,
    accentSecondary: GHDS_THEMES.hanji.accentSecondary.hex,
    accentWarmDot: GHDS_THEMES.hanji.accentWarmDot.hex,
    voiceAmberCore: GHDS_THEMES.hanji.voiceAmberCore.hex,
    voiceAmberGlow: GHDS_THEMES.hanji.voiceAmberGlow.hex,
    voiceAmberEmphasis: GHDS_THEMES.hanji.voiceAmberEmphasis.hex,
    hanjiPetal: GHDS_THEMES.hanji.hanjiPetal.hex,
    hanjiSpine: GHDS_THEMES.hanji.hanjiSpine.hex,
    inkTrack: GHDS_THEMES.hanji.inkTrack.hex,
    statusError: GHDS_THEMES.hanji.statusError.hex,
    scrim: GHDS_THEMES.hanji.scrim,
  },
  nightOled: {
    bgPrimary: GHDS_THEMES.nightOled.bgPrimary.hex,
    bgSecondary: GHDS_THEMES.nightOled.bgSecondary.hex,
    surfaceElevated: GHDS_THEMES.nightOled.surfaceElevated.hex,
    surfaceRecording: GHDS_THEMES.nightOled.surfaceRecording.hex,
    surfacePressed: GHDS_THEMES.nightOled.surfacePressed.hex,
    surfaceDisabled: GHDS_THEMES.nightOled.surfaceDisabled.hex,
    surfaceError: GHDS_THEMES.nightOled.surfaceError.hex,
    textPrimary: GHDS_THEMES.nightOled.textPrimary.hex,
    textSecondary: GHDS_THEMES.nightOled.textSecondary.hex,
    textMuted: GHDS_THEMES.nightOled.textMuted.hex,
    textWarm: GHDS_THEMES.nightOled.textWarm.hex,
    textAccent: GHDS_THEMES.nightOled.textAccent.hex,
    textOnAccent: GHDS_THEMES.nightOled.textOnAccent.hex,
    textDisabled: GHDS_THEMES.nightOled.textDisabled.hex,
    textError: GHDS_THEMES.nightOled.textError.hex,
    accentPrimary: GHDS_THEMES.nightOled.accentPrimary.hex,
    accentSurface: GHDS_THEMES.nightOled.accentSurface.hex,
    accentSecondary: GHDS_THEMES.nightOled.accentSecondary.hex,
    accentWarmDot: GHDS_THEMES.nightOled.accentWarmDot.hex,
    voiceAmberCore: GHDS_THEMES.nightOled.voiceAmberCore.hex,
    voiceAmberGlow: GHDS_THEMES.nightOled.voiceAmberGlow.hex,
    voiceAmberEmphasis: GHDS_THEMES.nightOled.voiceAmberEmphasis.hex,
    hanjiPetal: GHDS_THEMES.nightOled.hanjiPetal.hex,
    hanjiSpine: GHDS_THEMES.nightOled.hanjiSpine.hex,
    inkTrack: GHDS_THEMES.nightOled.inkTrack.hex,
    statusError: GHDS_THEMES.nightOled.statusError.hex,
    scrim: GHDS_THEMES.nightOled.scrim,
  },
} as const;

export const GHDS_TYPOGRAPHY = {
  families: {
    serif: 'MaruBuri',
    sans: 'Pretendard',
  },
  invariants: {
    elderMinFontSizePt: 18,
    elderRecommendedBodyPt: 20,
    elderMaxFontScale: 2.0,
    elderFixedChromeMaxFontScale: 1.5,
    childMaxFontScale: 1.5,
    sealGlyphMaxFontScale: 1.2,
  },
  roles: {
    nightClock: {
      fontSize: 64,
      lineHeight: 68,
      letterSpacing: -2.24,
      fontKey: 'sansSemiBold',
      maxFontSizeMultiplier: 1.5,
    },
    elderDisplay: {
      fontSize: 29,
      lineHeight: 38,
      letterSpacing: -0.87,
      fontKey: 'serifSemiBold',
      maxFontSizeMultiplier: 2.0,
    },
    elderTitleLarge: {
      fontSize: 30,
      lineHeight: 40,
      letterSpacing: -0.6,
      fontKey: 'serifBold',
      maxFontSizeMultiplier: 1.5,
    },
    elderTitleCompact: {
      fontSize: 28,
      lineHeight: 38,
      letterSpacing: -0.56,
      fontKey: 'serifBold',
      maxFontSizeMultiplier: 1.5,
    },
    elderCodeDisplay: {
      fontSize: 52,
      lineHeight: 64,
      letterSpacing: 6,
      fontKey: 'sansBold',
      maxFontSizeMultiplier: 1.5,
    },
    elderCodeDisplayOneLine: {
      fontSize: 52,
      lineHeight: 64,
      letterSpacing: 1,
      fontKey: 'sansBold',
      maxFontSizeMultiplier: 1.2,
    },
    elderTitle: {
      fontSize: 22,
      lineHeight: 30,
      letterSpacing: -0.44,
      fontKey: 'serifBold',
      maxFontSizeMultiplier: 2.0,
    },
    elderHeading: {
      fontSize: 20,
      lineHeight: 28,
      letterSpacing: -0.3,
      fontKey: 'serifBold',
      maxFontSizeMultiplier: 2.0,
    },
    elderStatus: {
      fontSize: 20,
      lineHeight: 29,
      letterSpacing: -0.2,
      fontKey: 'sansSemiBold',
      maxFontSizeMultiplier: 2.0,
    },
    elderBody: {
      fontSize: 20,
      lineHeight: 29,
      letterSpacing: -0.2,
      fontKey: 'sansRegular',
      maxFontSizeMultiplier: 2.0,
    },
    elderSerifBody: {
      fontSize: 20,
      lineHeight: 28,
      letterSpacing: -0.2,
      fontKey: 'serifRegular',
      maxFontSizeMultiplier: 2.0,
    },
    elderButton: {
      fontSize: 20,
      lineHeight: 26,
      letterSpacing: -0.3,
      fontKey: 'sansSemiBold',
      maxFontSizeMultiplier: 2.0,
    },
    elderMeta: {
      fontSize: 18,
      lineHeight: 26,
      letterSpacing: -0.15,
      fontKey: 'sansMedium',
      maxFontSizeMultiplier: 2.0,
    },
    childTitle: {
      fontSize: 16,
      lineHeight: 23,
      letterSpacing: -0.25,
      fontKey: 'serifBold',
      maxFontSizeMultiplier: 1.5,
    },
    childSubtitle: {
      fontSize: 16,
      lineHeight: 24,
      letterSpacing: -0.15,
      fontKey: 'sansRegular',
      maxFontSizeMultiplier: 2.0,
    },
    childStatus: {
      fontSize: 15,
      lineHeight: 22,
      letterSpacing: -0.15,
      fontKey: 'sansSemiBold',
      maxFontSizeMultiplier: 1.5,
    },
    childBody: {
      fontSize: 14,
      lineHeight: 21,
      letterSpacing: -0.1,
      fontKey: 'sansRegular',
      maxFontSizeMultiplier: 1.5,
    },
    childMetaLabel: {
      fontSize: 13.5,
      lineHeight: 20,
      letterSpacing: -0.1,
      fontKey: 'sansSemiBold',
      maxFontSizeMultiplier: 1.5,
    },
    childCaption: {
      fontSize: 13,
      lineHeight: 19,
      letterSpacing: -0.1,
      fontKey: 'sansMedium',
      maxFontSizeMultiplier: 1.5,
    },
    childSealMicro: {
      fontSize: 12,
      lineHeight: 15,
      letterSpacing: 0,
      fontKey: 'serifSemiBold',
      maxFontSizeMultiplier: 1.5,
    },
    sealGlyph: {
      fontSize: 16,
      lineHeight: 20,
      letterSpacing: 1.5,
      fontKey: 'serifBold',
      maxFontSizeMultiplier: 1.2,
    },
  },
} as const;

export const GHDS_SPACING = {
  gridUnit: 4,
  s1: 4,
  s2: 8,
  s3: 12,
  s35: 14,
  s4: 16,
  s45: 18,
  s5: 20,
  screenPadX: 22,
  s6: 24,
  s8: 32,
  bodyTopInset: 4,
  bodyBottomInset: 8,
  bodyGap: 16,
  touchMin: 48,
  touchChildMin: 48,
  touchChildPrimary: 56,
  touchElderSecondary: 52,
  touchElderPrimary: 58,
  touchElderRecord: 64,
  touchGapMin: 12,
  tabBarHeight: 68,
  orbSlotSizeDp: 84,
  sealClusterSizeDp: 60,
  sealStampSizeDp: 52,
  coreDotSizeDp: 18,
  checkingDotSizeDp: 14,
  edgeCueWidthDp: 4,
  edgeCueInsetDp: 8,
  textColMinWidthDp: 160,
  copyColMinWidthDp: 170,
} as const;

export const GHDS_RADIUS = {
  edgeCue: 2,
  sealMini: 6,
  checkingDot: 7,
  coreDot: 9,
  chip: 10,
  emblem: 11,
  sheet: 12,
  photo: 14,
  tile: 14,
  sealStamp: 14,
  surface: 16,
  oledPhoto: 18,
  row: 18,
  capsule: 999,
} as const;

export const GHDS_ELEVATION = {
  borderlessSurface: {
    borderWidth: 0,
  },
  none: {
    androidElevation: 0,
    webShadow: 'none',
  },
  toneLift: {
    androidElevation: 0,
    webShadow: 'none',
  },
  oledCapsule: {
    androidElevation: 2,
    webShadow: '0px 10px 26px rgba(0, 0, 0, 0.55)',
  },
  emblemSquircle: {
    androidElevation: 3,
    webShadow: '0px 2px 6px rgba(35, 29, 25, 0.14), 0px 10px 24px -6px rgba(35, 29, 25, 0.24)',
  },
  espressoCapsule: {
    androidElevation: 4,
    webShadow: '0px 2px 4px rgba(35, 29, 25, 0.16), 0px 14px 28px -8px rgba(35, 29, 25, 0.26)',
  },
  waxCapsule: {
    androidElevation: 4,
    webShadow: '0px 2px 5px rgba(118, 42, 24, 0.20), 0px 14px 28px -8px rgba(118, 42, 24, 0.28)',
  },
  milestoneCoverCard: {
    androidElevation: 3,
    webShadow: '0px 8px 24px rgba(35, 29, 25, 0.14)',
  },
} as const;

export type GhdsComponentStateName = 'default' | 'pressed' | 'disabled' | 'loading' | 'error';

export interface GhdsComponentStateSpec {
  readonly state: GhdsComponentStateName;
  readonly opacity: number;
  readonly scale: number;
  readonly interactive: boolean;
  readonly surfaceToken: keyof typeof GHDS_COLORS.hanji;
  readonly textToken: keyof typeof GHDS_COLORS.hanji;
  readonly accessibilityBusy: boolean;
  readonly accessibilityDisabled: boolean;
}

export const GHDS_COMPONENT_STATES: Record<GhdsComponentStateName, GhdsComponentStateSpec> = {
  default: {
    state: 'default',
    opacity: 1,
    scale: 1,
    interactive: true,
    surfaceToken: 'surfaceElevated',
    textToken: 'textPrimary',
    accessibilityBusy: false,
    accessibilityDisabled: false,
  },
  pressed: {
    state: 'pressed',
    opacity: 0.88,
    scale: 0.99,
    interactive: true,
    surfaceToken: 'surfacePressed',
    textToken: 'textPrimary',
    accessibilityBusy: false,
    accessibilityDisabled: false,
  },
  disabled: {
    state: 'disabled',
    opacity: 1,
    scale: 1,
    interactive: false,
    surfaceToken: 'surfaceDisabled',
    textToken: 'textDisabled',
    accessibilityBusy: false,
    accessibilityDisabled: true,
  },
  loading: {
    state: 'loading',
    opacity: 1,
    scale: 1,
    interactive: false,
    surfaceToken: 'surfaceRecording',
    textToken: 'textAccent',
    accessibilityBusy: true,
    accessibilityDisabled: true,
  },
  error: {
    state: 'error',
    opacity: 1,
    scale: 1,
    interactive: true,
    surfaceToken: 'surfaceError',
    textToken: 'textError',
    accessibilityBusy: false,
    accessibilityDisabled: false,
  },
} as const;
