/**
 * 가화만사성 v5.0 드래그 한지 일력 물리·햅틱 엔진 (hanjiTearPhysics).
 * - 드래그 진행도 0..1 정규화 및 찢김 임계치(>= 0.58) 판정
 * - 어르신 멀미 방지를 위한 종이 젖힘 각도 최대 14deg 제한
 * - 2단계 촉각 햅틱 티어: paper_rustle(종이 스침) -> paper_tear_complete(찢김 완료)
 * - 손가락 떨림이 있는 어르신도 1탭(>= 56dp)으로 100% 찢을 수 있는 대체 동작 지원
 * - OS Reduce Motion 활성 시 젖힘/이동 없이 부드러운 220ms 페이드 디졸브로 자동 전환
 */
import {
  SENIOR_MAX_TILT_DEG,
  SENIOR_MIN_TOUCH_TARGET_DP,
  SENIOR_REDUCE_MOTION_DISSOLVE_MS,
  clampNumber,
  easeGentleOut,
} from './seniorMotionPolicy';

export const HANJI_TEAR_THRESHOLD = 0.58 as const;
export const HANJI_MAX_FOLD_ANGLE_DEG = SENIOR_MAX_TILT_DEG;
export const HANJI_DEFAULT_DRAG_DISTANCE_PX = 160 as const;
export const HANJI_RUSTLE_START_PROGRESS = 0.12 as const;
export const HANJI_REDUCE_MOTION_FADE_MS = SENIOR_REDUCE_MOTION_DISSOLVE_MS;
export const HANJI_STANDARD_COMPLETE_MS = 340 as const;
export const HANJI_STANDARD_ONE_TAP_MS = 320 as const;
export const HANJI_SNAP_BACK_MS = 240 as const;
export const HANJI_ONE_TAP_MIN_TARGET_DP = SENIOR_MIN_TOUCH_TARGET_DP;

export type HanjiHapticTier = 'none' | 'paper_rustle' | 'paper_tear_complete';
export type HanjiTearMode = 'drag_physics' | 'reduce_motion_fade';
export type HanjiTearTriggerSource = 'drag' | 'one_tap';

export interface HanjiProgressInput {
  readonly progress?: number;
  readonly dragY?: number;
  readonly dragDistancePx?: number;
}

export interface HanjiTearFrameInput extends HanjiProgressInput {
  readonly reduceMotion?: boolean;
  readonly alreadyTorn?: boolean;
}

export interface HanjiTearFrame {
  readonly progress: number;
  readonly threshold: typeof HANJI_TEAR_THRESHOLD;
  readonly isThresholdReached: boolean;
  readonly foldAngleDeg: number;
  readonly signedFoldAngleDeg: number;
  readonly sheetOpacity: number;
  readonly perforationGapPx: number;
  readonly hapticTier: HanjiHapticTier;
  readonly mode: HanjiTearMode;
  readonly transitionDurationMs: number;
  readonly motionPreset: 'reduceMotionDissolve' | 'hanjiDissolve';
}

export interface HanjiTearCommitResult {
  readonly torn: boolean;
  readonly triggerSource: HanjiTearTriggerSource;
  readonly mode: HanjiTearMode;
  readonly progress: number;
  readonly foldAngleDeg: number;
  readonly opacityFrom: number;
  readonly opacityTo: number;
  readonly durationMs: number;
  readonly hapticTier: HanjiHapticTier;
  readonly accessibilityMinTargetDp: typeof HANJI_ONE_TAP_MIN_TARGET_DP;
  readonly accessibleLabelKo: string;
}

export interface HanjiTearControllerOptions {
  readonly reduceMotion?: boolean;
  readonly dragDistancePx?: number;
}

export interface HanjiTearControllerState {
  readonly torn: boolean;
  readonly currentFrame: HanjiTearFrame;
  readonly emittedHaptics: readonly HanjiHapticTier[];
  readonly lastCommit: HanjiTearCommitResult | null;
}

