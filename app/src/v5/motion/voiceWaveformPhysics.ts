/**
 * 가화만사성 v5.0 60초 목소리 엽서 12바 실시간 파형 평활화 엔진 (voiceWaveformPhysics).
 * - 마이크 입력 dB(-60..0 dB) 또는 정규화 진폭(0..1)을 12개 바 높이(0.14..1.0)로 변환한다.
 * - 비대칭 지수 평활화(Attack/Release EMA)로 급격한 깜빡임(flicker)을 0%로 억제한다.
 * - 무음·녹음 대기 중에는 어르신 마음이 편안해지는 느린 숨쉬기 리듬(3.6초 주기)을 유지한다.
 * - OS Reduce Motion 활성 시 흔들리는 파형 대신 잔잔한 단계형 스텝 게이지로 자동 전환한다.
 */
import {clampNumber} from './seniorMotionPolicy';

export const WAVEFORM_BAR_COUNT = 12 as const;
export const WAVEFORM_MIN_DB = -60 as const;
export const WAVEFORM_MAX_DB = 0 as const;
export const WAVEFORM_MIN_BAR_HEIGHT = 0.14 as const;
export const WAVEFORM_MAX_BAR_HEIGHT = 1.0 as const;
export const WAVEFORM_MAX_RECORDING_SECONDS = 60 as const;

export const WAVEFORM_DEFAULT_ATTACK_ALPHA = 0.34 as const;
export const WAVEFORM_DEFAULT_RELEASE_ALPHA = 0.22 as const;
export const WAVEFORM_BREATH_PERIOD_MS = 3600 as const;
export const WAVEFORM_IDLE_MAX_HEIGHT = 0.34 as const;

/** Reduce Motion 활성 시 사용되는 5단계 잔잔한 스텝 게이지 높이 */
export const WAVEFORM_REDUCE_MOTION_STEPS = [
  0.14, 0.32, 0.52, 0.76, 1.0,
] as const;

/** 12바 중앙 강조 대칭 가중치 (말씀이 화면 중앙에서 따뜻하게 퍼지도록 설계) */
const BAR_SYMMETRY_ENVELOPE: readonly number[] = [
  0.52, 0.66, 0.78, 0.88, 0.96, 1.0, 1.0, 0.95, 0.87, 0.76, 0.64, 0.5,
] as const;

const IDLE_CALM_STEP_BASELINE: readonly number[] = [
  0.14, 0.14, 0.14, 0.32, 0.32, 0.32, 0.32, 0.32, 0.32, 0.14, 0.14, 0.14,
] as const;

export type WaveformRecordingMode = 'idle' | 'recording' | 'paused' | 'playback';
export type WaveformRenderStyle = 'smooth_12bar' | 'calm_step_gauge';

export interface WaveformSmoothingConfig {
  readonly attackAlpha?: number;
  readonly releaseAlpha?: number;
  readonly reduceMotion?: boolean;
}

export interface WaveformUpdateOptions {
  readonly mode?: WaveformRecordingMode;
  readonly phaseMs?: number;
  readonly elapsedSec?: number;
  readonly reduceMotion?: boolean;
}

export interface VoiceWaveformState {
  readonly bars: readonly number[];
  readonly normalizedLevel: number;
  readonly mode: WaveformRecordingMode;
  readonly renderStyle: WaveformRenderStyle;
  readonly elapsedSec: number;
  readonly remainingSec: number;
  readonly isBreathingIdle: boolean;
  readonly activeStepCount: number;
  readonly maxDeltaFromPrevious: number;
}

export interface VoiceWaveformEngine {
  updateFromDb(db: number, options?: WaveformUpdateOptions): VoiceWaveformState;
  updateFromAmplitude(
    amplitude: number,
    options?: WaveformUpdateOptions,
  ): VoiceWaveformState;
  tickIdle(
    phaseMs: number,
    options?: {readonly reduceMotion?: boolean; readonly elapsedSec?: number},
  ): VoiceWaveformState;
  setReduceMotion(reduceMotion: boolean): void;
  reset(): VoiceWaveformState;
  getState(): VoiceWaveformState;
}

