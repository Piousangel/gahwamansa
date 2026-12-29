import type {PushKind} from '../api/contract/push';

export type ParentTargetRoute = 'LivingFrame' | 'SundayInterview';

/** 어르신 기기에서 처리할 알림인가(아니면 무시) */
export const isParentKind = (k: PushKind) => k === 'daily' || k === 'cheer_arrived' || k === 'family_letter';

export function parentRouteAfterOpen(kind: PushKind): ParentTargetRoute {
  return kind === 'daily' ? 'LivingFrame' : 'LivingFrame';
}
