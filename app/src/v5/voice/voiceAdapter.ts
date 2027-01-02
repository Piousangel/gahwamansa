/**
 * 가화만사성 v5.0 2단 한국어 보이스 어댑터 (Android + iOS 동시 지원).
 * - 절대 우선순위: real-child > tier1-studio (.m4a) > tier2-supertonic (AI 고지) > system-fallback.
 * - iOS 물리 무음 스위치 상태에서도 어르신 음성이 정상 출력되도록 AVAudioSession Playback 카테고리를 설정한다.
 * - iOS AVSpeechUtterance 속도 스케일(기본 0.5)에 맞춰 0.90->0.45 / 0.85->0.425 보정 + silentMode: 'ignore'를 적용한다.
 * - 동시 재생 진입 시 선행 음성을 즉시 정지하고, 원격 https:// .m4a는 로컬 캐시 선다운로드 후 file:// 로 재생한다.
 * - 오프라인·누락 자산·네트워크 오류 시 @mhpdev/react-native-speech(한국어)로 무크래시 폴백한다.
 */
import {Platform} from 'react-native';
import Speech from '@mhpdev/react-native-speech';
import Sound from 'react-native-sound';
import {deleteLocalMediaFile} from '../../native/mediaCache';
import {voiceRecorder} from '../../native/voiceRecorder';
import {
  AUDIO_CODEC_SPEC,
  VOICE_BADGE_AI_GUIDE,
  getAiDisclosureForKind,
  getVoiceBadgeMeta,
  type VoiceBadgeMeta,
  type VoicePlaybackKind,
  type VoicePriorityTier,
} from './aiDisclosure';
import {
  getVoicePackClipByUri,
  isBundledVoicePackUri,
} from './voicePackRegistry';

export {VOICE_BADGE_AI_GUIDE, getVoiceBadgeMeta};
export type {VoiceBadgeMeta, VoicePriorityTier};

export const VOICE_RATE_DEFAULT = 0.9;
export const VOICE_RATE_DYNAMIC_SENIOR = 0.88;
export const VOICE_RATE_SLOW = 0.85;

export interface VoicePayload {
  readonly kind: VoicePlaybackKind;
  readonly voiceTier: VoicePriorityTier;
  readonly voiceBadge: VoiceBadgeMeta;
  readonly uri?: string;
  readonly voicePackClipId?: string;
  readonly familySpeakerName?: string;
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
  readonly familySpeakerName?: string | null;
  readonly preferDynamicSeniorRate?: boolean;
  readonly text: string;
  readonly slow?: boolean;
}

export interface VoicePlaybackDeps {
  readonly playAudioUri?: (uri: string, rate: number) => Promise<boolean>;
  readonly speakText?: (text: string, rate: number) => Promise<void>;
  readonly stopSpeech?: () => Promise<void>;
  readonly downloadRemote?: (url: string) => Promise<string>;
  readonly deleteTempFile?: (uri: string) => Promise<boolean>;
}

export interface VoicePlaybackResult {
  readonly ok: boolean;
  readonly playedKind: VoicePlaybackKind;
  readonly voiceTier?: VoicePriorityTier;
  readonly voiceBadge?: VoiceBadgeMeta;
  readonly fallbackUsed: boolean;
  readonly aiDisclosure: boolean;
  readonly disclosureLabel?: string;
  readonly audioSessionCategory: 'Playback';
}

let activeSound: Sound | null = null;
let activeSoundResolve: ((played: boolean) => void) | null = null;
let playbackGen = 0;

