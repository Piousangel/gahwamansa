// B안 Phase B3-2: VoiceRecorderModule TS 브릿지 래퍼.
// - 15초 하드캡(MAX_VOICE_DURATION_MS = 15_000), AAC-LC .m4a (audio/mp4).
// - 런타임 마이크 권한(RECORD_AUDIO)은 startRecording 첫 탭 시에만 요청한다(사전 요청 0).
// - 테스트에서 안전하게 mock 가능한 인터페이스를 제공한다.
import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {
  FAMILY_MEDIA_MAX_BYTES,
  FAMILY_VOICE_MIME,
  VOICE_DURATION_MAX_MS,
  VOICE_DURATION_MIN_MS,
} from '../api/contract/familyLetters';
import {deleteLocalMediaFile, isSafeMediaCacheUri} from './mediaCache';

export const MAX_VOICE_DURATION_MS = VOICE_DURATION_MAX_MS; // 15_000 (기본 15초 답장)
export const MAX_POSTCARD_DURATION_MS = 60_000; // 60초 추억 목소리 엽서
export const MAX_POSTCARD_FILE_BYTES = 1_048_576; // 1MB (60초 AAC-LC 32kbps ≈ 240KB)
export const MIN_VOICE_DURATION_MS = VOICE_DURATION_MIN_MS; // 500
export {FAMILY_VOICE_MIME};

export type VoiceRecordingResult = {
  uri: string;
  durationMs: number;
  sizeBytes: number;
  mimeType: typeof FAMILY_VOICE_MIME;
};

export type VoiceRecorderErrorCode =
  | 'permission_denied'
  | 'unavailable'
  | 'too_short'
  | 'invalid_recording'
  | 'record_failed';

export class VoiceRecorderError extends Error {
  constructor(
    public readonly code: VoiceRecorderErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'VoiceRecorderError';
  }
}

export type VoiceStartOptions = {
  readonly preserveDraftOnInterruption?: boolean;
};

export type VoiceRecorderAdapter = {
  startRecording(
    maxDurationMs?: number,
    options?: VoiceStartOptions,
  ): Promise<{uri: string; maxDurationMs: number}>;
  stopRecording(): Promise<VoiceRecordingResult>;
  cancelRecording(): Promise<void>;
  deleteLocalFile(uri: string): Promise<boolean>;
  downloadToCache?(url: string): Promise<string>;
  setPreserveDraftOnInterruption?(preserve: boolean): void;
};

type NativeVoiceRecorder = {
  startRecording(maxDurationMs: number): Promise<{uri: string; maxDurationMs: number}>;
  stopRecording(): Promise<{uri: string; durationMs: number; sizeBytes: number; mimeType: string}>;
  cancelRecording(): Promise<boolean>;
  deleteLocalFile(uri: string): Promise<boolean>;
  downloadToCache?(url: string): Promise<string>;
  setPreserveDraftOnInterruption?(preserve: boolean): void;
};

function nativeModule(): NativeVoiceRecorder | null {
  return (NativeModules as {VoiceRecorderModule?: NativeVoiceRecorder}).VoiceRecorderModule ?? null;
}

async function ensureMicPermissionAndroid(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const perm = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  if (!perm) {
    return true;
  }
  try {
    const already = await PermissionsAndroid.check(perm);
    if (already) {
      return true;
    }
    const status = await PermissionsAndroid.request(perm);
    return status === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

function clampMaxDuration(ms?: number, allowExtended = false): number {
  const upper = allowExtended ? MAX_POSTCARD_DURATION_MS : MAX_VOICE_DURATION_MS;
  if (typeof ms !== 'number' || !Number.isFinite(ms)) {
    return MAX_VOICE_DURATION_MS;
  }
  return Math.min(upper, Math.max(MIN_VOICE_DURATION_MS, Math.trunc(ms)));
}

function errorCodeOf(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as {code?: unknown}).code === 'string') {
    return (err as {code: string}).code;
  }
  return '';
}