function roundBar(value: number): number {
  return Number(
    clampNumber(value, WAVEFORM_MIN_BAR_HEIGHT, WAVEFORM_MAX_BAR_HEIGHT).toFixed(
      4,
    ),
  );
}

/** 마이크 dB(-60..0 dB)를 0..1 단위 에너지로 정규화한다. */
export function normalizeMicDbToUnit(db: number): number {
  if (!Number.isFinite(db)) {
    return db === Infinity ? 1 : 0;
  }
  const clampedDb = clampNumber(db, WAVEFORM_MIN_DB, WAVEFORM_MAX_DB);
  const ratio =
    (clampedDb - WAVEFORM_MIN_DB) / (WAVEFORM_MAX_DB - WAVEFORM_MIN_DB);
  return Number(clampNumber(ratio, 0, 1).toFixed(4));
}

/** 선형 마이크 진폭(0..1)을 안전하게 0..1로 정규화한다. */
export function normalizeAmplitudeToUnit(amplitude: number): number {
  if (!Number.isFinite(amplitude)) {
    return amplitude === Infinity ? 1 : 0;
  }
  return Number(clampNumber(amplitude, 0, 1).toFixed(4));
}

/** Reduce Motion 모드용 잔잔한 스텝 게이지 높이(0.14..1.0)로 양자화한다. */
export function quantizeToCalmStep(height: number): number {
  const clamped = clampNumber(
    height,
    WAVEFORM_MIN_BAR_HEIGHT,
    WAVEFORM_MAX_BAR_HEIGHT,
  );
  let nearest: number = WAVEFORM_REDUCE_MOTION_STEPS[0];
  let bestDist = Math.abs(clamped - nearest);
  for (const step of WAVEFORM_REDUCE_MOTION_STEPS) {
    const dist = Math.abs(clamped - step);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = step;
    }
  }
  return nearest;
}

/**
 * 무음·녹음 대기 시 12바 숨쉬기 리듬 높이를 계산한다.
 * - 표준 모드: 3.6초 주기로 0.14..0.34 사이를 잔잔히 오르내리는 숨쉬기 파형
 * - Reduce Motion 모드: 흔들림 없는 고정 스텝 기준선 반환
 */
export function computeIdleBreathingBars(
  phaseMs: number,
  reduceMotion = false,
): readonly number[] {
  if (reduceMotion) {
    return [...IDLE_CALM_STEP_BASELINE];
  }
  const safePhase = Number.isFinite(phaseMs) ? phaseMs : 0;
  const globalBreath =
    0.5 + 0.5 * Math.sin((safePhase / WAVEFORM_BREATH_PERIOD_MS) * Math.PI * 2);

  return BAR_SYMMETRY_ENVELOPE.map((weight, idx) => {
    const gentleOffset =
      0.5 +
      0.5 *
        Math.sin(
          (safePhase / WAVEFORM_BREATH_PERIOD_MS) * Math.PI * 2 + idx * 0.35,
        );
    const breathMix = globalBreath * 0.65 + gentleOffset * 0.35;
    const span = WAVEFORM_IDLE_MAX_HEIGHT - WAVEFORM_MIN_BAR_HEIGHT;
    return roundBar(WAVEFORM_MIN_BAR_HEIGHT + span * weight * breathMix);
  });
}