function normalizeUri(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Android(1.0 = 보통)와 iOS AVSpeechUtterance(0.5 = 보통)의 속도 스케일 차이를 보정한다.
 * - 0.90 -> iOS 0.45 / Android 0.90
 * - 0.85 -> iOS 0.425 / Android 0.85
 */
export function toPlatformSpeechRate(
  rate: number,
  platformOs: string = Platform.OS,
): number {
  const safe = Number.isFinite(rate) ? Math.max(0.5, Math.min(1.2, rate)) : VOICE_RATE_DEFAULT;
  if (platformOs === 'ios') {
    return Number((safe * 0.5).toFixed(3));
  }
  return safe;
}

/**
 * Fun-CosyVoice3 보이스팩 v1 42클립은 이미 어르신 0.90x 속도로 마스터링되어 있으므로
 * 기본(0.90x) 재생 시 1.0배속(이중 감속 방지), 느리게(0.85x) 시 0.944배속으로 보정한다.
 */
export function toBundledAudioPlaybackRate(uri: string, targetRate: number): number {
  const safe = Number.isFinite(targetRate) ? Math.max(0.5, Math.min(1.2, targetRate)) : VOICE_RATE_DEFAULT;
  if (isBundledVoicePackUri(uri)) {
    return Number(Math.max(0.5, Math.min(1.5, safe / VOICE_RATE_DEFAULT)).toFixed(3));
  }
  return safe;
}

/**
 * iOS AVAudioSession Playback 카테고리 및 SpokenAudio 모드를 강제해
 * 하드웨어 무음 스위치 ON 상태에서도 어르신 음성이 안정적으로 재생되도록 보장한다.
 * - H-2: iOS RNSound.mm은 mixWithOthers=true 시 Playback에서 금지된 AllowBluetooth 옵션을
 *   결합해 CoreAudio paramErr(-50)으로 실패하므로, iOS에서는 mixWithOthers=false +
 *   enableInSilenceMode(true)로 AVAudioSessionCategoryPlayback을 확실히 활성화한다.
 * - Android에서는 STREAM_MUSIC + mixWithOthers=true를 유지한다.
 */
type SoundStaticWithIosSilence = typeof Sound & {
  enableInSilenceMode?: (enabled: boolean) => void;
};

export function configureSeniorAudioSession(platformOs: string = Platform.OS): 'Playback' {
  try {
    if (platformOs === 'ios') {
      Sound.setCategory?.('Playback', false);
      (Sound as SoundStaticWithIosSilence).enableInSilenceMode?.(true);
      Sound.setMode?.('SpokenAudio');
    } else {
      Sound.setCategory?.('Playback', true);
    }
  } catch {
    // 네이티브 오디오 세션 미지원 환경에서도 흐름을 막지 않는다
  }
  return 'Playback';
}

export function resolveVoicePlayback(input: ResolveVoiceInput): VoicePayload {
  const rate = input.slow ? VOICE_RATE_SLOW : VOICE_RATE_DEFAULT;
  const dynamicRate = input.slow
    ? VOICE_RATE_SLOW
    : input.preferDynamicSeniorRate
      ? VOICE_RATE_DYNAMIC_SENIOR
      : VOICE_RATE_DEFAULT;
  const text = input.text.trim();
  const speakerName =
    typeof input.familySpeakerName === 'string' && input.familySpeakerName.trim().length > 0
      ? input.familySpeakerName.trim()
      : undefined;

  const realUri = normalizeUri(input.realVoiceUri);
  if (realUri) {
    const disclosure = getAiDisclosureForKind('real-child');
    const voiceBadge = getVoiceBadgeMeta('real-child', speakerName);
    return {
      kind: 'real-child',
      voiceTier: voiceBadge.tier,
      voiceBadge,
      uri: realUri,
      ...(speakerName ? {familySpeakerName: speakerName} : {}),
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
    const voiceBadge = getVoiceBadgeMeta('tier1-studio');
    const packClip = getVoicePackClipByUri(studioUri);
    return {
      kind: 'tier1-studio',
      voiceTier: voiceBadge.tier,
      voiceBadge,
      uri: studioUri,
      ...(packClip ? {voicePackClipId: packClip.clipId} : {}),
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
    const voiceBadge = getVoiceBadgeMeta('tier2-supertonic');
    return {
      kind: 'tier2-supertonic',
      voiceTier: voiceBadge.tier,
      voiceBadge,
      uri: dynamicUri,
      text,
      rate: dynamicRate,
      codec: AUDIO_CODEC_SPEC.codec,
      mimeType: AUDIO_CODEC_SPEC.mimeType,
      ...disclosure,
    };
  }

  const disclosure = getAiDisclosureForKind('system-fallback');
  const voiceBadge = getVoiceBadgeMeta('system-fallback');
  return {
    kind: 'system-fallback',
    voiceTier: voiceBadge.tier,
    voiceBadge,
    text,
    rate: dynamicRate,
    ...disclosure,
  };
}

/**
 * 3단계 우선순위(실제 가족 육성 > 42클립 Fun-CosyVoice3 > 0.88x 어르신 동적 텍스트 폴백) 리졸버.
 * - 동적 사용자 텍스트는 iOS 0.44(= 0.88 * 0.5) / Android 0.88 차분한 어르신 속도로 재생한다.
 */
export function resolveDynamicSeniorVoice(
  input: Omit<ResolveVoiceInput, 'preferDynamicSeniorRate'>,
): VoicePayload {
  return resolveVoicePlayback({
    ...input,
    preferDynamicSeniorRate: true,
  });
}

async function defaultDownloadRemote(url: string): Promise<string> {
  const rec = voiceRecorder();
  if (!rec.downloadToCache) {
    throw new Error('downloadToCache_unavailable');
  }
  return rec.downloadToCache(url);
}

function defaultPlayAudioUri(
  uri: string,
  rate: number,
  expectedGen: number = playbackGen,
): Promise<boolean> {
  const myGen = expectedGen;
  return new Promise<boolean>(resolve => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) {
        return;
      }
      settled = true;
      if (activeSoundResolve === finish) {
        activeSoundResolve = null;
      }
      resolve(ok);
    };

    try {
      // 원격 https:// 는 반드시 선다운로드된 file:// 경로로만 재생해 iOS 동기 블로킹을 차단한다
      if (uri.startsWith('https://') || uri.startsWith('http://')) {
        finish(false);
        return;
      }
      const cleanPath = uri.startsWith('file://') ? decodeURIComponent(uri.slice('file://'.length)) : uri;
      const basePath = uri.startsWith('file://') ? '' : Sound.MAIN_BUNDLE;
      let sound: Sound | null = null;
      let loadError: unknown = null;
      let callbackFired = false;

      const startLoadedSound = () => {
        if (!sound || settled) {
          return;
        }
        if (loadError || myGen !== playbackGen) {
          try {
            sound.release();
          } catch {
            // 해제 오류 무시
          }
          finish(false);
          return;
        }
        activeSound = sound;
        activeSoundResolve = finish;
        const playingSound = sound;
        const playbackRate = toBundledAudioPlaybackRate(cleanPath, rate);

        // L-1: iOS New Arch에서 react-native-sound setVolume(1.0)이 2인자/3인자 불일치 예외를 유발하므로
        // 기본 볼륨이 이미 1.0인 iOS에서는 생략하고 Android에서만 명시 설정한다.
        if (Platform.OS === 'android') {
          try {
            playingSound.setVolume?.(1.0);
          } catch {
            // 볼륨 미지원 단말 안전 무시
          }
        }

        // H-1: Android MediaPlayer.setPlaybackParams()는 Prepared 상태에서 즉시 start()를 실행해
        // Sound.kt play()가 isPlaying 조기 반환(완료 콜백 0회 · 누수)되는 문제가 있으므로,
        // playbackRate === 1이면 setSpeed를 생략하고, 비-1.0 배속은 iOS는 play() 전, Android는 play() 직후 적용한다.
        if (Platform.OS === 'ios' && playbackRate !== 1) {
          try {
            playingSound.setSpeed?.(playbackRate);
          } catch {
            // 속도 미지원 단말 안전 무시
          }
        }

        playingSound.play(success => {
          if (activeSound === playingSound) {
            activeSound = null;
          }
          try {
            playingSound.release();
          } catch {
            // 해제 오류 무시
          }
          finish(Boolean(success));
        });

        if (Platform.OS !== 'ios' && playbackRate !== 1) {
          try {
            playingSound.setSpeed?.(playbackRate);
          } catch {
            // 속도 미지원 단말 안전 무시
          }
        }
      };

      // 생성자 안에서 로드 콜백이 동기 호출될 때도 안전하게 초기화 순서를 보장한다
      sound = new Sound(cleanPath, basePath, err => {
        loadError = err ?? null;
        callbackFired = true;
        if (sound) {
          startLoadedSound();
        }
      });
      if (callbackFired) {
        startLoadedSound();
      }
    } catch {
      finish(false);
    }
  });
}