export interface HanjiTearController {
  onDrag(dragY: number): HanjiTearFrame;
  onRelease(): HanjiTearCommitResult;
  triggerOneTap(): HanjiTearCommitResult;
  setReduceMotion(reduceMotion: boolean): void;
  reset(): void;
  getState(): HanjiTearControllerState;
}

/** 픽셀 드래그 거리 또는 직접 진행률을 0..1 범위로 정규화한다. */
export function normalizeTearProgress(input: HanjiProgressInput): number {
  if (typeof input.progress === 'number') {
    return Number(clampNumber(input.progress, 0, 1).toFixed(4));
  }
  const distance =
    typeof input.dragDistancePx === 'number' &&
    Number.isFinite(input.dragDistancePx) &&
    input.dragDistancePx > 0
      ? input.dragDistancePx
      : HANJI_DEFAULT_DRAG_DISTANCE_PX;
  const rawDrag = typeof input.dragY === 'number' ? input.dragY : 0;
  return Number(clampNumber(rawDrag / distance, 0, 1).toFixed(4));
}

/**
 * 한지 종이 젖힘 각도(deg)를 계산한다.
 * - OS Reduce Motion 활성 시 항상 0deg (회전·기울기 0%)
 * - 표준 모드에서도 어르신 멀미 방지를 위해 절대 최대 14deg를 넘지 않는다.
 */
export function computeHanjiFoldAngleDeg(
  progress: number,
  reduceMotion = false,
): number {
  if (reduceMotion) {
    return 0;
  }
  const clamped = clampNumber(progress, 0, 1);
  const eased = easeGentleOut(clamped);
  const rawDeg = eased * HANJI_MAX_FOLD_ANGLE_DEG;
  return Number(clampNumber(rawDeg, 0, HANJI_MAX_FOLD_ANGLE_DEG).toFixed(2));
}

/** 드래그 진행도에 따른 햅틱 티어를 판별한다 (paper_rustle -> paper_tear_complete). */
export function resolveHanjiHapticTier(
  progress: number,
  alreadyTorn = false,
): HanjiHapticTier {
  if (alreadyTorn) {
    return 'none';
  }
  const clamped = clampNumber(progress, 0, 1);
  if (clamped >= HANJI_TEAR_THRESHOLD) {
    return 'paper_tear_complete';
  }
  if (clamped >= HANJI_RUSTLE_START_PROGRESS) {
    return 'paper_rustle';
  }
  return 'none';
}

/** 드래그 중 한지 일력 한 프레임의 물리·투명도·햅틱 상태를 계산한다. */
export function computeHanjiTearFrame(
  input: HanjiTearFrameInput,
): HanjiTearFrame {
  const reduceMotion = Boolean(input.reduceMotion);
  const alreadyTorn = Boolean(input.alreadyTorn);
  const progress = alreadyTorn ? 1 : normalizeTearProgress(input);
  const isThresholdReached = progress >= HANJI_TEAR_THRESHOLD;
  const foldAngleDeg = computeHanjiFoldAngleDeg(progress, reduceMotion);
  const signedFoldAngleDeg = foldAngleDeg === 0 ? 0 : -foldAngleDeg;
  const sheetOpacity = reduceMotion
    ? Number((1 - progress).toFixed(3))
    : Number((1 - progress * 0.28).toFixed(3));
  const perforationGapPx = reduceMotion
    ? 0
    : Number((progress * 18).toFixed(1));
  const hapticTier = resolveHanjiHapticTier(progress, alreadyTorn);

  return {
    progress,
    threshold: HANJI_TEAR_THRESHOLD,
    isThresholdReached,
    foldAngleDeg,
    signedFoldAngleDeg,
    sheetOpacity,
    perforationGapPx,
    hapticTier,
    mode: reduceMotion ? 'reduce_motion_fade' : 'drag_physics',
    transitionDurationMs: reduceMotion
      ? HANJI_REDUCE_MOTION_FADE_MS
      : HANJI_STANDARD_COMPLETE_MS,
    motionPreset: reduceMotion ? 'reduceMotionDissolve' : 'hanjiDissolve',
  };
}

