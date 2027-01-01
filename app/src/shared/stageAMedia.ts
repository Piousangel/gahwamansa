import {NativeModules} from 'react-native';
import {makeVoicePlayer, type VoicePlayer} from '../audio/voicePlayer';
import {isFeatureOn} from '../lib/features';
import {isNativeAudioClarityAvailable} from '../native/audioClarityBridge';
import {photoPicker, type PickedPhoto} from '../native/photoPicker';
import {voiceRecorder, type VoiceRecordingResult} from '../native/voiceRecorder';

export interface SafeRecordStartResult {
  readonly mode: 'native' | 'fallback' | 'permission_denied';
  readonly uri?: string;
}

export type SafePhotoPickResult =
  | {readonly status: 'picked'; readonly photo: PickedPhoto}
  | {readonly status: 'cancelled'}
  | {readonly status: 'permission_denied'}
  | {readonly status: 'fallback'};

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const code = 'code' in err ? String((err as {code?: unknown}).code ?? '') : '';
  if (code === 'permission_denied' || code === 'E_PERMISSION_DENIED') {
    return true;
  }
  const message = 'message' in err ? String((err as {message?: unknown}).message ?? '') : '';
  return /permission/i.test(message);
}

export interface SafeRecordStopResult {
  readonly mode: 'native' | 'fallback';
  readonly uri?: string;
  readonly durationSec?: number;
}

/**
 * 네이티브 오디오 재생기(makeVoicePlayer) 실연결 + 웹/미지원 환경 안전 폴백.
 */
export function createSafeStageAPlayer(): VoicePlayer | null {
  try {
    return makeVoicePlayer();
  } catch {
    return null;
  }
}

export async function playStageAVoice(
  player: VoicePlayer | null,
  uri: string | undefined,
  durationSec: number,
  rate: 0.85 | 1.0 = 1.0,
): Promise<'native' | 'fallback'> {
  if (!uri) {
    return 'fallback';
  }
  if (uri.startsWith('android.resource://') && isNativeAudioClarityAvailable()) {
    try {
      const clarityMod = NativeModules.GahwaAudioClarity as
        | {
            playWithClarity?: (
              sourceUri: string,
              speed: number,
              boostMillibels: number,
              speakerphone: boolean,
            ) => Promise<boolean>;
          }
        | undefined;
      const ok = await clarityMod?.playWithClarity?.(uri, rate, rate < 1 ? 400 : 0, true);
      if (ok) {
        return 'native';
      }
    } catch {
      // 네이티브 브리지 실패 시 VoicePlayer 폴백 진행
    }
  }
  if (!player) {
    return 'fallback';
  }
  try {
    player.setRate?.(rate);
    const ok = await player.play(uri, Math.max(0, durationSec) * 1000);
    return ok ? 'native' : 'fallback';
  } catch {
    return 'fallback';
  }
}

export async function stopStageAVoice(player: VoicePlayer | null): Promise<void> {
  if (isNativeAudioClarityAvailable()) {
    try {
      const clarityMod = NativeModules.GahwaAudioClarity as
        | {stop?: () => Promise<boolean>}
        | undefined;
      await clarityMod?.stop?.();
    } catch {
      // 정리 오류 무시
    }
  }
  if (!player) {
    return;
  }
  try {
    await player.stop();
  } catch {
    // 정리 오류 무시
  }
}

export async function releaseStageAVoice(player: VoicePlayer | null): Promise<void> {
  if (isNativeAudioClarityAvailable()) {
    try {
      const clarityMod = NativeModules.GahwaAudioClarity as
        | {stop?: () => Promise<boolean>}
        | undefined;
      await clarityMod?.stop?.();
    } catch {
      // 해제 오류 무시
    }
  }
  if (!player) {
    return;
  }
  try {
    await player.release();
  } catch {
    // 해제 오류 무시
  }
}

export async function startStageARecording(maxDurationMs: number): Promise<SafeRecordStartResult> {
  if (!isFeatureOn('voicePhotoLetters')) {
    return {mode: 'fallback'};
  }
  try {
    const started = await voiceRecorder().startRecording(maxDurationMs);
    return {mode: 'native', uri: started.uri};
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return {mode: 'permission_denied'};
    }
    return {mode: 'fallback'};
  }
}

export async function stopStageARecording(): Promise<SafeRecordStopResult> {
  if (!isFeatureOn('voicePhotoLetters')) {
    return {mode: 'fallback'};
  }
  try {
    const stopped: VoiceRecordingResult = await voiceRecorder().stopRecording();
    return {
      mode: 'native',
      uri: stopped.uri,
      durationSec: Math.max(1, Math.round(stopped.durationMs / 1000)),
    };
  } catch {
    return {mode: 'fallback'};
  }
}

export async function cancelStageARecording(): Promise<void> {
  if (!isFeatureOn('voicePhotoLetters')) {
    return;
  }
  try {
    await voiceRecorder().cancelRecording();
  } catch {
    // 취소 오류 무시
  }
}

export async function pickStageAFamilyPhotoDetailed(): Promise<SafePhotoPickResult> {
  try {
    const picked = await photoPicker().pickPhoto();
    if (!picked) {
      return {status: 'cancelled'};
    }
    return {status: 'picked', photo: picked};
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return {status: 'permission_denied'};
    }
    return {status: 'fallback'};
  }
}

export async function pickStageAFamilyPhoto(): Promise<PickedPhoto | null> {
  const result = await pickStageAFamilyPhotoDetailed();
  return result.status === 'picked' ? result.photo : null;
}