async function defaultSpeakKorean(text: string, rate: number): Promise<void> {
  await Speech.speak(text, {
    language: 'ko-KR',
    rate: toPlatformSpeechRate(rate, Platform.OS),
    pitch: 1.0,
    ducking: true,
    silentMode: 'ignore',
  } as Parameters<typeof Speech.speak>[1]);
}

async function stopActivePlaybackHandles(
  deps?: Pick<VoicePlaybackDeps, 'stopSpeech'>,
): Promise<void> {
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
  if (activeSoundResolve) {
    const settle = activeSoundResolve;
    activeSoundResolve = null;
    settle(false);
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

export async function stopV5VoicePlayback(
  deps?: Pick<VoicePlaybackDeps, 'stopSpeech'>,
): Promise<void> {
  playbackGen += 1;
  await stopActivePlaybackHandles(deps);
}

export async function playResolvedVoice(
  payload: VoicePayload,
  deps: VoicePlaybackDeps = {},
): Promise<VoicePlaybackResult> {
  // H-3 & H-4: await 이전에 세대 번호를 동기 발급해 빠른 연타 2중 재생 레이스를 원천 차단한다
  const myGen = ++playbackGen;
  await stopActivePlaybackHandles(deps);
  const audioSessionCategory = configureSeniorAudioSession();
  const resolvedBadge =
    payload.voiceBadge ?? getVoiceBadgeMeta(payload.kind, payload.familySpeakerName);
  const fallbackBadge = getVoiceBadgeMeta('system-fallback');

  const makeAborted = (): VoicePlaybackResult => ({
    ok: false,
    playedKind: payload.kind,
    voiceTier: resolvedBadge.tier,
    voiceBadge: resolvedBadge,
    fallbackUsed: false,
    aiDisclosure: false,
    audioSessionCategory,
  });

  if (myGen !== playbackGen) {
    return makeAborted();
  }

  const playUri =
    deps.playAudioUri ?? ((uri: string, rate: number) => defaultPlayAudioUri(uri, rate, myGen));
  const speakText = deps.speakText ?? defaultSpeakKorean;
  const deleteTempFile = deps.deleteTempFile ?? deleteLocalMediaFile;

  if (payload.uri && payload.kind !== 'system-fallback') {
    let playbackUri = payload.uri;
    let downloadedTempUri: string | null = null;
    try {
      // M-4: 원격 https:// URL은 로컬 캐시에 선다운로드 후 file:// 로 재생한다
      if (payload.uri.startsWith('https://')) {
        if (deps.downloadRemote || !deps.playAudioUri) {
          const downloader = deps.downloadRemote ?? defaultDownloadRemote;
          downloadedTempUri = await downloader(payload.uri);
          if (myGen !== playbackGen) {
            return makeAborted();
          }
          playbackUri = downloadedTempUri;
        }
      }
      const played = await playUri(playbackUri, payload.rate);
      if (played) {
        return {
          ok: true,
          playedKind: payload.kind,
          voiceTier: resolvedBadge.tier,
          voiceBadge: resolvedBadge,
          fallbackUsed: false,
          aiDisclosure: payload.aiDisclosure,
          disclosureLabel: payload.disclosureLabel,
          audioSessionCategory,
        };
      }
      // 후속 재생/정지로 중단된 경우 이전 텍스트의 기기 TTS 폴백 오재생을 차단한다
      if (myGen !== playbackGen) {
        return makeAborted();
      }
    } catch {
      if (myGen !== playbackGen) {
        return makeAborted();
      }
      // 오프라인·네트워크 실패 시 system-fallback 진행
    } finally {
      if (downloadedTempUri) {
        await deleteTempFile(downloadedTempUri).catch(() => {});
      }
    }
  }

  if (myGen !== playbackGen) {
    return makeAborted();
  }

  // C-1: text가 비어 있는 녹음 미리듣기 등에서는 기계 TTS 오재생을 원천 차단한다
  if (payload.text.length === 0) {
    return makeAborted();
  }

  try {
    await speakText(payload.text, payload.rate);
    return {
      ok: true,
      playedKind: 'system-fallback',
      voiceTier: fallbackBadge.tier,
      voiceBadge: fallbackBadge,
      fallbackUsed: payload.kind !== 'system-fallback',
      aiDisclosure: false,
      audioSessionCategory,
    };
  } catch {
    return {
      ok: false,
      playedKind: 'system-fallback',
      voiceTier: fallbackBadge.tier,
      voiceBadge: fallbackBadge,
      fallbackUsed: payload.kind !== 'system-fallback',
      aiDisclosure: false,
      audioSessionCategory,
    };
  }
}