/**
 * 손을 떼었을 때 찢김 완료 또는 제자리 복귀 결과를 결정한다.
 * - 진행도 >= 0.58 이면 찢김 확정 + paper_tear_complete 햅틱
 * - 진행도 < 0.58 이면 부드러운 원위치 복귀
 */
export function releaseHanjiTearDrag(
  input: HanjiTearFrameInput,
): HanjiTearCommitResult {
  const reduceMotion = Boolean(input.reduceMotion);
  const alreadyTorn = Boolean(input.alreadyTorn);
  const progress = normalizeTearProgress(input);
  const mode: HanjiTearMode = reduceMotion
    ? 'reduce_motion_fade'
    : 'drag_physics';

  if (alreadyTorn) {
    return {
      torn: true,
      triggerSource: 'drag',
      mode,
      progress: 1,
      foldAngleDeg: 0,
      opacityFrom: 0,
      opacityTo: 0,
      durationMs: reduceMotion ? HANJI_REDUCE_MOTION_FADE_MS : 0,
      hapticTier: 'none',
      accessibilityMinTargetDp: HANJI_ONE_TAP_MIN_TARGET_DP,
      accessibleLabelKo: '오늘의 한지 일력을 이미 넘기셨어요',
    };
  }

  if (progress >= HANJI_TEAR_THRESHOLD) {
    return {
      torn: true,
      triggerSource: 'drag',
      mode,
      progress: 1,
      foldAngleDeg: reduceMotion ? 0 : HANJI_MAX_FOLD_ANGLE_DEG,
      opacityFrom: 1,
      opacityTo: 0,
      durationMs: reduceMotion
        ? HANJI_REDUCE_MOTION_FADE_MS
        : HANJI_STANDARD_COMPLETE_MS,
      hapticTier: 'paper_tear_complete',
      accessibilityMinTargetDp: HANJI_ONE_TAP_MIN_TARGET_DP,
      accessibleLabelKo: '오늘의 한지 일력을 부드럽게 넘겼어요',
    };
  }

  return {
    torn: false,
    triggerSource: 'drag',
    mode,
    progress: 0,
    foldAngleDeg: 0,
    opacityFrom: 1,
    opacityTo: 1,
    durationMs: reduceMotion ? HANJI_REDUCE_MOTION_FADE_MS : HANJI_SNAP_BACK_MS,
    hapticTier: 'none',
    accessibilityMinTargetDp: HANJI_ONE_TAP_MIN_TARGET_DP,
    accessibleLabelKo: '한지 일력이 제자리로 돌아왔어요',
  };
}

/**
 * 1탭 대체 찢기 지원 함수.
 * - 손가락 떨림이나 관절 불편함이 있는 어르신도 드래그 없이 큰 버튼(>= 56dp) 1탭으로
 *   100% 확실하게 오늘의 한지 일력을 찢을 수 있다.
 * - OS Reduce Motion 활성 시 220ms 순수 페이드 디졸브로 전환한다.
 */
export function triggerOneTapHanjiTear(
  options: {readonly reduceMotion?: boolean; readonly alreadyTorn?: boolean} = {},
): HanjiTearCommitResult {
  const reduceMotion = Boolean(options.reduceMotion);
  const alreadyTorn = Boolean(options.alreadyTorn);
  const mode: HanjiTearMode = reduceMotion
    ? 'reduce_motion_fade'
    : 'drag_physics';

  return {
    torn: true,
    triggerSource: 'one_tap',
    mode,
    progress: 1,
    foldAngleDeg: reduceMotion ? 0 : 10,
    opacityFrom: alreadyTorn ? 0 : 1,
    opacityTo: 0,
    durationMs: reduceMotion
      ? HANJI_REDUCE_MOTION_FADE_MS
      : HANJI_STANDARD_ONE_TAP_MS,
    hapticTier: alreadyTorn ? 'none' : 'paper_tear_complete',
    accessibilityMinTargetDp: HANJI_ONE_TAP_MIN_TARGET_DP,
    accessibleLabelKo: alreadyTorn
      ? '오늘의 한지 일력을 이미 넘기셨어요'
      : '한 번 눌러 오늘의 한지 일력을 부드럽게 넘겼어요',
  };
}

