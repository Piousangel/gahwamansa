import type {ImageSourcePropType} from 'react-native';
import {STAGE_A_PHOTOS} from '../data/stageADemoData';
import {HYBRID_FONT_FAMILIES} from '../theme/typography';
import type {
  MagazineCoverPage,
  MagazineCoverPaletteMeta,
  MagazineCoverThemeMeta,
  MagazineSeasonId,
  MonthlyMagazineDocument,
} from './magazineLayoutCore';
import {POD_A5_BLEED_SPEC, type PodCmykSwatch} from './podPdfCore';
import {
  SUNDAY_EXTRA_FORBIDDEN_TERMS,
  SUNDAY_FORBIDDEN_WORDS_38,
  auditSundayStoryCopy,
} from './sundayStoryPolicy';

export type MilestoneBookletId = 'seollal' | 'parents_day' | 'chuseok' | 'birthday';

export interface MilestoneCoverTypographySpec {
  readonly titleFontFamily: string;
  readonly verticalFontFamily: string;
  readonly bodyFontFamily: string;
  readonly orientation: 'editorial-large-print-with-vertical-seal';
}

export interface MilestoneBookletCoverTheme {
  readonly id: MilestoneBookletId;
  readonly label: string;
  readonly shortBadge: string;
  readonly seasonId: MagazineSeasonId;
  readonly verticalTitle: string;
  readonly sealStamp: string;
  readonly defaultTitle: string;
  readonly defaultSubtitle: string;
  readonly defaultDedication: string;
  readonly editorialToneNote: string;
  readonly paperColophon: string;
  readonly recommendationReason: string;
  readonly heroPhoto: ImageSourcePropType;
  readonly heroPhotoAlt: string;
  readonly palette: MagazineCoverPaletteMeta;
  readonly typography: MilestoneCoverTypographySpec;
  readonly cmykSwatches: readonly PodCmykSwatch[];
}

export interface MilestoneRecommendationOptions {
  readonly tzOffsetMin?: number;
  readonly birthdayMonth?: number;
  readonly birthdayDay?: number;
  readonly now?: Date | number;
}

export interface MilestoneRecommendation {
  readonly milestoneId: MilestoneBookletId;
  readonly theme: MilestoneBookletCoverTheme;
  readonly referenceYear: number;
  readonly referenceMonth: number;
  readonly referenceDay: number;
  readonly targetYear: number;
  readonly reason: string;
  readonly usedFallbackDate: boolean;
}

export interface MilestoneBookletCoverOptions {
  readonly familyName?: unknown;
  readonly year?: unknown;
  readonly referenceDate?: Date | number | string | null;
  readonly dedication?: unknown;
  readonly title?: unknown;
  readonly subtitle?: unknown;
  readonly heroPhoto?: ImageSourcePropType;
  readonly heroPhotoAlt?: unknown;
  readonly tzOffsetMin?: number;
  readonly now?: Date | number;
}

export interface MilestonePodPrintMeta {
  readonly formatName: string;
  readonly pageCount: 16;
  readonly trimWidthMm: number;
  readonly trimHeightMm: number;
  readonly bleedMm: number;
  readonly bodyFontPt: 20;
  readonly paperStock: string;
  readonly cmykSwatches: readonly PodCmykSwatch[];
}

export interface MilestoneBookletCoverSpec {
  readonly milestoneId: MilestoneBookletId;
  readonly theme: MilestoneBookletCoverTheme;
  readonly year: number;
  readonly familyName: string;
  readonly issueLabel: string;
  readonly verticalTitle: string;
  readonly sealStamp: string;
  readonly title: string;
  readonly subtitle: string;
  readonly dedication: string;
  readonly heroPhoto: ImageSourcePropType;
  readonly heroPhotoAlt: string;
  readonly paperSpecLabel: string;
  readonly singleCopyNotice: string;
  readonly podPrintMeta: MilestonePodPrintMeta;
  readonly magazineCoverMeta: MagazineCoverThemeMeta;
}

export interface MilestoneCoverCopyAuditResult {
  readonly passed: boolean;
  readonly hits: readonly string[];
}

const DEFAULT_KST_OFFSET_MIN = 540;
const MIN_TZ_OFFSET_MIN = -720;
const MAX_TZ_OFFSET_MIN = 840;
const MIN_SAFE_EPOCH_MS = 0; // 1970-01-01T00:00:00Z
const MAX_SAFE_EPOCH_MS = 4_102_444_800_000; // 2100-01-01T00:00:00Z
const MIN_SAFE_YEAR = 1970;
const MAX_SAFE_YEAR = 2100;

const MAX_FAMILY_NAME_CHARS = 32;
const MAX_TITLE_CHARS = 48;
const MAX_SUBTITLE_CHARS = 80;
const MAX_DEDICATION_CHARS = 120;
const MAX_ALT_CHARS = 80;

// 한국 설날(음력 1월 1일) · 추석(음력 8월 15일) 양력 정본표 (2020~2035)
const SEOLLAL_SOLAR_DATES: Readonly<Record<number, readonly [number, number]>> = {
  2020: [1, 25],
  2021: [2, 12],
  2022: [2, 1],
  2023: [1, 22],
  2024: [2, 10],
  2025: [1, 29],
  2026: [2, 17],
  2027: [2, 6],
  2028: [1, 26],
  2029: [2, 13],
  2030: [2, 3],
  2031: [1, 23],
  2032: [2, 11],
  2033: [1, 31],
  2034: [2, 19],
  2035: [2, 8],
};

