import {makeVoicePlayer, type VoicePlayer} from '../audio/voicePlayer';
import {isFeatureOn} from '../lib/features';
import {photoPicker, type PickedPhoto} from '../native/photoPicker';
import {voiceRecorder, type VoiceRecordingResult} from '../native/voiceRecorder';

export interface SafeRecordStartResult {
  readonly mode: 'native' | 'fallback';
  readonly uri?: string;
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
  if (!player) {
    return 'fallback';
  }
  try {
    player.setRate?.(rate);
    if (!uri) {
      return 'fallback';
    }
    const ok = await player.play(uri, Math.max(0, durationSec) * 1000);
    return ok ? 'native' : 'fallback';
  } catch {
    return 'fallback';
  }
}

export async function stopStageAVoice(player: VoicePlayer | null): Promise<void> {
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
  } catch {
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

export async function pickStageAFamilyPhoto(): Promise<PickedPhoto | null> {
  try {
    return await photoPicker().pickPhoto();
  } catch {
    return null;
  }
}