function createNativeAdapter(): VoiceRecorderAdapter {
  let sessionMaxMs = MAX_VOICE_DURATION_MS;
  let sessionMaxBytes = FAMILY_MEDIA_MAX_BYTES;
  return {
    setPreserveDraftOnInterruption(preserve: boolean) {
      nativeModule()?.setPreserveDraftOnInterruption?.(preserve);
    },

    async startRecording(maxDurationMs = MAX_VOICE_DURATION_MS, options?: VoiceStartOptions) {
      const mod = nativeModule();
      if (!mod) {
        throw new VoiceRecorderError('unavailable', 'VoiceRecorderModule is unavailable');
      }
      const allowed = await ensureMicPermissionAndroid();
      if (!allowed) {
        throw new VoiceRecorderError('permission_denied', 'Microphone permission denied');
      }
      const allowExtended =
        Boolean(options?.preserveDraftOnInterruption) ||
        (typeof maxDurationMs === 'number' && maxDurationMs > MAX_VOICE_DURATION_MS);
      const clamped = clampMaxDuration(maxDurationMs, allowExtended);
      sessionMaxMs = clamped;
      sessionMaxBytes =
        clamped > MAX_VOICE_DURATION_MS ? MAX_POSTCARD_FILE_BYTES : FAMILY_MEDIA_MAX_BYTES;
      mod.setPreserveDraftOnInterruption?.(Boolean(options?.preserveDraftOnInterruption));
      try {
        return await mod.startRecording(clamped);
      } catch (err) {
        if (errorCodeOf(err) === 'permission_denied') {
          throw new VoiceRecorderError('permission_denied', 'Microphone permission denied');
        }
        throw new VoiceRecorderError('record_failed', err instanceof Error ? err.message : 'record_start_failed');
      }
    },

    async stopRecording() {
      const mod = nativeModule();
      if (!mod) {
        throw new VoiceRecorderError('unavailable', 'VoiceRecorderModule is unavailable');
      }
      let raw: {uri: string; durationMs: number; sizeBytes: number; mimeType: string};
      try {
        raw = await mod.stopRecording();
      } catch (err) {
        throw new VoiceRecorderError('record_failed', err instanceof Error ? err.message : 'record_stop_failed');
      }
      const durationMs = Math.min(sessionMaxMs, Math.max(0, Math.trunc(raw.durationMs)));
      const sizeBytes = Math.trunc(raw.sizeBytes);
      if (durationMs < MIN_VOICE_DURATION_MS) {
        await deleteLocalMediaFile(raw.uri);
        throw new VoiceRecorderError('too_short', 'Recording shorter than minimum duration');
      }
      if (!isSafeMediaCacheUri(raw.uri) || sizeBytes <= 0 || sizeBytes > sessionMaxBytes) {
        await deleteLocalMediaFile(raw.uri);
        throw new VoiceRecorderError('invalid_recording', 'Invalid voice recording output');
      }
      return {
        uri: raw.uri,
        durationMs,
        sizeBytes,
        mimeType: FAMILY_VOICE_MIME,
      };
    },

    async cancelRecording() {
      const mod = nativeModule();
      if (!mod) {
        return;
      }
      try {
        await mod.cancelRecording();
      } catch {
        // 취소 실패는 흐름을 막지 않는다
      }
    },

    async deleteLocalFile(uri: string) {
      return deleteLocalMediaFile(uri);
    },

    async downloadToCache(url: string) {
      const mod = nativeModule();
      if (!mod?.downloadToCache) {
        throw new VoiceRecorderError('unavailable', 'downloadToCache is unavailable');
      }
      const localUri = await mod.downloadToCache(url);
      if (!isSafeMediaCacheUri(localUri)) {
        throw new VoiceRecorderError('invalid_recording', 'Downloaded path outside family-media-cache');
      }
      return localUri;
    },
  };
}

let currentAdapter: VoiceRecorderAdapter | null = null;

export function voiceRecorder(): VoiceRecorderAdapter {
  if (!currentAdapter) {
    currentAdapter = createNativeAdapter();
  }
  return currentAdapter;
}

/** 테스트용: VoiceRecorderAdapter 교체(null 이면 기본 네이티브 어댑터로 복귀). */
export function setVoiceRecorderForTest(next: VoiceRecorderAdapter | null) {
  currentAdapter = next;
}
