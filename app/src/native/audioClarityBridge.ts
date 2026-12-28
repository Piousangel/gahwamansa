import {NativeModules, Platform} from 'react-native';

export interface AudioClarityConfig {
  readonly playbackRate: 0.85 | 1.0;
  readonly consonantBoostDb: number; // +4 dB at 2kHz~4kHz
  readonly boostCenterHz: number; // 3000 Hz
  readonly speakerphone: boolean;
}

export interface AudioClarityStatus {
  readonly mode: 'native' | 'web_audio' | 'fallback';
  readonly playing: boolean;
  readonly config: AudioClarityConfig;
}

interface GahwaAudioClarityNative {
  playWithClarity(
    uri: string,
    speed: number,
    boostMillibels: number,
    speakerphone: boolean,
  ): Promise<boolean>;
  setPlaybackRate(speed: number): Promise<boolean>;
  setConsonantBoostEnabled(enabled: boolean): Promise<boolean>;
  setSpeakerphoneEnabled(enabled: boolean): Promise<boolean>;
  stop(): Promise<boolean>;
}

export const DEFAULT_CLARITY_CONFIG: AudioClarityConfig = {
  playbackRate: 0.85,
  consonantBoostDb: 4,
  boostCenterHz: 3000,
  speakerphone: true,
};

interface WebAudioFilterChain {
  close(): void;
  setBoostDb(db: number): void;
}

function getNativeClarity(): GahwaAudioClarityNative | undefined {
  return NativeModules.GahwaAudioClarity as GahwaAudioClarityNative | undefined;
}

export function isNativeAudioClarityAvailable(): boolean {
  const mod = getNativeClarity();
  return Platform.OS === 'android' && typeof mod?.playWithClarity === 'function';
}

/**
 * 웹/프리뷰 안전 폴백: Web Audio API BiquadFilterNode(peaking 3000Hz, Q=1.1, +4dB) 생성.
 */
function createWebAudioClarityFallback(config: AudioClarityConfig): WebAudioFilterChain | null {
  try {
    const g = globalThis as unknown as {
      AudioContext?: new () => {
        currentTime: number;
        destination: unknown;
        createBiquadFilter(): {
          type: string;
          frequency: {value: number};
          Q: {value: number};
          gain: {value: number};
          connect(dest: unknown): void;
        };
        createOscillator(): {
          type: string;
          frequency: {setValueAtTime(v: number, t: number): void};
          connect(dest: unknown): void;
          start(t: number): void;
          stop(t: number): void;
        };
        createGain(): {
          gain: {
            setValueAtTime(v: number, t: number): void;
            exponentialRampToValueAtTime(v: number, t: number): void;
          };
          connect(dest: unknown): void;
        };
        close(): Promise<void> | void;
      };
    };
    const AudioCtor = g.AudioContext;
    if (!AudioCtor) {
      return null;
    }
    const ctx = new AudioCtor();
    const filter = ctx.createBiquadFilter();
    filter.type = 'peaking';
    filter.frequency.value = config.boostCenterHz;
    filter.Q.value = 1.1;
    filter.gain.value = config.consonantBoostDb;
    filter.connect(ctx.destination);

    return {
      setBoostDb(db: number) {
        filter.gain.value = db;
      },
      close() {
        try {
          ctx.close();
        } catch {
          // 정리 오류 무시
        }
      },
    };
  } catch {
    return null;
  }
}

export interface AudioClarityController {
  play(uri: string | undefined, options?: Partial<AudioClarityConfig>): Promise<AudioClarityStatus>;
  setSlowClearMode(enabled: boolean): Promise<AudioClarityStatus>;
  stop(): Promise<AudioClarityStatus>;
  getStatus(): AudioClarityStatus;
  release(): Promise<void>;
}

/**
 * 0.85x 피치 보존 + 2kHz~4kHz +4dB 자음 명료도 EQ + 스피커폰 강제 출력 오디오 브리지.
 * - Android 실기기: Kotlin GahwaAudioClarityModule(MediaPlayer PlaybackParams + Equalizer + AudioManager) 호출.
 * - 웹/테스트 환경: Web Audio BiquadFilterNode(3000Hz +4dB) 및 상태 기반 안전 폴백.
 */
export function createAudioClarityController(
  initial: Partial<AudioClarityConfig> = {},
): AudioClarityController {
  let config: AudioClarityConfig = {
    ...DEFAULT_CLARITY_CONFIG,
    ...initial,
  };
  let playing = false;
  let activeMode: 'native' | 'web_audio' | 'fallback' = 'fallback';
  let webChain: WebAudioFilterChain | null = null;

  const status = (): AudioClarityStatus => ({
    mode: activeMode,
    playing,
    config: {...config},
  });

  return {
    async play(uri, options) {
      if (options) {
        config = {...config, ...options};
      }
      const nativeMod = getNativeClarity();
      if (isNativeAudioClarityAvailable() && nativeMod && uri) {
        try {
          const boostMb = Math.round(config.consonantBoostDb * 100);
          const ok = await nativeMod.playWithClarity(
            uri,
            config.playbackRate,
            boostMb,
            config.speakerphone,
          );
          if (ok) {
            playing = true;
            activeMode = 'native';
            return status();
          }
        } catch {
          // 네이티브 재생 실패 시 폴백 전환
        }
      }

      webChain?.close();
      webChain = createWebAudioClarityFallback(config);
      playing = true;
      activeMode = webChain ? 'web_audio' : 'fallback';
      return status();
    },

    async setSlowClearMode(enabled) {
      config = {
        ...config,
        playbackRate: enabled ? 0.85 : 1.0,
        consonantBoostDb: enabled ? 4 : 0,
      };
      const nativeMod = getNativeClarity();
      if (isNativeAudioClarityAvailable() && nativeMod) {
        try {
          await nativeMod.setPlaybackRate(config.playbackRate);
          await nativeMod.setConsonantBoostEnabled(enabled);
        } catch {
          // 무시
        }
      }
      webChain?.setBoostDb(config.consonantBoostDb);
      return status();
    },

    async stop() {
      const nativeMod = getNativeClarity();
      if (isNativeAudioClarityAvailable() && nativeMod) {
        try {
          await nativeMod.stop();
        } catch {
          // 무시
        }
      }
      webChain?.close();
      webChain = null;
      playing = false;
      return status();
    },

    getStatus: status,

    async release() {
      await this.stop();
    },
  };
}