const CHUSEOK_SOLAR_DATES: Readonly<Record<number, readonly [number, number]>> = {
  2020: [10, 1],
  2021: [9, 21],
  2022: [9, 10],
  2023: [9, 29],
  2024: [9, 17],
  2025: [10, 6],
  2026: [9, 25],
  2027: [9, 15],
  2028: [10, 3],
  2029: [9, 22],
  2030: [9, 12],
  2031: [10, 1],
  2032: [9, 19],
  2033: [9, 8],
  2034: [9, 27],
  2035: [9, 16],
};

// PII · 외부 링크(프로토콜 · www · bare/콜론 도메인 · 쿼리 · 구두점/이모지 후속 · 단축 TLD · 공백/유니코드 대시 구분 포함) 전면 차단 정규식
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+/g;
const PROTOCOL_OR_WWW_URL_RE = /(?:https?:\/\/|www\.)[^\s<>"')\u0021\uFF01\uD800-\uDFFF가-힣]+/gi;
const BARE_OR_COLON_DOMAIN_URL_RE =
  /(^|[^a-zA-Z0-9._%+-])(?:[a-zA-Z0-9-]+\.)+(?:com|net|org|kr|co\.kr|go\.kr|or\.kr|io|ly|me|app|dev|xyz|shop|site|link|info|biz|co|be|ai|gg|tv|to|gl|cc|us|uk|jp|cn|edu|gov)(?:(?:\/|\?|#)[^\s<>"')\u0021\uFF01\uD800-\uDFFF가-힣]*)?(?=$|[^a-zA-Z0-9-])/gi;
const RRN_DASH_RE = /(^|[^0-9])(\d{6}\s*[-\u2010-\u2015\u2212]\s*[1-8]\d{6})(?![0-9])/g;
const RRN_SPACE_RE =
  /(^|[^0-9])(\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s+[1-8]\d{6})(?![0-9])/g;
const RRN_COMPACT_RE =
  /(^|[^0-9])(\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[1-8]\d{6})(?![0-9])/g;
const INTL_KR_PHONE_RE =
  /(^|[^0-9+])(?:\+|00)82[\s.\-\u2010-\u2015\u2212]*(?:\(0\)|0)?[\s.\-\u2010-\u2015\u2212]*(?:1[016789]|2|[3-6]\d)(?:\s*[-\u2010-\u2015\u2212.]\s*|\s+)?\d{3,4}(?:\s*[-\u2010-\u2015\u2212.]\s*|\s+)?\d{4}(?![0-9])/g;
const KOREAN_MOBILE_RE =
  /(^|[^0-9])(01[016789](?:\s*[-\u2010-\u2015\u2212.]\s*|\s+)?\d{3,4}(?:\s*[-\u2010-\u2015\u2212.]\s*|\s+)?\d{4})(?![0-9])/g;
const KOREAN_LANDLINE_RE =
  /(^|[^0-9])(0(?:2|[3-6]\d)(?:\s*[-\u2010-\u2015\u2212.]\s*|\s+)?\d{3,4}(?:\s*[-\u2010-\u2015\u2212.]\s*|\s+)?\d{4})(?![0-9])/g;
const CARD_NUMBER_RE =
  /(^|[^0-9])(\d{4}(?:\s*[-\u2010-\u2015\u2212]\s*|\s+)\d{4}(?:\s*[-\u2010-\u2015\u2212]\s*|\s+)\d{4}(?:\s*[-\u2010-\u2015\u2212]\s*|\s+)\d{4})(?![0-9])/g;
const BANK_DELIMITED_RE =
  /(^|[^0-9])(\d{3,4}(?:\s*[-\u2010-\u2015\u2212]\s*|\s+)\d{2,6}(?:\s*[-\u2010-\u2015\u2212]\s*|\s+)\d{4,7}(?:(?:\s*[-\u2010-\u2015\u2212]\s*|\s+)\d{1,3})?)(?![0-9])/g;
const BANK_OR_CARD_COMPACT_RE = /(^|[^0-9])(\d{10,16})(?![0-9])/g;

const ALL_FORBIDDEN_TOKENS: readonly string[] = [
  ...SUNDAY_FORBIDDEN_WORDS_38,
  ...SUNDAY_EXTRA_FORBIDDEN_TERMS,
];

const EDITORIAL_TYPOGRAPHY: MilestoneCoverTypographySpec = {
  titleFontFamily: HYBRID_FONT_FAMILIES.serifBold,
  verticalFontFamily: HYBRID_FONT_FAMILIES.serifSemiBold,
  bodyFontFamily: HYBRID_FONT_FAMILIES.sansRegular,
  orientation: 'editorial-large-print-with-vertical-seal',
};

/**
 * 한국 가족 4대 기념일(설날 · 어버이날 · 추석 · 생신) 특별 16쪽 한지 표지 정본 테마.
 * - 2.0x 시니어 가독성을 위해 본문·표지 제호는 가로 큰글씨로 배치하고, 2글자 세로 낙관 인장(sealStamp)을 결합한다.
 * - 전 텍스트 조합 >= 8.36:1, 전 비텍스트 UI(알파 합성 포함) >= 4.19:1 보장.
 */
export const MILESTONE_BOOKLET_COVERS: readonly MilestoneBookletCoverTheme[] = [
  {
    id: 'seollal',
    label: '설날',
    shortBadge: '설날 특별판',
    seasonId: 'winter',
    verticalTitle: '새해 첫 장',
    sealStamp: '설\n날',
    defaultTitle: '새해의 첫 장, 우리 집 이야기',
    defaultSubtitle: '정갈한 한지 위에 온 식구의 새해 인사와 웃음을 엮은 16쪽 소책자',
    defaultDedication: '새해에도 건강하고 평안한 나날을 기원하며 온 가족의 마음을 한 권에 담았습니다',
    editorialToneNote: '동백 먹빛 · 한지 아이보리',
    paperColophon: 'A5 16쪽 무광 코튼 한지 · 큰글씨 20pt 명조 · 단권 제작',
    recommendationReason: '다가오는 설날, 세배와 함께 부모님께 건네기 좋은 새해 첫 권이에요',
    heroPhoto: STAGE_A_PHOTOS.sundayMorningTeacup,
    heroPhotoAlt: '새해 아침 햇살과 따뜻한 찻잔이 놓인 가족 식탁 사진',
    palette: {
      surface: '#FAF6F0',
      innerMat: '#EFE7DC',
      titleInk: '#231D19',
      bodyInk: '#3B312A',
      accentInk: '#682312',
      sealBg: '#762A18',
      sealInk: '#FAF6F0',
      spineAccent: '#231D19',
      ornamentStroke: '#762A18',
      ornamentAlpha: 0.85,
    },
    typography: EDITORIAL_TYPOGRAPHY,
    cmykSwatches: [
      {name: 'seollalHanjiIvory', hex: '#FAF6F0', cmyk: [2, 3, 6, 0], usage: '설날 한지 아이보리 바탕'},
      {name: 'camelliaInk', hex: '#231D19', cmyk: [0, 0, 0, 94], usage: '설날 동백 먹빛 제목'},
      {name: 'camelliaSeal', hex: '#762A18', cmyk: [22, 82, 90, 32], usage: '설날 동백 인장 포인트'},
    ],
  },
  {
    id: 'parents_day',
    label: '어버이날',
    shortBadge: '어버이날 특별판',
    seasonId: 'spring',
    verticalTitle: '감사의 한 권',
    sealStamp: '감\n사',
    defaultTitle: '고마운 마음을 한 권에 담아',
    defaultSubtitle: '오월의 따스한 빛과 가족의 목소리를 큰 글씨 면지에 정성껏 엮었습니다',
    defaultDedication: '늘 곁에서 든든한 버팀목이 되어 주신 부모님께 감사의 마음을 전합니다',
    editorialToneNote: '매화 적갈 · 코튼 면지',
    paperColophon: 'A5 16쪽 무광 코튼 한지 · 큰글씨 20pt 명조 · 단권 제작',
    recommendationReason: '다가오는 어버이날, 카네이션 곁에 놓아드리기 좋은 감사 한 권이에요',
    heroPhoto: STAGE_A_PHOTOS.motherDaughterTangerines,
    heroPhotoAlt: '따뜻한 거실에서 가족이 함께 미소 짓는 사진',
    palette: {
      surface: '#F5EFE6',
      innerMat: '#EAE0D2',
      titleInk: '#682312',
      bodyInk: '#3A2E27',
      accentInk: '#682312',
      sealBg: '#762A18',
      sealInk: '#FAF6F0',
      spineAccent: '#762A18',
      ornamentStroke: '#762A18',
      ornamentAlpha: 0.85,
    },
    typography: EDITORIAL_TYPOGRAPHY,
    cmykSwatches: [
      {name: 'cottonMenji', hex: '#F5EFE6', cmyk: [3, 5, 10, 0], usage: '어버이날 코튼 면지 바탕'},
      {name: 'plumCrimson', hex: '#762A18', cmyk: [22, 82, 90, 32], usage: '어버이날 매화 적갈 인장·책등'},
      {name: 'walnutBody', hex: '#3A2E27', cmyk: [0, 0, 0, 86], usage: '어버이날 큰글씨 본문'},
    ],
  },
  {
    id: 'chuseok',
    label: '추석',
    shortBadge: '추석 특별판',
    seasonId: 'autumn',
    verticalTitle: '한가위 달빛',
    sealStamp: '추\n석',
    defaultTitle: '보름달 아래 모인 우리 가족의 계절',
    defaultSubtitle: '깊은 린넨 표지 위에 넉넉한 가을 식탁과 반가운 얼굴을 차분히 엮었습니다',
    defaultDedication: '보름달처럼 넉넉하고 따뜻한 한가위, 멀리서도 마음만은 한 상에 모여 있습니다',
    editorialToneNote: '호박 달빛 · 에스프레소 린넨',
    paperColophon: 'A5 16쪽 무광 코튼 한지 · 큰글씨 20pt 명조 · 단권 제작',
    recommendationReason: '다가오는 추석, 온 가족이 둘러앉아 함께 넘겨보기 좋은 한가위 한 권이에요',
    heroPhoto: STAGE_A_PHOTOS.ginkgoPark,
    heroPhotoAlt: '가을빛 은행나무 아래 가족이 함께 걷는 공원 사진',
    palette: {
      surface: '#231D19',
      innerMat: '#312822',
      titleInk: '#FAF6F0',
      bodyInk: '#F0D5C2',
      accentInk: '#F5B896',
      sealBg: '#F5B896',
      sealInk: '#231D19',
      spineAccent: '#E89872',
      ornamentStroke: '#E89872',
      ornamentAlpha: 0.85,
    },
    typography: EDITORIAL_TYPOGRAPHY,
    cmykSwatches: [
      {name: 'espressoLinen', hex: '#231D19', cmyk: [60, 65, 68, 82], usage: '추석 에스프레소 린넨 표지'},
      {name: 'amberMoonlight', hex: '#F5B896', cmyk: [2, 30, 38, 0], usage: '추석 호박 달빛 인장'},
      {name: 'moonCreamText', hex: '#FAF6F0', cmyk: [2, 3, 6, 0], usage: '추석 밝은 명조 제목'},
    ],
  },
  {
    id: 'birthday',
    label: '생신',
    shortBadge: '생신 특별판',
    seasonId: 'spring',
    verticalTitle: '생신의 기록',
    sealStamp: '생\n신',
    defaultTitle: '당신의 한 해를 기록한 특별한 한 권',
    defaultSubtitle: '솔잎의 단정함과 금사 온기 한지 위에 소중한 한 해의 장면을 모았습니다',
    defaultDedication: '태어나 주셔서 고맙습니다. 올 한 해도 웃음이 머무는 날들로 가득하시길 바랍니다',
    editorialToneNote: '솔잎 · 금사 온기 한지',
    paperColophon: 'A5 16쪽 무광 코튼 한지 · 큰글씨 20pt 명조 · 단권 제작',
    recommendationReason: '부모님 생신에 맞춰 가족의 사진과 목소리를 한 권으로 선물해 보세요',
    heroPhoto: STAGE_A_PHOTOS.oatmealLinenAutobiography,
    heroPhotoAlt: '따뜻한 자연광 아래 놓인 한지 가족 기념 소책자 사진',
    palette: {
      surface: '#F7F2E8',
      innerMat: '#ECE4D5',
      titleInk: '#263422',
      bodyInk: '#373128',
      accentInk: '#5B360B',
      sealBg: '#263422',
      sealInk: '#FAF6F0',
      spineAccent: '#56614E',
      ornamentStroke: '#7A4D16',
      ornamentAlpha: 0.85,
    },
    typography: EDITORIAL_TYPOGRAPHY,
    cmykSwatches: [
      {name: 'goldWarmHanji', hex: '#F7F2E8', cmyk: [3, 4, 10, 0], usage: '생신 금사 온기 한지 바탕'},
      {name: 'pineNeedle', hex: '#56614E', cmyk: [56, 36, 58, 28], usage: '생신 솔잎 제본 포인트'},
      {name: 'deepGoldThread', hex: '#5B360B', cmyk: [32, 62, 92, 46], usage: '생신 금사 온기 강조 잉크'},
    ],
  },
] as const;

export function getMilestoneCoverTheme(id: unknown): MilestoneBookletCoverTheme {
  if (id === 'seollal' || id === 'parents_day' || id === 'chuseok' || id === 'birthday') {
    const found = MILESTONE_BOOKLET_COVERS.find(theme => theme.id === id);
    if (found) {
      return found;
    }
  }
  return MILESTONE_BOOKLET_COVERS[0];
}

function isWhitespaceControlCode(code: number): boolean {
  return code === 0x09 || code === 0x0a || code === 0x0d || code === 0x2028 || code === 0x2029;
}

function isInvisibleOrControlCode(code: number): boolean {
  if ((code >= 0x00 && code <= 0x1f) || (code >= 0x7f && code <= 0x9f)) {
    return true;
  }
  if (
    code === 0x00ad ||
    code === 0x034f ||
    code === 0x061c ||
    code === 0x180e ||
    code === 0x200b ||
    code === 0x200c ||
    code === 0x200e ||
    code === 0x200f ||
    code === 0x2028 ||
    code === 0x2029 ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2060 && code <= 0x2064) ||
    (code >= 0x2066 && code <= 0x2069) ||
    code === 0xfeff
  ) {
    return true;
  }
  return false;
}

function isEmojiAdjacentCode(code: number): boolean {
  return (
    (code >= 0xd800 && code <= 0xdfff) ||
    code === 0xfe0f ||
    (code >= 0x2600 && code <= 0x27bf)
  );
}

/**
 * 제로폭·BiDi·제어문자 및 단독 서로게이트를 정화한다.
 * - 제로폭·BiDi·널 제어문자는 빈 문자열('')로 제거해 숫자/금지어 분절 우회를 원천 차단한다.
 * - 복합 이모지 내부의 ZWJ(\u200D)만 보존하고, 텍스트/숫자 경계의 ZWJ는 제거한다.
 */
function stripControlBidiAndLoneSurrogates(input: string, stripAllZwj = false): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code === 0x200d) {
      if (!stripAllZwj) {
        const prev = i > 0 ? input.charCodeAt(i - 1) : 0;
        const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
        if (isEmojiAdjacentCode(prev) && isEmojiAdjacentCode(next)) {
          out += input[i];
        }
      }
      continue;
    }
    if (isWhitespaceControlCode(code)) {
      out += ' ';
      continue;
    }
    if (isInvisibleOrControlCode(code)) {
      continue;
    }
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += input[i] + input[i + 1];
        i += 1;
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      continue;
    }
    out += input[i];
  }
  return out;
}

