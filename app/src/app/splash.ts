import {
  BOOT_GRACE_MS as _BOOT_GRACE_MS,
  JS_SPLASH_SAFETY_MS as _JS_SPLASH_SAFETY_MS,
  SPLASH_REMOVE_WAIT_MS as _SPLASH_REMOVE_WAIT_MS,
  SYMBOL_LOAD_CAP_MS as _SYMBOL_LOAD_CAP_MS,
  SplashHandOffContext as _SplashHandOffContext,
  finishBoot as _finishBoot,
  finishFlight as _finishFlight,
  flightPending as _flightPending,
  hideNativeSplash as _hideNativeSplash,
  kickBoot as _kickBoot,
  resetSplash as _resetSplash,
  setSplashTarget as _setSplashTarget,
  useBootActive as _useBootActive,
  useBootLoading as _useBootLoading,
  useFirstScreenMotionReady as _useFirstScreenMotionReady,
  useNativeSplashHandOff as _useNativeSplashHandOff,
  useSplashLanded as _useSplashLanded,
  useSplashTarget as _useSplashTarget,
  type SplashTarget,
} from '../state/splash';

export type {SplashTarget};
export const BOOT_GRACE_MS = _BOOT_GRACE_MS;
export const JS_SPLASH_SAFETY_MS = _JS_SPLASH_SAFETY_MS;
export const SPLASH_REMOVE_WAIT_MS = _SPLASH_REMOVE_WAIT_MS;
export const SYMBOL_LOAD_CAP_MS = _SYMBOL_LOAD_CAP_MS;
export const SplashHandOffContext = _SplashHandOffContext;

export function hideNativeSplash(waitId: number) {
  return _hideNativeSplash(waitId);
}
export function useNativeSplashHandOff(symbolUp: boolean) {
  return _useNativeSplashHandOff(symbolUp);
}
export function flightPending() {
  return _flightPending();
}
export function finishFlight() {
  return _finishFlight();
}
export function setSplashTarget(t: SplashTarget | null) {
  return _setSplashTarget(t);
}
export const useSplashTarget = _useSplashTarget;
export const useBootActive = _useBootActive;
export const useSplashLanded = _useSplashLanded;
export function useFirstScreenMotionReady() {
  return _useFirstScreenMotionReady();
}
export function useBootLoading(active: boolean) {
  return _useBootLoading(active);
}
export function kickBoot() {
  return _kickBoot();
}
export function finishBoot() {
  return _finishBoot();
}
export function resetSplash() {
  return _resetSplash();
}
