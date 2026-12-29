// Stage A/v2 한지 에디토리얼 토큰 (FAMILY-ARCHIVE-BIBLE.md 정본 · 전 조합 WCAG AAA >= 8.8:1).
export const stageAColors = {
  paper: '#FAF6F0',
  paperSoft: '#F3ECE1',
  card: '#FFFDF9',
  border: '#E4DACE',
  borderStrong: '#C2B3A0',
  inkPrimary: '#1F1C18',
  inkWalnut: '#3D2614',
  inkMuted: '#43372C',
  pine: '#1F4A32',
  pinePressed: '#173826',
  pineInkOnLight: '#1F4A32',
  sage: '#EBF2EC',
  sageBorder: '#BFD4C4',
  walnut: '#5A3416',
  walnutSoft: '#F4EAE0',
  heart: '#6E1F13',
  heartSoft: '#FDF3EF',
  heartBorder: '#DEB9AE',
  record: '#751F13',
  recordSoft: '#F9ECE9',
  onDark: '#FAF6F0',
  onDarkMuted: '#E6DDD1',
  standbyBg: '#12100E',
  standbySurface: '#1E1A16',
  standbyBorder: '#3B342D',
  standbyActive: '#1F4A32',
  // Apple StandBy Night Mode HIG (23:00~06:30 True Black OLED + 멜라토닌 보호 웜 앰버-레드 시프트, AAA >= 9.2:1)
  standbyNightBg: '#000000',
  standbyNightSurface: '#0B0705',
  standbyNightBorder: '#5A2B18',
  standbyNightActiveBg: '#1A0E08',
  standbyNightInk: '#F4A574',
  standbyNightMuted: '#EB9D70',
  scrim: 'rgba(25, 22, 19, 0.58)',
} as const;

export const stageAFonts = {
  serif: 'Noto Serif KR, NanumMyeongjo, AppleMyungjo, Georgia, serif',
  sans: 'Noto Sans KR, Apple SD Gothic Neo, Malgun Gothic, sans-serif',
} as const;

export const stageARadii = {
  card: 18,
  photo: 16,
  button: 14,
  pill: 12,
  thumb: 12,
} as const;

export const stageASpace = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 20,
  xl: 28,
} as const;
