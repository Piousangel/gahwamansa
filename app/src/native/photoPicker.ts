// B안 Phase B3-2: PhotoPickerModule TS 브릿지 래퍼.
// - Android System Photo Picker(저장소 권한 0) / iOS PHPickerViewController(사진첩 권한 0).
// - 긴 변 최대 1080px, JPEG 80%(목표 <= 300KB, 하드캡 <= 512KB), EXIF/GPS 메타데이터 0바이트 스트립.
import {NativeModules} from 'react-native';
import {FAMILY_MEDIA_MAX_BYTES, FAMILY_PHOTO_MIME} from '../api/contract/familyLetters';
import {deleteLocalMediaFile, isSafeMediaCacheUri} from './mediaCache';

export const PHOTO_MAX_LONG_EDGE_PX = 1080;
export const PHOTO_TARGET_MAX_BYTES = 307_200; // 300KB
export const PHOTO_HARD_MAX_BYTES = FAMILY_MEDIA_MAX_BYTES; // 512KB
export {FAMILY_PHOTO_MIME};

export type PickedPhoto = {
  uri: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: typeof FAMILY_PHOTO_MIME;
};

export type PhotoPickerAdapter = {
  pickPhoto(): Promise<PickedPhoto | null>;
  deleteLocalFile(uri: string): Promise<boolean>;
};

type NativePhotoPicker = {
  pickPhoto(): Promise<{uri: string; width: number; height: number; sizeBytes: number; mimeType: string} | null>;
  deleteLocalFile(uri: string): Promise<boolean>;
};

function nativeModule(): NativePhotoPicker | null {
  return (NativeModules as {PhotoPickerModule?: NativePhotoPicker}).PhotoPickerModule ?? null;
}

function createNativeAdapter(): PhotoPickerAdapter {
  return {
    async pickPhoto() {
      const mod = nativeModule();
      if (!mod) {
        throw new Error('PhotoPickerModule is unavailable');
      }
      const raw = await mod.pickPhoto();
      if (!raw) {
        return null;
      }
      const sizeBytes = Math.trunc(raw.sizeBytes);
      const width = Math.trunc(raw.width);
      const height = Math.trunc(raw.height);
      if (
        !isSafeMediaCacheUri(raw.uri) ||
        width <= 0 ||
        height <= 0 ||
        width > PHOTO_MAX_LONG_EDGE_PX ||
        height > PHOTO_MAX_LONG_EDGE_PX ||
        sizeBytes <= 0 ||
        sizeBytes > PHOTO_HARD_MAX_BYTES
      ) {
        await deleteLocalMediaFile(raw.uri);
        throw new Error('invalid_picked_photo');
      }
      return {
        uri: raw.uri,
        width,
        height,
        sizeBytes,
        mimeType: FAMILY_PHOTO_MIME,
      };
    },

    async deleteLocalFile(uri: string) {
      return deleteLocalMediaFile(uri);
    },
  };
}

let currentAdapter: PhotoPickerAdapter | null = null;

export function photoPicker(): PhotoPickerAdapter {
  if (!currentAdapter) {
    currentAdapter = createNativeAdapter();
  }
  return currentAdapter;
}

/** 테스트용: PhotoPickerAdapter 교체(null 이면 기본 네이티브 어댑터로 복귀). */
export function setPhotoPickerForTest(next: PhotoPickerAdapter | null) {
  currentAdapter = next;
}
