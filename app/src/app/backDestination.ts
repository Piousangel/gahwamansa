import {PARENT_BACK_TO, type ParentRouteName} from './parentBackDestination';
import {CHILD_BACK_TO, type ChildRouteName} from './childBackDestination';
import {resolveBackDestination, type NavState} from './backRegistry';

export type RouteName = ParentRouteName | ChildRouteName;

export {PARENT_BACK_TO, CHILD_BACK_TO};

export const BACK_TO: Record<RouteName, string> = {
  ...PARENT_BACK_TO,
  ...CHILD_BACK_TO,
};

export function backDestination(state: NavState | undefined): string | null {
  return resolveBackDestination(state, BACK_TO);
}
