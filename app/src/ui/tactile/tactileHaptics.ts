import {NativeModules} from 'react-native';
import {GHDS_DURATIONS} from '../../design-system';

export type TactileHapticKind = 'tap' | 'heart' | 'recordSave' | 'pageTurn';

export interface TactileHapticSpec {
  readonly kind: TactileHapticKind;
  readonly intensity: 'light' | 'medium' | 'success' | 'selection';
  readonly nativeMethod: 'keyTap' | 'confirm';
  readonly pulseCount: 1 | 2;
  readonly pulseGapMs: number;
}

export interface TactileHapticOptions {
  readonly reduceMotion?: boolean | null;
}

export const TACTILE_HAPTIC_SPECS: Readonly<Record<TactileHapticKind, TactileHapticSpec>> = {
  tap: {
    kind: 'tap',
    intensity: 'light',
    nativeMethod: 'keyTap',
    pulseCount: 1,
    pulseGapMs: 0,
  },
  heart: {
    kind: 'heart',
    intensity: 'medium',
    nativeMethod: 'confirm',
    pulseCount: 2,
    pulseGapMs: GHDS_DURATIONS.hapticDoublePulseGapMs,
  },
  recordSave: {
    kind: 'recordSave',
    intensity: 'success',
    nativeMethod: 'confirm',
    pulseCount: 1,
    pulseGapMs: 0,
  },
  pageTurn: {
    kind: 'pageTurn',
    intensity: 'selection',
    nativeMethod: 'keyTap',
    pulseCount: 1,
    pulseGapMs: 0,
  },
} as const;

type NativeHapticBridge = {
  confirm?(): void;
  keyTap?(): void;
};

let pendingHeartPulseTimer: ReturnType<typeof setTimeout> | null = null;

function resolveNativeHapticModule(): NativeHapticBridge | undefined {
  try {
    return (NativeModules as {HapticModule?: NativeHapticBridge} | undefined)?.HapticModule;
  } catch {
    return undefined;
  }
}

function invokeNativeHaptic(method: 'keyTap' | 'confirm'): boolean {
  try {
    const mod = resolveNativeHapticModule();
    const fn = mod?.[method];
    if (typeof fn !== 'function') {
      return false;
    }
    fn.call(mod);
    return true;
  } catch {
    return false;
  }
}

/**
 * 예약된 이중 펄스 햅틱 타이머를 안전하게 정리한다(언마운트 · 테스트 클린업).
 */
export function cancelPendingTactileHaptics(): void {
  if (pendingHeartPulseTimer !== null) {
    clearTimeout(pendingHeartPulseTimer);
    pendingHeartPulseTimer = null;
  }
}

/**
 * 가화만사성 v4.2 절제된 촉각 햅틱 래퍼 (Android HapticModule 무권한 View.performHapticFeedback 전용).
 * - tap(Light), heart(Medium 이중 펄스), recordSave(Success), pageTurn(Selection) 4종 지원.
 * - reduceMotion=true 시 촉각을 정중히 억제하며, 네이티브 모듈 부재·예외 시 100% 무크래시 보장.
 */
export function triggerTactileHaptic(
  kind: TactileHapticKind,
  options?: TactileHapticOptions,
): boolean {
  if (options?.reduceMotion === true) {
    return false;
  }
  const spec = TACTILE_HAPTIC_SPECS[kind] ?? TACTILE_HAPTIC_SPECS.tap;
  const mod = resolveNativeHapticModule();
  const fired = invokeNativeHaptic(spec.nativeMethod);

  if (fired && spec.pulseCount === 2 && spec.pulseGapMs > 0) {
    const secondTap = typeof mod?.keyTap === 'function' ? mod.keyTap.bind(mod) : null;
    if (secondTap) {
      cancelPendingTactileHaptics();
      const timer = setTimeout(() => {
        pendingHeartPulseTimer = null;
        try {
          secondTap();
        } catch {
          // 촉각 예외 격리
        }
      }, spec.pulseGapMs);
      if (typeof timer === 'object' && timer !== null && 'unref' in timer) {
        (timer as {unref?: () => void}).unref?.();
      }
      pendingHeartPulseTimer = timer;
    }
  }

  return fired;
}
