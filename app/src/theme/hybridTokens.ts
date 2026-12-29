/**
 * 가화만사성 하이브리드 Gate 0 디자인 토큰 정본
 * - 주간 본체: Option B (친밀한 킨포크 · 한지 포토북 — 코튼 한지 #F5EFE6 · 눌린 종이 #EBE2D5 · 에스프레소 월넛 #231D19 · 딥 밀랍 #762A18 · 밀랍 잉크 #682312 · 올리브 세이지 #56614E)
 * - 야간 탁상 액자: Option A True Black OLED (#000000 · 웜 앰버 #E89872 · 크림 자막 #F0D5C2 · 다크 앰버 캡슐 #26170F / #F5B896)
 * - 4대 자동 REJECT 금지선 준수: 1px 폼 박스 0건 · Box-in-Box 0건 · 사진 오버레이 0건 · 전 텍스트 WCAG AAA >= 8.77:1.
 */
export const hybridColors = {
  // Option B Body (Kinfolk Hanji Photobook)
  cottonHanji: '#F5EFE6',       // 주 배경 (코튼 한지)
  pressedPaper: '#EBE2D5',      // 톤 리프트 표면 (눌린 종이, 0px 보더)
  warmCream: '#FAF6F0',         // 밝은 크림 텍스트 / 소프트 카드
  espresso: '#231D19',          // 주 텍스트 & 에스프레소 조각형 캡슐 (14.57:1 on #F5EFE6)
  espressoMeta: '#433931',      // 보조 메타 (9.83:1 on #F5EFE6)
  espressoMetaSoft: '#3E342C',  // 눌린 종이 위 메타 (9.45:1 on #EBE2D5, 10.60:1 on #F5EFE6)
  waxAccent: '#A8462E',         // 비텍스트 밀랍 방점·진행선 점 (텍스트 사용 금지)
  waxCta: '#762A18',            // 딥 밀랍 조각형 주 CTA (9.22:1 with #FAF6F0)
  waxInk: '#682312',            // 밀랍 잉크 텍스트 (10.00:1 on #F5EFE6, 8.91:1 on #EBE2D5)
  oliveSage: '#56614E',         // 올리브 세이지 비텍스트 스와치/보조 장식
  inkTrack: '#D9CEBD',          // 2px 만년필 잉크 진행선 트랙
  recordSoft: '#F5EAE4',        // 녹음 중 부드러운 종이 리프트 (9.67:1 with #682312)

  // Option A Night OLED StandBy
  oledBlack: '#000000',         // True Black OLED
  oledSurface: '#120B07',       // 야간 OLED 보조 표면
  oledAmber: '#E89872',         // 64px 대형 시계 & 야간 강조 (9.17:1 on #000000)
  oledAmberCream: '#F0D5C2',    // 야간 큰글씨 자막 (15.00:1 on #000000)
  oledAmberMeta: '#DE9A78',     // 야간 보조 메타 (8.90:1 on #000000)
  oledAmberPill: '#26170F',     // 야간 단일 조각형 캡슐 배경
  oledAmberPillText: '#F5B896', // 야간 단일 조각형 캡슐 텍스트 (10.05:1 on #26170F)

  scrim: 'rgba(35, 29, 25, 0.56)',
} as const;

export const hybridRadii = {
  capsule: 999,
  photo: 14,
  oledPhoto: 18,
  surface: 16,
  row: 18,
  tile: 14,
} as const;

export const hybridShadows = {
  espressoCapsule: '0px 2px 4px rgba(35, 29, 25, 0.16), 0px 14px 28px -8px rgba(35, 29, 25, 0.26)',
  waxCapsule: '0px 2px 5px rgba(118, 42, 24, 0.20), 0px 14px 28px -8px rgba(118, 42, 24, 0.28)',
  oledCapsule: '0px 10px 26px rgba(0, 0, 0, 0.55)',
  emblemSquircle: '0px 2px 6px rgba(35, 29, 25, 0.14), 0px 10px 24px -6px rgba(35, 29, 25, 0.24)',
} as const;

export const hybridTouch = {
  primaryCapsule: 58,
  gestureMin: 48,
  elderMin: 52,
} as const;
