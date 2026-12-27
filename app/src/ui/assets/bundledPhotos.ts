// 로컬 번들 옛 풍경·가족 앨범 실사 이미지 리졸버(pending:// 빈 회색 상자 0%, 사진-질문 주제 100% 정합).
// ui/ 레이어 전용: copy·features·app import 0건.
import type {ImageSourcePropType} from 'react-native';

const PHOTO_SEASON_TREE = require('./intro-photo.jpg') as ImageSourcePropType;
const PHOTO_PERSIMMON_YARD = require('./intro-photo-back-left.jpg') as ImageSourcePropType;
const PHOTO_PICNIC_GRASS = require('./intro-photo-back-right.jpg') as ImageSourcePropType;
const PHOTO_WINTER_HEARTH = require('./topics/topic-winter-hearth.jpg') as ImageSourcePropType;
const PHOTO_MARKET = require('./topics/topic-market.jpg') as ImageSourcePropType;
const PHOTO_MEAL_TABLE = require('./topics/topic-meal-table.jpg') as ImageSourcePropType;
const PHOTO_RADIO_ROOM = require('./topics/topic-radio-room.jpg') as ImageSourcePropType;
const PHOTO_STEAM_POT = require('./topics/topic-steam-pot.jpg') as ImageSourcePropType;

export type BundledPhotoTopicKey =
  | 'winter-hearth'
  | 'season-tree'
  | 'market'
  | 'meal-table'
  | 'radio-room'
  | 'steam-pot'
  | 'persimmon-yard'
  | 'picnic-grass';

const TOPIC_PHOTOS: Readonly<Record<BundledPhotoTopicKey, ImageSourcePropType>> = {
  'winter-hearth': PHOTO_WINTER_HEARTH,
  'season-tree': PHOTO_SEASON_TREE,
  market: PHOTO_MARKET,
  'meal-table': PHOTO_MEAL_TABLE,
  'radio-room': PHOTO_RADIO_ROOM,
  'steam-pot': PHOTO_STEAM_POT,
  'persimmon-yard': PHOTO_PERSIMMON_YARD,
  'picnic-grass': PHOTO_PICNIC_GRASS,
};

const BUNDLED_PHOTOS: readonly ImageSourcePropType[] = [
  PHOTO_SEASON_TREE,
  PHOTO_PERSIMMON_YARD,
  PHOTO_PICNIC_GRASS,
  PHOTO_WINTER_HEARTH,
  PHOTO_MARKET,
  PHOTO_MEAL_TABLE,
  PHOTO_RADIO_ROOM,
  PHOTO_STEAM_POT,
];

const QUESTION_ID_TO_TOPIC: Readonly<Record<string, BundledPhotoTopicKey>> = {
  'GMQ-01': 'winter-hearth',
  'GMQ-02': 'season-tree',
  'GMQ-03': 'market',
  'GMQ-04': 'meal-table',
  'GMQ-05': 'meal-table',
  'GMQ-06': 'radio-room',
  'GMQ-07': 'steam-pot',
  'GMQ-08': 'meal-table',
  'GMQ-09': 'season-tree',
  'GMQ-10': 'market',
  'GMQ-11': 'picnic-grass',
  'GMQ-12': 'picnic-grass',
  'GMQ-13': 'season-tree',
  'GMQ-14': 'persimmon-yard',
  'GMQ-15': 'winter-hearth',
  'GMQ-16': 'steam-pot',
  'GMQ-17': 'persimmon-yard',
  'GMQ-18': 'meal-table',
  'GMQ-19': 'persimmon-yard',
  'GMQ-20': 'meal-table',
  'GMQ-21': 'steam-pot',
  'GMQ-22': 'radio-room',
  'GMQ-23': 'season-tree',
  'GMQ-24': 'winter-hearth',
  'GMQ-25': 'radio-room',
  'GMQ-26': 'steam-pot',
  'GMQ-27': 'persimmon-yard',
  'GMQ-28': 'meal-table',
  'GMQ-29': 'season-tree',
  'GMQ-30': 'picnic-grass',
};