function truncateCodePointSafe(text: string, maxUnits: number): string {
  const safeMax = Number.isFinite(maxUnits) ? Math.max(2, Math.trunc(maxUnits)) : MAX_DEDICATION_CHARS;
  if (text.length <= safeMax) {
    return text;
  }
  const budget = safeMax - 1;
  let acc = '';
  for (const cp of Array.from(text)) {
    if (acc.length + cp.length > budget) {
      break;
    }
    acc += cp;
  }
  const trimmed = acc.trimEnd();
  return trimmed.length > 0 ? `${trimmed}…` : '…';
}

function maskMilestonePii(input: string): string {
  return input
    .replace(EMAIL_RE, '[이메일 보호]')
    .replace(PROTOCOL_OR_WWW_URL_RE, '[외부 링크 보호]')
    .replace(BARE_OR_COLON_DOMAIN_URL_RE, '$1[외부 링크 보호]')
    .replace(RRN_DASH_RE, '$1[개인정보 보호]')
    .replace(RRN_SPACE_RE, '$1[개인정보 보호]')
    .replace(RRN_COMPACT_RE, '$1[개인정보 보호]')
    .replace(INTL_KR_PHONE_RE, '$1[연락처 보호]')
    .replace(KOREAN_MOBILE_RE, '$1[연락처 보호]')
    .replace(KOREAN_LANDLINE_RE, '$1[연락처 보호]')
    .replace(CARD_NUMBER_RE, '$1[계좌 보호]')
    .replace(BANK_DELIMITED_RE, '$1[계좌 보호]')
    .replace(BANK_OR_CARD_COMPACT_RE, '$1[계좌 보호]');
}