/**
 * 드래그 제스처와 1탭 대체 동작을 통합 관리하며 햅틱 중복 발화를 방지하는 상태 컨트롤러.
 * - 드래그 시 paper_rustle -> paper_tear_complete 순서로 각 티어를 최대 1회씩만 기록한다.
 */
export function createHanjiTearController(
  options: HanjiTearControllerOptions = {},
): HanjiTearController {
  let reduceMotion = Boolean(options.reduceMotion);
  const dragDistancePx = options.dragDistancePx ?? HANJI_DEFAULT_DRAG_DISTANCE_PX;
  let torn = false;
  let rustleEmitted = false;
  let completeEmitted = false;
  let emittedHaptics: HanjiHapticTier[] = [];
  let lastCommit: HanjiTearCommitResult | null = null;
  let currentFrame: HanjiTearFrame = computeHanjiTearFrame({
    progress: 0,
    reduceMotion,
    alreadyTorn: false,
  });

  return {
    onDrag(dragY: number): HanjiTearFrame {
      currentFrame = computeHanjiTearFrame({
        dragY,
        dragDistancePx,
        reduceMotion,
        alreadyTorn: torn,
      });
      if (!torn) {
        if (
          currentFrame.hapticTier === 'paper_rustle' &&
          !rustleEmitted
        ) {
          rustleEmitted = true;
          emittedHaptics = [...emittedHaptics, 'paper_rustle'];
        } else if (
          currentFrame.hapticTier === 'paper_tear_complete' &&
          !completeEmitted
        ) {
          if (!rustleEmitted) {
            rustleEmitted = true;
            emittedHaptics = [...emittedHaptics, 'paper_rustle'];
          }
          completeEmitted = true;
          emittedHaptics = [...emittedHaptics, 'paper_tear_complete'];
        }
      }
      return currentFrame;
    },

    onRelease(): HanjiTearCommitResult {
      const result = releaseHanjiTearDrag({
        progress: currentFrame.progress,
        reduceMotion,
        alreadyTorn: torn,
      });
      lastCommit = result;
      if (result.torn) {
        torn = true;
        if (!completeEmitted) {
          completeEmitted = true;
          emittedHaptics = [...emittedHaptics, 'paper_tear_complete'];
        }
        currentFrame = computeHanjiTearFrame({
          progress: 1,
          reduceMotion,
          alreadyTorn: true,
        });
      } else {
        rustleEmitted = false;
        currentFrame = computeHanjiTearFrame({
          progress: 0,
          reduceMotion,
          alreadyTorn: false,
        });
      }
      return result;
    },

    triggerOneTap(): HanjiTearCommitResult {
      const result = triggerOneTapHanjiTear({
        reduceMotion,
        alreadyTorn: torn,
      });
      lastCommit = result;
      if (!torn) {
        torn = true;
        completeEmitted = true;
        emittedHaptics = [...emittedHaptics, 'paper_tear_complete'];
      }
      currentFrame = computeHanjiTearFrame({
        progress: 1,
        reduceMotion,
        alreadyTorn: true,
      });
      return result;
    },

    setReduceMotion(nextReduceMotion: boolean): void {
      reduceMotion = Boolean(nextReduceMotion);
      currentFrame = computeHanjiTearFrame({
        progress: torn ? 1 : currentFrame.progress,
        reduceMotion,
        alreadyTorn: torn,
      });
    },

    reset(): void {
      torn = false;
      rustleEmitted = false;
      completeEmitted = false;
      emittedHaptics = [];
      lastCommit = null;
      currentFrame = computeHanjiTearFrame({
        progress: 0,
        reduceMotion,
        alreadyTorn: false,
      });
    },

    getState(): HanjiTearControllerState {
      return {
        torn,
        currentFrame,
        emittedHaptics,
        lastCommit,
      };
    },
  };
}