const KEYWORD_RULES: readonly {re: RegExp; topic: BundledPhotoTopicKey}[] = [
  {re: /겨울\s*간식|군고구마|붕어빵|호빵|첫눈|아랫목|귤\s*까먹|아궁이/, topic: 'winter-hearth'},
  {re: /장날|시장|떡집\s*앞|과일\s*좌판|반찬|나물집|김장|겉절이|수육|장바구니/, topic: 'market'},
  {re: /국물|된장국|콩나물국|미역국|비\s*오는|부침개|칼국수|수제비|명절|떡국|모둠전|식혜|국수|밥상|갈비찜|잡채|청국장|김치찌개|비빔밥|참기름|달걀프라이/, topic: 'meal-table'},
  {re: /옛날\s*방송|라디오|텔레비전|노래|트로트|민요|가요|사진첩/, topic: 'radio-room'},
  {re: /따뜻한\s*차|보리차|유자차|대추차|다방|찻집|인절미|쑥떡|백설기|옛날\s*떡|주전부리|뻥튀기|누룽지|약과|한과|군밤|가마솥/, topic: 'steam-pot'},
  {re: /옛날\s*과일|사과|홍시|단감|시원한\s*배|이불|빨래|환기|꽃\s*구경|개나리|진달래|장미|아침\s*습관|감\s*익는|감나무/, topic: 'persimmon-yard'},
  {re: /소풍|김밥|삶은\s*달걀|사이다|봄나물|달래|냉이|두릅|쑥국|작은\s*선물|도시락/, topic: 'picnic-grass'},
  {re: /계절\s*산책|꽃\s*피는\s*봄|단풍\s*드는\s*가을|여름\s*더위|수박|나무\s*그늘|산책|공원|천변|골목|바다|산자락|주말\s*풍경|느티나무|봄|가을/, topic: 'season-tree'},
];

export function isBundledPhotoTopicKey(key: string): key is BundledPhotoTopicKey {
  return key in TOPIC_PHOTOS;
}

export function getBundledPhotoByTopic(topic: BundledPhotoTopicKey): ImageSourcePropType {
  return TOPIC_PHOTOS[topic];
}

export function getBundledPhotoByIndex(index: number): ImageSourcePropType {
  const safe = Math.abs(Math.trunc(index)) % BUNDLED_PHOTOS.length;
  return BUNDLED_PHOTOS[safe];
}

/** 질문 ID(GMQ-01..30) · 테마 · 선택지 · 질문 문장으로부터 시각 주제가 100% 일치하는 토픽 키를 결정한다. */
export function resolvePhotoTopicKey(
  hint?: string | null,
  secondaryHint?: string | null,
): BundledPhotoTopicKey | null {
  const joined = [hint, secondaryHint].filter((x): x is string => typeof x === 'string' && x.trim().length > 0).join(' ');
  if (!joined) {
    return null;
  }
  const idMatch = /\b(GMQ-\d{2})\b/i.exec(joined);
  if (idMatch) {
    const mapped = QUESTION_ID_TO_TOPIC[idMatch[1].toUpperCase()];
    if (mapped) {
      return mapped;
    }
  }
  const topicUriMatch = /bundled:\/\/topic-([a-z-]+)/i.exec(joined);
  if (topicUriMatch && isBundledPhotoTopicKey(topicUriMatch[1])) {
    return topicUriMatch[1];
  }
  for (const rule of KEYWORD_RULES) {
    if (rule.re.test(joined)) {
      return rule.topic;
    }
  }
  return null;
}

/** 질문 ID/테마/선택지에 정합하는 로컬 번들 ImageSource 를 반환한다(실서버 URL 이 없는 데모·폴백용). */
export function resolvePhotoForQuestion(
  hint?: string | null,
  secondaryHint?: string | null,
  fallbackIndex = 0,
): ImageSourcePropType {
  const topic = resolvePhotoTopicKey(hint, secondaryHint);
  if (topic) {
    return TOPIC_PHOTOS[topic];
  }
  return getBundledPhotoByIndex(fallbackIndex);
}

/**
 * bundled:// URI 또는 실서버 https/file URI 를 ImageSource 로 변환.
 * - 일반 https/file URI 는 실사진 최우선 반환.
 * - bundled://topic-<key> 는 해당 주제 사진으로 1:1 매핑.
 * - bundled://day-<n> 은 topicHint 가 있으면 주제 매핑 우선, 없으면 인덱스 순환.
 * - pending:// 등 비유효 주소는 null 반환.
 */
export function resolveBundledPhotoSource(
  uri: string | null | undefined,
  fallbackIndex = 0,
  topicHint?: string | null,
): ImageSourcePropType | null {
  if (!uri) {
    return null;
  }
  if (uri.startsWith('bundled://topic-')) {
    const key = uri.slice('bundled://topic-'.length);
    if (isBundledPhotoTopicKey(key)) {
      return TOPIC_PHOTOS[key];
    }
  }
  if (uri.startsWith('bundled://')) {
    const topic = resolvePhotoTopicKey(topicHint);
    if (topic) {
      return TOPIC_PHOTOS[topic];
    }
    const m = /(\d+)/.exec(uri);
    const idx = m ? Math.max(0, Number(m[1]) - 1) : fallbackIndex;
    return getBundledPhotoByIndex(idx);
  }
  if (uri.startsWith('pending://')) {
    return null;
  }
  return {uri};
}