function scrubForbiddenTokens(input: string): string {
  let cleaned = input.replace(/[\u0021\uFF01]+/g, '.');
  for (const token of ALL_FORBIDDEN_TOKENS) {
    if (cleaned.includes(token)) {
      cleaned = cleaned.split(token).join(' ');
    }
  }
  return cleaned;
}

function runSanitizePipeline(input: string): string {
  let current = stripControlBidiAndLoneSurrogates(input, false)
    .replace(/[\u0021\uFF01]+/g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  for (let pass = 0; pass < 3; pass += 1) {
    const next = scrubForbiddenTokens(maskMilestonePii(current))
      .replace(/\s+/g, ' ')
      .trim();
    if (next === current) {
      break;
    }
    current = next;
  }
  return current;
}

function sanitizeCoverText(raw: unknown, fallback: string, maxUnits: number): string {
  const safeFallback = runSanitizePipeline(fallback);
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return truncateCodePointSafe(safeFallback, maxUnits);
  }

  const cleaned = runSanitizePipeline(raw);
  const resolved = cleaned.length > 0 ? cleaned : safeFallback;
  const truncated = truncateCodePointSafe(resolved, maxUnits);

  // 절단 직후에도 감사기와 100% 수렴 보장
  if (auditSingleText(truncated).length > 0) {
    const repaired = runSanitizePipeline(truncated);
    return truncateCodePointSafe(repaired.length > 0 ? repaired : safeFallback, maxUnits);
  }
  return truncated;
}

