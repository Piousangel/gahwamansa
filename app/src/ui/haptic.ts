import {
  cancelPendingTactileHaptics,
  TACTILE_HAPTIC_SPECS,
  triggerTactileHaptic,
  type TactileHapticKind,
  type TactileHapticOptions,
  type TactileHapticSpec,
} from './tactile/tactileHaptics';

export {
  cancelPendingTactileHaptics,
  TACTILE_HAPTIC_SPECS,
  triggerTactileHaptic,
  type TactileHapticKind,
  type TactileHapticOptions,
  type TactileHapticSpec,
};

/** P7 도장이 닿는 순간(CONFIRM 계열) */
export function hapticConfirm() {
  triggerTactileHaptic('recordSave');
}

/** 번호 키패드 키를 누를 때(KEYBOARD_TAP, UX U9). 소리 없음 */
export function hapticKeyTap() {
  triggerTactileHaptic('tap');
}