/** 정규화 음량(0..1)으로부터 12개 바의 목표 높이를 계산한다. */
export function computeTargetWaveformBars(
  normalizedLevel: number,
  phaseMs = 0,
  reduceMotion = false,
): readonly number[] {
  const level = clampNumber(normalizedLevel, 0, 1);

  if (reduceMotion) {
    const activeBars = Math.round(level * WAVEFORM_BAR_COUNT);
    return Array.from({length: WAVEFORM_BAR_COUNT}, (_, idx) => {
      if (idx >= activeBars) {
        return WAVEFORM_MIN_BAR_HEIGHT;
      }
      const rawStep =
        WAVEFORM_MIN_BAR_HEIGHT +
        ((idx + 1) / WAVEFORM_BAR_COUNT) *
          (WAVEFORM_MAX_BAR_HEIGHT - WAVEFORM_MIN_BAR_HEIGHT);
      return quantizeToCalmStep(rawStep);
    });
  }

  if (level <= 0.02) {
    return computeIdleBreathingBars(phaseMs, false);
  }

  const safePhase = Number.isFinite(phaseMs) ? phaseMs : 0;
  const span = WAVEFORM_MAX_BAR_HEIGHT - WAVEFORM_MIN_BAR_HEIGHT;

  return BAR_SYMMETRY_ENVELOPE.map((weight, idx) => {
    const harmonic =
      0.88 + 0.12 * Math.sin(safePhase * 0.0055 + idx * 0.72);
    const target = WAVEFORM_MIN_BAR_HEIGHT + span * level * weight * harmonic;
    return roundBar(target);
  });
}

/**
 * 이전 12바 높이와 목표 12바 높이를 비대칭 지수 평활화(EMA)로 결합한다.
 * - 상승(attackAlpha)과 하강(releaseAlpha) 계수를 안전 범위로 제한해 깜빡임 0%를 보장한다.
 */
export function smoothWaveformBars(
  previousBars: readonly number[],
  targetBars: readonly number[],
  config: WaveformSmoothingConfig = {},
): readonly number[] {
  const reduceMotion = Boolean(config.reduceMotion);
  const attackAlpha = clampNumber(
    config.attackAlpha ?? WAVEFORM_DEFAULT_ATTACK_ALPHA,
    0.05,
    0.55,
  );
  const releaseAlpha = clampNumber(
    config.releaseAlpha ?? WAVEFORM_DEFAULT_RELEASE_ALPHA,
    0.05,
    0.45,
  );

  return Array.from({length: WAVEFORM_BAR_COUNT}, (_, idx) => {
    const prev = clampNumber(
      previousBars[idx] ?? WAVEFORM_MIN_BAR_HEIGHT,
      WAVEFORM_MIN_BAR_HEIGHT,
      WAVEFORM_MAX_BAR_HEIGHT,
    );
    const target = clampNumber(
      targetBars[idx] ?? WAVEFORM_MIN_BAR_HEIGHT,
      WAVEFORM_MIN_BAR_HEIGHT,
      WAVEFORM_MAX_BAR_HEIGHT,
    );

    if (reduceMotion) {
      return quantizeToCalmStep(target);
    }

    const alpha = target >= prev ? attackAlpha : releaseAlpha;
    return roundBar(prev + alpha * (target - prev));
  });
}

function computeMaxDelta(
  prev: readonly number[],
  next: readonly number[],
): number {
  let maxDelta = 0;
  for (let i = 0; i < WAVEFORM_BAR_COUNT; i += 1) {
    const delta = Math.abs((next[i] ?? 0) - (prev[i] ?? 0));
    if (delta > maxDelta) {
      maxDelta = delta;
    }
  }
  return Number(maxDelta.toFixed(4));
}

function createInitialState(reduceMotion: boolean): VoiceWaveformState {
  const initialBars = computeIdleBreathingBars(0, reduceMotion);
  return {
    bars: initialBars,
    normalizedLevel: 0,
    mode: 'idle',
    renderStyle: reduceMotion ? 'calm_step_gauge' : 'smooth_12bar',
    elapsedSec: 0,
    remainingSec: WAVEFORM_MAX_RECORDING_SECONDS,
    isBreathingIdle: true,
    activeStepCount: 0,
    maxDeltaFromPrevious: 0,
  };
}

