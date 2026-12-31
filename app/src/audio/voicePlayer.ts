// B안 Phase B3-2: 15초 가족 음성 재생기(react-native-sound 0.13.0 재사용).
// - 재생 시작 전 audioCore 의 BGM/TTS 를 자동 정지해 오디오 상호 배타성을 보장한다.
// - 반대로 audioCore 의 BGM/TTS 가 시작되거나 stopAll(백그라운드)이 불리면 이 재생기도 자동 정지한다.
// - Signed URL(https://)은 family-media-cache/ 에 임시 다운로드 후 로컬 재생하고, 정지·해제·언마운트 시 임시 파일을 삭제한다.
// - file:// (녹음 미리듣기)는 직접 재생하며 호출자 원본 파일은 삭제하지 않는다.
import {soundCategory} from './engines';
import {audio} from './instance';
import {deleteLocalMediaFile} from '../native/mediaCache';
import {voiceRecorder} from '../native/voiceRecorder';

export type VoicePlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export type VoicePlayerState = {
  status: VoicePlayerStatus;
  positionMs: number;
  durationMs: number;
};

export type NativeSoundInstance = {
  play(onEnd: (success: boolean) => void): void;
  pause(): void;
  stop(cb?: () => void): void;
  release(): void;
  getDuration(): number;
  getCurrentTime(cb: (seconds: number, isPlaying: boolean) => void): void;
  setSpeed?(value: number): void;
  setVolume?(value: number): void;
};

export type VoicePlayerDeps = {
  loadFile?: (localFilePath: string) => Promise<NativeSoundInstance>;
  downloadRemote?: (url: string) => Promise<string>;
  deleteTempFile?: (uri: string) => Promise<boolean>;
  stopCoreAudio?: () => Promise<void>;
  registerWithCoreAudio?: (stopFn: () => void) => () => void;
};

export type VoicePlayer = {
  getState(): VoicePlayerState;
  subscribe(listener: (state: VoicePlayerState) => void): () => void;
  play(sourceUri: string, knownDurationMs?: number): Promise<boolean>;
  pause(): void;
  resume(): void;
  toggle(sourceUri: string, knownDurationMs?: number): Promise<void>;
  setRate?(rate: 0.85 | 1.0): void;
  setVolume?(vol: number): void;
  stop(): Promise<void>;
  release(): Promise<void>;
};