function resolveSafeTzOffset(tzOffsetMin?: number): number {
  if (typeof tzOffsetMin !== 'number' || !Number.isFinite(tzOffsetMin)) {
    return DEFAULT_KST_OFFSET_MIN;
  }
  return Math.max(MIN_TZ_OFFSET_MIN, Math.min(MAX_TZ_OFFSET_MIN, Math.trunc(tzOffsetMin)));
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function isValidCalendarYmd(year: number, month: number, day: number): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < MIN_SAFE_YEAR ||
    year > MAX_SAFE_YEAR ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function epochMsToYmd(
  epochMs: number,
  tzOffsetMin: number,
): {readonly year: number; readonly month: number; readonly day: number} | null {
  if (
    typeof epochMs !== 'number' ||
    !Number.isFinite(epochMs) ||
    epochMs < MIN_SAFE_EPOCH_MS ||
    epochMs > MAX_SAFE_EPOCH_MS
  ) {
    return null;
  }
  const shifted = new Date(epochMs + tzOffsetMin * 60_000);
  if (Number.isNaN(shifted.getTime())) {
    return null;
  }
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  if (!isValidCalendarYmd(year, month, day)) {
    return null;
  }
  return {year, month, day};
}

/**
 * 하드코딩 연도 없이 동적 시계(선택적 now 주입 또는 Date.now())로 안전한 기준 날짜를 산출한다.
 */
function resolveDynamicFallbackDate(
  tzOffsetMin: number,
  nowOverride?: Date | number,
): {readonly year: number; readonly month: number; readonly day: number} {
  if (nowOverride instanceof Date) {
    const fromOverride = epochMsToYmd(nowOverride.getTime(), tzOffsetMin);
    if (fromOverride) {
      return fromOverride;
    }
  } else if (typeof nowOverride === 'number') {
    const fromOverride = epochMsToYmd(nowOverride, tzOffsetMin);
    if (fromOverride) {
      return fromOverride;
    }
  }

  const fromClock = epochMsToYmd(Date.now(), tzOffsetMin);
  if (fromClock) {
    return fromClock;
  }

  const clampedNow = Math.max(
    MIN_SAFE_EPOCH_MS,
    Math.min(MAX_SAFE_EPOCH_MS, Number.isFinite(Date.now()) ? Date.now() : MIN_SAFE_EPOCH_MS),
  );
  return epochMsToYmd(clampedNow, tzOffsetMin) ?? {year: MIN_SAFE_YEAR, month: 1, day: 1};
}

function parseReferenceDateSafe(
  referenceDate: Date | number | string | null | undefined,
  tzOffsetMin: number,
  nowOverride?: Date | number,
): {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly usedFallbackDate: boolean;
} {
  if (referenceDate === undefined) {
    return {...resolveDynamicFallbackDate(tzOffsetMin, nowOverride), usedFallbackDate: false};
  }

  if (referenceDate === null) {
    return {...resolveDynamicFallbackDate(tzOffsetMin, nowOverride), usedFallbackDate: true};
  }

  if (referenceDate instanceof Date) {
    const ymd = epochMsToYmd(referenceDate.getTime(), tzOffsetMin);
    if (ymd) {
      return {...ymd, usedFallbackDate: false};
    }
    return {...resolveDynamicFallbackDate(tzOffsetMin, nowOverride), usedFallbackDate: true};
  }

  if (typeof referenceDate === 'number') {
    const ymd = epochMsToYmd(referenceDate, tzOffsetMin);
    if (ymd) {
      return {...ymd, usedFallbackDate: false};
    }
    return {...resolveDynamicFallbackDate(tzOffsetMin, nowOverride), usedFallbackDate: true};
  }

  if (typeof referenceDate === 'string') {
    const cleaned = stripControlBidiAndLoneSurrogates(referenceDate, true).trim();
    if (!cleaned) {
      return {...resolveDynamicFallbackDate(tzOffsetMin, nowOverride), usedFallbackDate: true};
    }
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:([T\s])(.+))?$/.exec(cleaned);
    if (!isoMatch) {
      return {...resolveDynamicFallbackDate(tzOffsetMin, nowOverride), usedFallbackDate: true};
    }
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarYmd(year, month, day)) {
      return {...resolveDynamicFallbackDate(tzOffsetMin, nowOverride), usedFallbackDate: true};
    }
    if (!isoMatch[5]) {
      return {year, month, day, usedFallbackDate: false};
    }
    const parsedMs = Date.parse(cleaned);
    const ymd = epochMsToYmd(parsedMs, tzOffsetMin);
    if (ymd) {
      return {...ymd, usedFallbackDate: false};
    }
    return {...resolveDynamicFallbackDate(tzOffsetMin, nowOverride), usedFallbackDate: true};
  }

  return {...resolveDynamicFallbackDate(tzOffsetMin, nowOverride), usedFallbackDate: true};
}

