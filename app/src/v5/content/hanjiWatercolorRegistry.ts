/**
 * 가화만사성 v5.0 한지 수채화 일러스트 6종 정본 레지스트리 (hanjiWatercolorRegistry).
 * - 총괄 P2P 공급 한지 수채화 6종(`.webp`, 1.63 MB)을 계절·일력·추억 엽서·두뇌놀이에 유기적으로 연결한다.
 * - Wave C 네이티브 APK 빌드 시 `require()`를 통해 100% 바이너리 번들링되며,
 *   기존 Wave B APK가 JS OTA(manifestSeq 3)만 수신한 환경에서도 절대 크래시 나지 않도록
 *   안전 로드 헬퍼 및 SVG/한지 배경 폴백 메타를 함께 제공한다.
 * - `03_market_basket_tangerines.webp`는 총괄 검수 완료 수량(귤 5개 · 송편 4개 · 밤 3개)을 SSOT로 고정한다.
 */
import type {ImageSourcePropType} from 'react-native';
import type {CalendarSeason} from './seasonalCalendar365';

export type HanjiWatercolorAssetId =
  | 'camellia_teacup_morning'
  | 'persimmon_eaves_autumn'
  | 'market_basket_tangerines'
  | 'spring_forsythia_stonewall'
  | 'summer_lotus_pond_fan'
  | 'winter_snow_hanok_lantern';

export interface HanjiWatercolorAsset {
  readonly id: HanjiWatercolorAssetId;
  readonly filename: string;
  readonly titleKo: string;
  readonly altKo: string;
  readonly season: CalendarSeason | 'all';
  readonly fallbackBgHex: string;
  readonly fallbackAccentHex: string;
  readonly source: ImageSourcePropType;
}

/**
 * `03_market_basket_tangerines.webp` 총괄 육안 검수 확정 수량 SSOT.
 * - 귤 5개 · 송편 4개 · 밤 3개 (합계 12개)
 */
export const MARKET_BASKET_COUNT_SPEC = {
  assetId: 'market_basket_tangerines' as const,
  filename: '03_market_basket_tangerines.webp' as const,
  tangerines: 5 as const,
  songpyeon: 4 as const,
  chestnuts: 3 as const,
  totalItems: 12 as const,
} as const;

function safeRequireAsset(loader: () => unknown): ImageSourcePropType {
  try {
    return loader() as ImageSourcePropType;
  } catch {
    return 0 as unknown as ImageSourcePropType;
  }
}

