// B안 Phase B3-2: 앱 전용 family-media-cache/ 로컬 파일 경로 검증 및 안전한 삭제 유틸.
// 네이티브(MediaCacheGuard / FamilyMediaCache)와 동일한 경로 탈출 방지 규칙을 JS 계층에서도 선제 검증한다.
import {NativeModules} from 'react-native';

export const FAMILY_MEDIA_CACHE_DIR = 'family-media-cache';

const SAFE_FILENAME_RE = /^[A-Za-z0-9._-]+$/;

/**
 * file:// 스킴 + family-media-cache/ 직하위 단일 파일만 허용한다.
 * 경로 탈출(..), 백슬래시(\), 널 바이트, 서브디렉터리 외부 경로는 전부 거부한다.
 */
export function isSafeMediaCacheUri(uri: unknown): uri is string {
  if (typeof uri !== 'string') {
    return false;
  }
  const trimmed = uri.trim();
  if (
    trimmed.length === 0 ||
    !trimmed.startsWith('file://') ||
    trimmed.includes('\0') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('?') ||
    trimmed.includes('#')
  ) {
    return false;
  }
  const marker = `/${FAMILY_MEDIA_CACHE_DIR}/`;
  const idx = trimmed.lastIndexOf(marker);
  if (idx === -1) {
    return false;
  }
  const fileName = trimmed.slice(idx + marker.length);
  if (fileName.length === 0 || fileName.includes('/') || !SAFE_FILENAME_RE.test(fileName)) {
    return false;
  }
  return true;
}

type DeleteCapableModule = {
  deleteLocalFile?: (uri: string) => Promise<boolean>;
};

let deleteOverride: ((uri: string) => Promise<boolean>) | null = null;

/** 테스트용: 로컬 캐시 삭제 핸들러 교체(null 이면 기본 네이티브 경로로 복귀). */
export function setDeleteLocalMediaFileForTest(fn: ((uri: string) => Promise<boolean>) | null) {
  deleteOverride = fn;
}

/**
 * family-media-cache/ 내부의 임시 음성·사진·재생 캐시 파일을 삭제한다.
 * - 캐시 서브디렉터리 외부 경로나 경로 탈출(..)은 네이티브 호출 전 false 로 즉시 거부한다.
 * - 테스트/미지원 환경에서는 안전하게 false 를 반환한다.
 */
export async function deleteLocalMediaFile(uri: string): Promise<boolean> {
  if (!isSafeMediaCacheUri(uri)) {
    return false;
  }
  if (deleteOverride) {
    try {
      return await deleteOverride(uri);
    } catch {
      return false;
    }
  }
  const modules = NativeModules as {
    VoiceRecorderModule?: DeleteCapableModule;
    PhotoPickerModule?: DeleteCapableModule;
  };
  const del = modules.VoiceRecorderModule?.deleteLocalFile ?? modules.PhotoPickerModule?.deleteLocalFile;
  if (!del) {
    return false;
  }
  try {
    return !!(await del(uri));
  } catch {
    return false;
  }
}