function compareMonthDay(m1: number, d1: number, m2: number, d2: number): number {
  if (m1 !== m2) {
    return m1 - m2;
  }
  return d1 - d2;
}

function getSeollalMonthDay(year: number): readonly [number, number] {
  return SEOLLAL_SOLAR_DATES[year] ?? [2, 5];
}

function getChuseokMonthDay(year: number): readonly [number, number] {
  return CHUSEOK_SOLAR_DATES[year] ?? [9, 22];
}

function daysBetweenUtcDates(
  y1: number,
  m1: number,
  d1: number,
  y2: number,
  m2: number,
  d2: number,
): number {
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

function resolveBirthdayDaysAhead(
  refY: number,
  refM: number,
  refD: number,
  bMonth?: number,
  bDay?: number,
): {readonly daysAhead: number; readonly targetYear: number} | null {
  if (
    typeof bMonth !== 'number' ||
    !Number.isInteger(bMonth) ||
    bMonth < 1 ||
    bMonth > 12
  ) {
    return null;
  }
  const rawDay =
    typeof bDay === 'number' && Number.isInteger(bDay) && bDay >= 1 && bDay <= 31 ? bDay : 15;

  const clampDayForYear = (y: number, m: number, d: number): number => {
    const maxD =
      m === 2 ? (isLeapYear(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
    return Math.min(d, maxD);
  };

  const thisYearDay = clampDayForYear(refY, bMonth, rawDay);
  const diffThis = daysBetweenUtcDates(refY, refM, refD, refY, bMonth, thisYearDay);
  if (diffThis >= 0) {
    return {daysAhead: diffThis, targetYear: refY};
  }
  const nextYear = Math.min(MAX_SAFE_YEAR, refY + 1);
  const nextYearDay = clampDayForYear(nextYear, bMonth, rawDay);
  const diffNext = daysBetweenUtcDates(refY, refM, refD, nextYear, bMonth, nextYearDay);
  return {daysAhead: diffNext, targetYear: nextYear};
}

/**
 * 기준 날짜 시점에서 특정 기념일의 차기 선물 대상 연도를 일관되게 계산한다.
 * - 해당 연도 기념일이 이미 지났으면 차기 연도(year + 1), 아직 다가오지 않았으면 당해 연도를 반환한다.
 * - 12월에는 4대 기념일 모두 차기 연도로 일관 정렬되어 연말 선물 준비 흐름에 혼선이 없다.
 */
export function resolveTargetYearForMilestone(
  milestoneId: MilestoneBookletId | unknown,
  referenceDate?: Date | number | string | null,
  options?: MilestoneRecommendationOptions,
): number {
  const safeTz = resolveSafeTzOffset(options?.tzOffsetMin);
  const {year, month, day} = parseReferenceDateSafe(referenceDate, safeTz, options?.now);
  const theme = getMilestoneCoverTheme(milestoneId);
  const nextYear = Math.min(MAX_SAFE_YEAR, year + 1);

  if (theme.id === 'seollal') {
    if (month === 12) {
      return nextYear;
    }
    const [seolM, seolD] = getSeollalMonthDay(year);
    return compareMonthDay(month, day, seolM, seolD) <= 0 ? year : nextYear;
  }

  if (theme.id === 'parents_day') {
    return compareMonthDay(month, day, 5, 8) <= 0 ? year : nextYear;
  }

  if (theme.id === 'chuseok') {
    const [chuM, chuD] = getChuseokMonthDay(year);
    return compareMonthDay(month, day, chuM, chuD) <= 0 ? year : nextYear;
  }

  // birthday: 명시적 생신일이 있으면 해당 차기 연도, 미지정 시 12월은 차기 연도·1~11월은 당해 연도
  const birthdayAhead = resolveBirthdayDaysAhead(
    year,
    month,
    day,
    options?.birthdayMonth,
    options?.birthdayDay,
  );
  if (birthdayAhead) {
    return birthdayAhead.targetYear;
  }
  return month === 12 ? nextYear : year;
}

/**
 * 기준 날짜를 바탕으로 다가오는 한국 가족 4대 기념일(설날 · 어버이날 · 추석 · 생신)을 추천한다.
 * - 윤년/비윤년, 1e16, 음수, NaN, 무효 문자열 등 적대적 날짜 입력에도 동적 시계 폴백으로 안전하게 동작한다.
 */
export function recommendUpcomingMilestone(
  referenceDate?: Date | number | string | null,
  options?: MilestoneRecommendationOptions,
): MilestoneRecommendation {
  const safeTz = resolveSafeTzOffset(options?.tzOffsetMin);
  const {year, month, day, usedFallbackDate} = parseReferenceDateSafe(
    referenceDate,
    safeTz,
    options?.now,
  );

  // 명시적 부모님 생신이 35일 이내로 다가온 경우 생신 특별판 우선 추천
  const birthdayAhead = resolveBirthdayDaysAhead(
    year,
    month,
    day,
    options?.birthdayMonth,
    options?.birthdayDay,
  );
  if (birthdayAhead && birthdayAhead.daysAhead >= 0 && birthdayAhead.daysAhead <= 35) {
    const theme = getMilestoneCoverTheme('birthday');
    return {
      milestoneId: 'birthday',
      theme,
      referenceYear: year,
      referenceMonth: month,
      referenceDay: day,
      targetYear: birthdayAhead.targetYear,
      reason: theme.recommendationReason,
      usedFallbackDate,
    };
  }

  // 12월 -> 다음 해 설날
  if (month === 12) {
    const theme = getMilestoneCoverTheme('seollal');
    const targetYear = Math.min(MAX_SAFE_YEAR, year + 1);
    return {
      milestoneId: 'seollal',
      theme,
      referenceYear: year,
      referenceMonth: month,
      referenceDay: day,
      targetYear,
      reason: `${targetYear}년 설날을 앞두고 새해 첫 한 권을 천천히 준비해 보세요`,
      usedFallbackDate,
    };
  }

  const [seolM, seolD] = getSeollalMonthDay(year);
  if (compareMonthDay(month, day, seolM, seolD) <= 0) {
    const theme = getMilestoneCoverTheme('seollal');
    return {
      milestoneId: 'seollal',
      theme,
      referenceYear: year,
      referenceMonth: month,
      referenceDay: day,
      targetYear: year,
      reason: theme.recommendationReason,
      usedFallbackDate,
    };
  }

  // 설날 다음날 ~ 5월 8일 -> 어버이날
  if (compareMonthDay(month, day, 5, 8) <= 0) {
    const theme = getMilestoneCoverTheme('parents_day');
    return {
      milestoneId: 'parents_day',
      theme,
      referenceYear: year,
      referenceMonth: month,
      referenceDay: day,
      targetYear: year,
      reason: theme.recommendationReason,
      usedFallbackDate,
    };
  }

  // 5월 9일 ~ 추석 당일 -> 추석
  const [chuM, chuD] = getChuseokMonthDay(year);
  if (compareMonthDay(month, day, chuM, chuD) <= 0) {
    const theme = getMilestoneCoverTheme('chuseok');
    return {
      milestoneId: 'chuseok',
      theme,
      referenceYear: year,
      referenceMonth: month,
      referenceDay: day,
      targetYear: year,
      reason: theme.recommendationReason,
      usedFallbackDate,
    };
  }

  // 추석 이후 ~ 11월 30일 -> 생신 특별판
  const theme = getMilestoneCoverTheme('birthday');
  return {
    milestoneId: 'birthday',
    theme,
    referenceYear: year,
    referenceMonth: month,
    referenceDay: day,
    targetYear: year,
    reason: theme.recommendationReason,
    usedFallbackDate,
  };
}

function resolveSafeYear(
  rawYear: unknown,
  referenceDate: Date | number | string | null | undefined,
  tzOffsetMin: number,
  nowOverride?: Date | number,
): number {
  if (
    typeof rawYear === 'number' &&
    Number.isFinite(rawYear) &&
    Number.isInteger(rawYear) &&
    rawYear >= MIN_SAFE_YEAR &&
    rawYear <= MAX_SAFE_YEAR
  ) {
    return rawYear;
  }
  const parsed = parseReferenceDateSafe(referenceDate, tzOffsetMin, nowOverride);
  return parsed.year;
}

/**
 * 4대 기념일 16쪽 A5 면지 소책자 표지 스펙 빌더.
 * - 가족 호칭, 동적 연도, 따뜻한 헌사 1줄의 PII·금지어·제로폭·BiDi·이모지 서로게이트를 전수 정화한다.
 * - `podPdfCore.ts` 및 `magazineLayoutCore.ts`와 1:1 호환된다.
 */
export function buildMilestoneBookletCoverSpec(
  milestoneId: MilestoneBookletId | unknown,
  options?: MilestoneBookletCoverOptions,
): MilestoneBookletCoverSpec {
  const theme = getMilestoneCoverTheme(milestoneId);
  const safeTz = resolveSafeTzOffset(options?.tzOffsetMin);
  const year = resolveSafeYear(options?.year, options?.referenceDate, safeTz, options?.now);
  const familyName = sanitizeCoverText(options?.familyName, '우리 집', MAX_FAMILY_NAME_CHARS);
  const title = sanitizeCoverText(options?.title, theme.defaultTitle, MAX_TITLE_CHARS);
  const subtitle = sanitizeCoverText(options?.subtitle, theme.defaultSubtitle, MAX_SUBTITLE_CHARS);
  const dedication = sanitizeCoverText(
    options?.dedication,
    theme.defaultDedication,
    MAX_DEDICATION_CHARS,
  );
  const heroPhoto = options?.heroPhoto ?? theme.heroPhoto;
  const heroPhotoAlt = sanitizeCoverText(options?.heroPhotoAlt, theme.heroPhotoAlt, MAX_ALT_CHARS);
  const issueLabel = `${year}년 ${theme.shortBadge} · 16쪽 한지 소책자`;
  const paperSpecLabel = theme.paperColophon;
  const singleCopyNotice =
    '원하실 때 한 권씩 인쇄해 우편으로 보내드리는 단권 제작 A5 면지 소책자예요';

  const magazineCoverMeta: MagazineCoverThemeMeta = {
    milestoneId: theme.id,
    badgeLabel: theme.shortBadge,
    verticalTitle: theme.verticalTitle,
    sealStamp: theme.sealStamp,
    title,
    subtitle,
    dedication,
    editorialToneNote: theme.editorialToneNote,
    paperSpecLabel,
    palette: theme.palette,
  };

  return {
    milestoneId: theme.id,
    theme,
    year,
    familyName,
    issueLabel,
    verticalTitle: theme.verticalTitle,
    sealStamp: theme.sealStamp,
    title,
    subtitle,
    dedication,
    heroPhoto,
    heroPhotoAlt,
    paperSpecLabel,
    singleCopyNotice,
    podPrintMeta: {
      formatName: POD_A5_BLEED_SPEC.formatName,
      pageCount: POD_A5_BLEED_SPEC.pageCount,
      trimWidthMm: POD_A5_BLEED_SPEC.trimWidthMm,
      trimHeightMm: POD_A5_BLEED_SPEC.trimHeightMm,
      bleedMm: POD_A5_BLEED_SPEC.bleedMm,
      bodyFontPt: POD_A5_BLEED_SPEC.bodyFontPt,
      paperStock: POD_A5_BLEED_SPEC.paperStock,
      cmykSwatches: theme.cmykSwatches,
    },
    magazineCoverMeta,
  };
}

/**
 * 선택한 4대 기념일 표지 스펙을 기존 16쪽 소책자 문서의 1쪽(표지)에 그대로 적용한다.
 * - 2~16쪽의 가족 사진·목소리 QR·일요일 구술·3대 영구 가족 약속은 100% 보존한다.
 */
export function applyMilestoneCoverToMagazine(
  document: MonthlyMagazineDocument,
  coverSpec: MilestoneBookletCoverSpec,
): MonthlyMagazineDocument {
  const pages = document.pages.map(page => {
    if (page.kind !== 'cover') {
      return page;
    }
    const nextCover: MagazineCoverPage = {
      ...page,
      issueLabel: coverSpec.issueLabel,
      familyName: coverSpec.familyName,
      title: coverSpec.title,
      subtitle: coverSpec.subtitle,
      heroPhoto: coverSpec.heroPhoto,
      heroPhotoAlt: coverSpec.heroPhotoAlt,
      paperSpecLabel: coverSpec.paperSpecLabel,
      milestoneCover: coverSpec.magazineCoverMeta,
    };
    return nextCover;
  });

  return {
    ...document,
    familyName: coverSpec.familyName,
    issueLabel: coverSpec.issueLabel,
    pages,
  };
}

function auditSingleText(text: string): string[] {
  // 제로폭·BiDi 제거본을 병행 검사하여 비가시 문자 삽입 우회를 100% 탐지한다.
  const normalized = stripControlBidiAndLoneSurrogates(text, true).replace(/\s+/g, ' ');
  const baseAuditRaw = auditSundayStoryCopy(text);
  const baseAuditNorm = auditSundayStoryCopy(normalized);
  const hits: string[] = [...baseAuditRaw.hits, ...baseAuditNorm.hits];

  const candidates = [text, normalized];
  const anyMatch = (re: RegExp, flags = ''): boolean =>
    candidates.some(c => new RegExp(re.source, flags).test(c));

  if (anyMatch(EMAIL_RE)) {
    hits.push('pii:email');
  }
  if (anyMatch(PROTOCOL_OR_WWW_URL_RE, 'i') || anyMatch(BARE_OR_COLON_DOMAIN_URL_RE, 'i')) {
    hits.push('pii:url');
  }
  if (anyMatch(RRN_DASH_RE) || anyMatch(RRN_SPACE_RE) || anyMatch(RRN_COMPACT_RE)) {
    hits.push('pii:rrn');
  }
  if (anyMatch(INTL_KR_PHONE_RE) || anyMatch(KOREAN_MOBILE_RE) || anyMatch(KOREAN_LANDLINE_RE)) {
    hits.push('pii:phone');
  }
  if (
    anyMatch(CARD_NUMBER_RE) ||
    anyMatch(BANK_DELIMITED_RE) ||
    anyMatch(BANK_OR_CARD_COMPACT_RE)
  ) {
    hits.push('pii:bank_account');
  }
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (isInvisibleOrControlCode(code)) {
      hits.push('control_or_bidi');
      break;
    }
    if (code === 0x200d) {
      const prev = i > 0 ? text.charCodeAt(i - 1) : 0;
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (!isEmojiAdjacentCode(prev) || !isEmojiAdjacentCode(next)) {
        hits.push('control_or_bidi');
        break;
      }
    }
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) {
        hits.push('lone_surrogate');
        break;
      }
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      hits.push('lone_surrogate');
      break;
    }
  }
  return Array.from(new Set(hits));
}

/**
 * 4대 기념일 표지 스펙 또는 문자열 전수 카피·PII·제로폭·BiDi·서로게이트 감사기.
 */
export function auditMilestoneCoverCopy(
  specOrText: MilestoneBookletCoverSpec | string,
): MilestoneCoverCopyAuditResult {
  const texts: string[] =
    typeof specOrText === 'string'
      ? [specOrText]
      : [
          specOrText.familyName,
          specOrText.issueLabel,
          specOrText.verticalTitle,
          specOrText.title,
          specOrText.subtitle,
          specOrText.dedication,
          specOrText.heroPhotoAlt,
          specOrText.paperSpecLabel,
          specOrText.singleCopyNotice,
          specOrText.theme.label,
          specOrText.theme.shortBadge,
          specOrText.theme.editorialToneNote,
          specOrText.theme.recommendationReason,
        ];

  const uniqueHits = Array.from(new Set(texts.flatMap(t => auditSingleText(t))));
  return {
    passed: uniqueHits.length === 0,
    hits: uniqueHits,
  };
}