export const HANJI_WATERCOLOR_ASSETS: readonly HanjiWatercolorAsset[] = [
  {
    id: 'camellia_teacup_morning',
    filename: '01_camellia_teacup_morning.webp',
    titleKo: '아침 동백과 따뜻한 찻잔',
    altKo: '한지 위에 그려진 붉은 동백꽃과 김이 모락모락 나는 아침 찻잔 수채화',
    season: 'all',
    fallbackBgHex: '#F5EFE6',
    fallbackAccentHex: '#B84A39',
    source: safeRequireAsset(
      () => require('../../assets/watercolors/01_camellia_teacup_morning.webp'),
    ),
  },
  {
    id: 'persimmon_eaves_autumn',
    filename: '02_persimmon_eaves_autumn.webp',
    titleKo: '가을 처마 끝 곶감과 감나무',
    altKo: '한옥 처마 아래 주황빛 감이 익어가는 가을 한지 수채화',
    season: 'autumn',
    fallbackBgHex: '#F3E3CE',
    fallbackAccentHex: '#C9522B',
    source: safeRequireAsset(
      () => require('../../assets/watercolors/02_persimmon_eaves_autumn.webp'),
    ),
  },
  {
    id: 'market_basket_tangerines',
    filename: '03_market_basket_tangerines.webp',
    titleKo: '정겨운 장바구니 귤·송편·밤',
    altKo: '대나무 장바구니 안에 귤 5개, 송편 4개, 밤 3개가 담긴 따뜻한 한지 수채화',
    season: 'autumn',
    fallbackBgHex: '#F5EFE6',
    fallbackAccentHex: '#D97B29',
    source: safeRequireAsset(
      () => require('../../assets/watercolors/03_market_basket_tangerines.webp'),
    ),
  },
  {
    id: 'spring_forsythia_stonewall',
    filename: '04_spring_forsythia_stonewall.webp',
    titleKo: '봄 돌담길 노란 개나리',
    altKo: '따스한 봄 햇살 아래 돌담을 따라 핀 개나리 한지 수채화',
    season: 'spring',
    fallbackBgHex: '#F4E5DF',
    fallbackAccentHex: '#D9A74A',
    source: safeRequireAsset(
      () => require('../../assets/watercolors/04_spring_forsythia_stonewall.webp'),
    ),
  },
  {
    id: 'summer_lotus_pond_fan',
    filename: '05_summer_lotus_pond_fan.webp',
    titleKo: '여름 연못과 한지 부채',
    altKo: '푸른 연잎이 펼쳐진 여름 연못과 시원한 한지 부채 수채화',
    season: 'summer',
    fallbackBgHex: '#E8EFE4',
    fallbackAccentHex: '#3B4A34',
    source: safeRequireAsset(
      () => require('../../assets/watercolors/05_summer_lotus_pond_fan.webp'),
    ),
  },
  {
    id: 'winter_snow_hanok_lantern',
    filename: '06_winter_snow_hanok_lantern.webp',
    titleKo: '눈 내린 한옥 처마 등불',
    altKo: '소복이 눈 내린 겨울 한옥 처마 아래 따뜻하게 켜진 등불 한지 수채화',
    season: 'winter',
    fallbackBgHex: '#EDE6DD',
    fallbackAccentHex: '#B84A39',
    source: safeRequireAsset(
      () => require('../../assets/watercolors/06_winter_snow_hanok_lantern.webp'),
    ),
  },
] as const;

const WATERCOLOR_MAP: Readonly<Record<HanjiWatercolorAssetId, HanjiWatercolorAsset>> = {
  camellia_teacup_morning: HANJI_WATERCOLOR_ASSETS[0],
  persimmon_eaves_autumn: HANJI_WATERCOLOR_ASSETS[1],
  market_basket_tangerines: HANJI_WATERCOLOR_ASSETS[2],
  spring_forsythia_stonewall: HANJI_WATERCOLOR_ASSETS[3],
  summer_lotus_pond_fan: HANJI_WATERCOLOR_ASSETS[4],
  winter_snow_hanok_lantern: HANJI_WATERCOLOR_ASSETS[5],
};

export function getWatercolorAssetById(
  id: HanjiWatercolorAssetId,
): HanjiWatercolorAsset {
  return WATERCOLOR_MAP[id];
}

export function getSeasonalWatercolor(
  season: CalendarSeason | 'all',
): HanjiWatercolorAsset {
  switch (season) {
    case 'spring':
      return WATERCOLOR_MAP.spring_forsythia_stonewall;
    case 'summer':
      return WATERCOLOR_MAP.summer_lotus_pond_fan;
    case 'autumn':
      return WATERCOLOR_MAP.persimmon_eaves_autumn;
    case 'winter':
      return WATERCOLOR_MAP.winter_snow_hanok_lantern;
    case 'all':
    default:
      return WATERCOLOR_MAP.camellia_teacup_morning;
  }
}

export function getWatercolorForMonth(month: number): HanjiWatercolorAsset {
  const m = Number.isFinite(month) ? Math.floor(month) : 1;
  if (m >= 3 && m <= 5) {
    return WATERCOLOR_MAP.spring_forsythia_stonewall;
  }
  if (m >= 6 && m <= 8) {
    return WATERCOLOR_MAP.summer_lotus_pond_fan;
  }
  if (m >= 9 && m <= 11) {
    return WATERCOLOR_MAP.persimmon_eaves_autumn;
  }
  return WATERCOLOR_MAP.winter_snow_hanok_lantern;
}

export function getMorningTeacupWatercolor(): HanjiWatercolorAsset {
  return WATERCOLOR_MAP.camellia_teacup_morning;
}

export function getMarketBasketWatercolor(): HanjiWatercolorAsset {
  return WATERCOLOR_MAP.market_basket_tangerines;
}
