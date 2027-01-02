import {copy} from '../copy/copy';
import type {ChildParams} from './ChildStack';
import {registerBackDestinations, resolveBackDestination, type NavState} from './backRegistry';

export type ChildRouteName = Exclude<keyof ChildParams, 'Tabs'> | 'Send' | 'Album' | 'Print';

const to = copy.nav.to;

export const CHILD_BACK_TO: Record<ChildRouteName, string> = {
  Gate: to.Gate,
  Login: to.Login,
  LoginEmail: to.LoginEmail,
  LoginCode: to.LoginCode,
  Relation: to.Relation,
  FamilyRoomSetup: '가족 방 만들기로',
  SundayInbox: '일요 구술 도착함으로',
  FamilyMemoryBook: '가족 추억록으로',
  Subscription: '가족 구독으로',
  Code: to.Code,
  Wait: to.Wait,
  Settings: to.Settings,
  AppInfo: to.AppInfo,
  PgPolicy: to.PgPolicy,
  DeleteAccount: to.DeleteAccount,
  AccountDeletion: '계정 탈퇴로',
  DeleteDone: to.DeleteDone,
  Web: to.Web,
  Oss: to.Oss,
  Send: to.Send,
  Album: to.Album,
  Print: to.Print,
};

registerBackDestinations(CHILD_BACK_TO);

export function childBackDestination(state: NavState | undefined): string | null {
  return resolveBackDestination(state, CHILD_BACK_TO);
}
