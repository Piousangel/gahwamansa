// 로컬 번들 옛 풍경·가족 앨범 실사 이미지 리졸버(pending:// 빈 회색 상자 0%).
// ui/ 레이어 전용: copy·features·app import 0건.
import type {ImageSourcePropType} from 'react-native';

const PHOTO_1 = require('./intro-photo.jpg') as ImageSourcePropType;
const PHOTO_2 = require('./intro-photo-back-left.jpg') as ImageSourcePropType;
const PHOTO_3 = require('./intro-photo-back-right.jpg') as ImageSourcePropType;

const BUNDLED_PHOTOS: readonly ImageSourcePropType[] = [PHOTO_1, PHOTO_2, PHOTO_3];

export function getBundledPhotoByIndex(index: number): ImageSourcePropType {
  const safe = Math.abs(Math.trunc(index)) % BUNDLED_PHOTOS.length;
  return BUNDLED_PHOTOS[safe];
}

/**
 * bundled:// URI 를 번들 ImageSource 로 변환.
 * 일반 https/file URI 면 {uri} 반환, pending:// 등 비유효 주소면 null 반환.
 */
export function resolveBundledPhotoSource(uri: string | null | undefined, fallbackIndex = 0): ImageSourcePropType | null {
  if (!uri) {
    return null;
  }
  if (uri.startsWith('bundled://')) {
    const m = /(\d+)/.exec(uri);
    const idx = m ? Math.max(0, Number(m[1]) - 1) : fallbackIndex;
    return getBundledPhotoByIndex(idx);
  }
  if (uri.startsWith('pending://')) {
    return null;
  }
  return {uri};
}