/** 밀리초를 `0:08` 형식으로 표기한다(음수·비유한 값은 0:00). */
export function formatVoiceTime(ms: number): string {
  const safeMs = typeof ms === 'number' && Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const totalSec = Math.floor(safeMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function stripFileScheme(uri: string): string {
  return uri.startsWith('file://') ? decodeURIComponent(uri.slice('file://'.length)) : uri;
}

function defaultLoadFile(localUri: string): Promise<NativeSoundInstance> {
  return new Promise((resolve, reject) => {
    try {
      const Sound = require('react-native-sound').default ?? require('react-native-sound');
      Sound.setCategory?.(soundCategory(), true);
      if (localUri.startsWith('android.resource://')) {
        const rawMatch = localUri.match(/\/raw\/([A-Za-z0-9_]+)(?:\.[A-Za-z0-9]+)?$/);
        const resourceName = rawMatch ? rawMatch[1] : localUri;
        const sound = new Sound(resourceName, Sound.MAIN_BUNDLE, (err: unknown) => {
          if (err) {
            reject(err);
            return;
          }
          resolve(sound as NativeSoundInstance);
        });
        return;
      }
      const path = stripFileScheme(localUri);
      const sound = new Sound(path, '', (err: unknown) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(sound as NativeSoundInstance);
      });
    } catch (err) {
      reject(err);
    }
  });
}

async function defaultDownloadRemote(url: string): Promise<string> {
  const rec = voiceRecorder();
  if (!rec.downloadToCache) {
    throw new Error('downloadToCache unavailable');
  }
  return rec.downloadToCache(url);
}

const POLL_MS = 100;

export function createVoicePlayer(deps: VoicePlayerDeps = {}): VoicePlayer {
  const loadFile = deps.loadFile ?? defaultLoadFile;
  const downloadRemote = deps.downloadRemote ?? defaultDownloadRemote;
  const deleteTempFile = deps.deleteTempFile ?? deleteLocalMediaFile;
  const stopCoreAudio = deps.stopCoreAudio ?? (() => audio().stopAll());
  const registerWithCoreAudio =
    deps.registerWithCoreAudio ??
    ((stopFn: () => void) => audio().registerExclusivePlayer?.(stopFn) ?? (() => {}));

  let state: VoicePlayerState = {status: 'idle', positionMs: 0, durationMs: 0};
  const listeners = new Set<(s: VoicePlayerState) => void>();
  let sound: NativeSoundInstance | null = null;
  let activeUri: string | null = null;
  let downloadedTempUri: string | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let unsubCore: (() => void) | null = null;
  let gen = 0;
  let currentRate: 0.85 | 1.0 = 1.0;
  let currentVolume = 1.0;

  const emit = (next: VoicePlayerState) => {
    state = next;
    listeners.forEach(l => l(state));
  };

  const stopPolling = () => {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const startPolling = () => {
    stopPolling();
    pollTimer = setInterval(() => {
      const currentSound = sound;
      if (!currentSound || state.status !== 'playing') {
        return;
      }
      try {
        currentSound.getCurrentTime(sec => {
          if (sound !== currentSound || state.status !== 'playing') {
            return;
          }
          const pos = Math.max(0, Math.round(sec * 1000));
          const capped = state.durationMs > 0 ? Math.min(state.durationMs, pos) : pos;
          emit({...state, positionMs: capped});
        });
      } catch {
        // 무시
      }
    }, POLL_MS);
  };

  const cleanupTempFile = async () => {
    const temp = downloadedTempUri;
    downloadedTempUri = null;
    if (temp) {
      try {
        await deleteTempFile(temp);
      } catch {
        // 임시 파일 정리 실패는 흐름을 막지 않는다
      }
    }
  };

  const teardownSound = async (nextStatus: VoicePlayerStatus = 'idle') => {
    gen += 1;
    stopPolling();
    if (unsubCore) {
      unsubCore();
      unsubCore = null;
    }
    const s = sound;
    sound = null;
    activeUri = null;
    if (s) {
      try {
        s.stop();
      } catch {
        // 무시
      }
      try {
        s.release();
      } catch {
        // 무시
      }
    }
    await cleanupTempFile();
    emit({status: nextStatus, positionMs: 0, durationMs: state.durationMs});
  };

  const startPlayback = (s: NativeSoundInstance, myGen: number) => {
    try {
      s.setVolume?.(currentVolume);
      s.setSpeed?.(currentRate);
    } catch {
      // 일부 단말 미지원 시 안전 무시
    }
    emit({...state, status: 'playing'});
    startPolling();
    try {
      s.play(ok => {
        if (myGen !== gen) {
          return;
        }
        teardownSound(ok ? 'idle' : 'error').catch(() => {});
      });
    } catch {
      if (myGen === gen) {
        teardownSound('error').catch(() => {});
      }
    }
  };

  const player: VoicePlayer = {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async play(sourceUri, knownDurationMs = 0) {
      const trimmed = sourceUri.trim();
      if (!trimmed) {
        emit({status: 'error', positionMs: 0, durationMs: knownDurationMs});
        return false;
      }
      await teardownSound('loading');
      const myGen = ++gen;
      emit({status: 'loading', positionMs: 0, durationMs: knownDurationMs});

      // 재생 시작 전 audioCore 의 BGM·TTS 를 정지해 상호 배타성 보장
      try {
        await stopCoreAudio();
      } catch {
        // 무시
      }
      if (myGen !== gen) {
        return false;
      }

      let localUri = trimmed;
      let tempUri: string | null = null;
      try {
        if (trimmed.startsWith('https://')) {
          tempUri = await downloadRemote(trimmed);
          if (myGen !== gen) {
            await deleteTempFile(tempUri).catch(() => {});
            return false;
          }
          localUri = tempUri;
          downloadedTempUri = tempUri;
        } else if (!trimmed.startsWith('file://') && !trimmed.startsWith('android.resource://')) {
          throw new Error('unsupported_audio_scheme');
        }

        const loaded = await loadFile(localUri);
        if (myGen !== gen) {
          try {
            loaded.release();
          } catch {
            // 무시
          }
          if (tempUri) {
            downloadedTempUri = null;
            await deleteTempFile(tempUri).catch(() => {});
          }
          return false;
        }
        sound = loaded;
        activeUri = trimmed;
        const nativeDurSec = loaded.getDuration();
        const resolvedDurationMs =
          typeof nativeDurSec === 'number' && Number.isFinite(nativeDurSec) && nativeDurSec > 0
            ? Math.round(nativeDurSec * 1000)
            : knownDurationMs;
        emit({status: 'playing', positionMs: 0, durationMs: resolvedDurationMs});

        // audioCore 쪽에서 BGM/TTS 시작 또는 백그라운드 stopAll 시 이 재생기도 자동 정지
        unsubCore = registerWithCoreAudio(() => {
          teardownSound('idle').catch(() => {});
        });
        startPlayback(loaded, myGen);
        return true;
      } catch {
        if (myGen === gen) {
          await teardownSound('error');
        } else if (tempUri) {
          await deleteTempFile(tempUri).catch(() => {});
        }
        return false;
      }
    },

    pause() {
      if (!sound || state.status !== 'playing') {
        return;
      }
      stopPolling();
      try {
        sound.pause();
      } catch {
        // 무시
      }
      emit({...state, status: 'paused'});
    },

    resume() {
      if (!sound || state.status !== 'paused') {
        return;
      }
      const myGen = gen;
      // H-1: stopCoreAudio() 가 자신의 리스너를 호출해 자기 자신을 teardown 하지 않도록 먼저 해제한 뒤 재등록한다.
      if (unsubCore) {
        unsubCore();
        unsubCore = null;
      }
      stopCoreAudio()
        .catch(() => {})
        .finally(() => {
          if (myGen !== gen || !sound) {
            return;
          }
          unsubCore = registerWithCoreAudio(() => {
            teardownSound('idle').catch(() => {});
          });
          startPlayback(sound, myGen);
        });
    },

    async toggle(sourceUri, knownDurationMs = 0) {
      if (state.status === 'playing' && activeUri === sourceUri.trim()) {
        player.pause();
        return;
      }
      if (state.status === 'paused' && activeUri === sourceUri.trim() && sound) {
        player.resume();
        return;
      }
      await player.play(sourceUri, knownDurationMs);
    },

    setRate(rate: 0.85 | 1.0) {
      currentRate = rate;
      try {
        sound?.setSpeed?.(rate);
      } catch {
        // 미지원 단말 안전 무시
      }
    },

    setVolume(vol: number) {
      currentVolume = Math.max(0, Math.min(1, vol));
      try {
        sound?.setVolume?.(currentVolume);
      } catch {
        // 미지원 단말 안전 무시
      }
    },

    async stop() {
      await teardownSound('idle');
    },

    async release() {
      await teardownSound('idle');
      listeners.clear();
    },
  };

  return player;
}

let testFactory: (() => VoicePlayer) | null = null;

export function makeVoicePlayer(): VoicePlayer {
  return testFactory ? testFactory() : createVoicePlayer();
}

/** 테스트용: VoicePlayer 생성 팩토리 교체(null 이면 기본 생성기로 복귀). */
export function setVoicePlayerFactoryForTest(next: (() => VoicePlayer) | null) {
  testFactory = next;
}