/** 60초 목소리 엽서용 상태형 12바 파형 평활화 엔진을 생성한다. */
export function createVoiceWaveformEngine(
  config: WaveformSmoothingConfig = {},
): VoiceWaveformEngine {
  let reduceMotion = Boolean(config.reduceMotion);
  const attackAlpha = config.attackAlpha ?? WAVEFORM_DEFAULT_ATTACK_ALPHA;
  const releaseAlpha = config.releaseAlpha ?? WAVEFORM_DEFAULT_RELEASE_ALPHA;
  let state: VoiceWaveformState = createInitialState(reduceMotion);

  function applyLevel(
    normalizedLevel: number,
    options: WaveformUpdateOptions = {},
  ): VoiceWaveformState {
    const effectiveReduce =
      typeof options.reduceMotion === 'boolean'
        ? options.reduceMotion
        : reduceMotion;
    const mode: WaveformRecordingMode = options.mode ?? 'recording';
    const phaseMs = options.phaseMs ?? 0;
    const elapsedSec = Number(
      clampNumber(
        options.elapsedSec ?? state.elapsedSec,
        0,
        WAVEFORM_MAX_RECORDING_SECONDS,
      ).toFixed(2),
    );
    const remainingSec = Number(
      Math.max(0, WAVEFORM_MAX_RECORDING_SECONDS - elapsedSec).toFixed(2),
    );
    const isSilentOrWaiting =
      mode === 'idle' || mode === 'paused' || normalizedLevel <= 0.02;

    const targetBars = isSilentOrWaiting
      ? computeIdleBreathingBars(phaseMs, effectiveReduce)
      : computeTargetWaveformBars(normalizedLevel, phaseMs, effectiveReduce);

    const nextBars = smoothWaveformBars(state.bars, targetBars, {
      attackAlpha,
      releaseAlpha,
      reduceMotion: effectiveReduce,
    });

    const maxDeltaFromPrevious = computeMaxDelta(state.bars, nextBars);
    const activeStepCount = isSilentOrWaiting
      ? 0
      : Math.round(normalizedLevel * WAVEFORM_BAR_COUNT);

    state = {
      bars: nextBars,
      normalizedLevel,
      mode,
      renderStyle: effectiveReduce ? 'calm_step_gauge' : 'smooth_12bar',
      elapsedSec,
      remainingSec,
      isBreathingIdle: isSilentOrWaiting,
      activeStepCount,
      maxDeltaFromPrevious,
    };
    return state;
  }

  return {
    updateFromDb(db: number, options?: WaveformUpdateOptions): VoiceWaveformState {
      return applyLevel(normalizeMicDbToUnit(db), options);
    },

    updateFromAmplitude(
      amplitude: number,
      options?: WaveformUpdateOptions,
    ): VoiceWaveformState {
      return applyLevel(normalizeAmplitudeToUnit(amplitude), options);
    },

    tickIdle(
      phaseMs: number,
      options: {readonly reduceMotion?: boolean; readonly elapsedSec?: number} = {},
    ): VoiceWaveformState {
      return applyLevel(0, {
        mode: 'idle',
        phaseMs,
        elapsedSec: options.elapsedSec ?? state.elapsedSec,
        reduceMotion: options.reduceMotion,
      });
    },

    setReduceMotion(nextReduceMotion: boolean): void {
      reduceMotion = Boolean(nextReduceMotion);
      state = {
        ...state,
        renderStyle: reduceMotion ? 'calm_step_gauge' : 'smooth_12bar',
        bars: reduceMotion
          ? state.bars.map(b => quantizeToCalmStep(b))
          : state.bars,
      };
    },

    reset(): VoiceWaveformState {
      state = createInitialState(reduceMotion);
      return state;
    },

    getState(): VoiceWaveformState {
      return state;
    },
  };
}
