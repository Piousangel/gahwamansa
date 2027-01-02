/**
 * 가화만사성 v5.0 2단 한국어 보이스 어댑터 (Android + iOS 동시 지원).
 * - 절대 우선순위: real-child > tier1-studio (.m4a) > tier2-supertonic (AI 고지) > system-fallback.
 * - iOS 물리 무음 스위치 상태에서도 어르신 음성이 정상 출력되도록 AVAudioSession Playback 카테고리를 설정한다.
 * - 오프라인·누락 자산·네트워크 오류 시 @mhpdev/react-native-speech(한국어 0.85~0.90x)로 무크래시 폴백한다.
 */
import Speech from '@mhpdev/react-native-speech';
import Sound from 'react-native-sound';
import {
  AUDIO_CODEC_SPEC,
  getAiDisclosureForKind,
  type VoicePlaybackKind,
} from './aiDisclosure';

export const VOICE_RATE_DEFAULT = 0.9;
export const VOICE_RATE_SLOW = 0.85;

export interface VoicePayload {
  readonly kind: VoicePlaybackKind;
  readonly uri?: string;
  readonly text: string;
  readonly rate: number;
  readonly codec?: typeof AUDIO_CODEC_SPEC.codec;
  readonly mimeType?: typeof AUDIO_CODEC_SPEC.mimeType;
  readonly aiDisclosure: boolean;
  readonly disclosureLabel?: string;
}

export interface ResolveVoiceInput {
  readonly realVoiceUri?: string | null;
  readonly bundledAssetUri?: string | null;
  readonly dynamicAudioUri?: string | null;
  readonly text: string;
  readonly slow?: boolean;
}

export interface VoicePlaybackDeps {
  readonly playAudioUri?: (uri: string, rate: number) => Promise<boolean>;
  readonly speakText?: (text: string, rate: number) => Promise<void>;
  readonly stopSpeech?: () => Promise<void>;
}

export interface VoicePlaybackResult {
  readonly ok: boolean;
  readonly playedKind: VoicePlaybackKind;
  readonly fallbackUsed: boolean;
  readonly aiDisclosure: boolean;
  readonly disclosureLabel?: string;
  readonly audioSessionCategory: 'Playback';
}

let activeSound: Sound | null = null;

function normalizeUri(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * iOS AVAudioSession Playback 카테고리(mixWithOthers: true)를 강제해
 * 하드웨어 무음 스위치 ON 상태에서도 어르신 음성이 안정적으로 재생되도록 보장한다.
 */
export function configureSeniorAudioSession(): 'Playback' {
  try {
    Sound.setCategory?.('Playback', true);
  } catch {
    // 네이티브 오디오 세션 미지원 환경에서도 흐름을 막지 않는다
  }
  return 'Playback';
}

export function resolveVoicePlayback(input: ResolveVoiceInput): VoicePayload {
  const rate = input.slow ? VOICE_RATE_SLOW : VOICE_RATE_DEFAULT;
  const text = input.text.trim();

  const realUri = normalizeUri(input.realVoiceUri);
  if (realUri) {
    const disclosure = getAiDisclosureForKind('real-child');
    return {
      kind: 'real-child',
      uri: realUri,
      text,
      rate,
      codec: AUDIO_CODEC_SPEC.codec,
      mimeType: AUDIO_CODEC_SPEC.mimeType,
      ...disclosure,
    };
  }

  const studioUri = normalizeUri(input.bundledAssetUri);
  if (studioUri) {
    const disclosure = getAiDisclosureForKind('tier1-studio');
    return {
      kind: 'tier1-studio',
      uri: studioUri,
      text,
      rate,
      codec: AUDIO_CODEC_SPEC.codec,
      mimeType: AUDIO_CODEC_SPEC.mimeType,
      ...disclosure,
    };
  }

  const dynamicUri = normalizeUri(input.dynamicAudioUri);
  if (dynamicUri) {
    const disclosure = getAiDisclosureForKind('tier2-supertonic');
    return {
      kind: 'tier2-supertonic',
      uri: dynamicUri,
      text,
      rate,
      codec: AUDIO_CODEC_SPEC.codec,
      mimeType: AUDIO_CODEC_SPEC.mimeType,
      ...disclosure,
    };
  }

  const disclosure = getAiDisclosureForKind('system-fallback');
  return {
    kind: 'system-fallback',
    text,
    rate,
    ...disclosure,
  };
}

function defaultPlayAudioUri(uri: string, rate: number): Promise<boolean> {
  return new Promise<boolean>(resolve => {
    try {
      const cleanPath = uri.startsWith('file://') ? decodeURIComponent(uri.slice('file://'.length)) : uri;
      const basePath = uri.startsWith('file://') || uri.startsWith('https://') ? '' : Sound.MAIN_BUNDLE;
      const sound = new Sound(cleanPath, basePath, err => {
        if (err) {
          try {
            sound.release();
          } catch {
            // 해제 오류 무시
          }
          resolve(false);
          return;
        }
        activeSound = sound;
        try {
          sound.setSpeed?.(rate);
          sound.setVolume?.(1.0);
        } catch {
          // 속도/볼륨 미지원 단말 안전 무시
        }
        sound.play(success => {
          if (activeSound === sound) {
            activeSound = null;
          }
          try {
            sound.release();
          } catch {
            // 해제 오류 무시
          }
          resolve(Boolean(success));
        });
      });
    } catch {
      resolve(false);
    }
  });
}

async function defaultSpeakKorean(text: string, rate: number): Promise<void> {
  await Speech.speak(text, {
    language: 'ko-KR',
    rate,
    pitch: 1.0,
    ducking: true,
  });
}

export async function stopV5VoicePlayback(deps?: Pick<VoicePlaybackDeps, 'stopSpeech'>): Promise<void> {
  if (activeSound) {
    const s = activeSound;
    activeSound = null;
    try {
      s.stop();
      s.release();
    } catch {
      // 정지 오류 무시
    }
  }
  try {
    if (deps?.stopSpeech) {
      await deps.stopSpeech();
    } else {
      await Speech.stop();
    }
  } catch {
    // TTS 정지 오류 무시
  }
}

export async function playResolvedVoice(
  payload: VoicePayload,
  deps: VoicePlaybackDeps = {},
): Promise<VoicePlaybackResult> {
  const audioSessionCategory = configureSeniorAudioSession();
  const playUri = deps.playAudioUri ?? defaultPlayAudioUri;
  const speakText = deps.speakText ?? defaultSpeakKorean;

  if (payload.uri && payload.kind !== 'system-fallback') {
    try {
      const played = await playUri(payload.uri, payload.rate);
      if (played) {
        return {
          ok: true,
          playedKind: payload.kind,
          fallbackUsed: false,
          aiDisclosure: payload.aiDisclosure,
          disclosureLabel: payload.disclosureLabel,
          audioSessionCategory,
        };
      }
    } catch {
      // 오프라인·네트워크 실패 시 system-fallback 진행
    }
  }

  try {
    if (payload.text.length > 0) {
      await speakText(payload.text, payload.rate);
    }
    return {
      ok: true,
      playedKind: 'system-fallback',
      fallbackUsed: payload.kind !== 'system-fallback',
      aiDisclosure: false,
      audioSessionCategory,
    };
  } catch {
    return {
      ok: false,
      playedKind: 'system-fallback',
      fallbackUsed: payload.kind !== 'system-fallback',
      aiDisclosure: false,
      audioSessionCategory,
    };
  }
}
