import {copy} from '../copy/copy';
import type {ParentParams} from './ParentStack';
import type {ChildParams} from './ChildStack';

export type RouteName = Exclude<keyof ParentParams | keyof ChildParams, 'Tabs'> | 'Send' | 'Album' | 'Print';

const to = copy.nav.to;
export const BACK_TO: Record<RouteName, string> = {
  Connect: to.Connect,
  Consent: to.Consent,
  LivingFrame: '가족 액자로',
  CourseHome: '가족 액자로',
  StandByFrame: '탁상 액자로',
  VoiceReply: '목소리 답장으로',
  SundayInterview: '일요일 이야기로',
  Settings: to.Settings,
  Family: to.Family,
  DeleteAccount: to.DeleteAccount,
  DeleteDone: to.DeleteDone,
  Web: to.Web,
  Oss: to.Oss,
  FamilyPreview: to.FamilyPreview,
  Gate: to.Gate,
  Login: to.Login,
  LoginEmail: to.LoginEmail,
  LoginCode: to.LoginCode,
  Relation: to.Relation,
  Code: to.Code,
  Wait: to.Wait,
  AppInfo: to.AppInfo,
  Send: '보내기로',
  Album: '가족 앨범으로',
  Print: '종이 소식지로',
};

type NavRoute = {name: string; state?: NavState};
type NavState = {index?: number; routes: NavRoute[]};

export function backDestination(state: NavState | undefined): string | null {
  if (!state || state.routes.length < 2) {
    return null;
  }
  const index = state.index ?? state.routes.length - 1;
  let prev: NavRoute | undefined = state.routes[index - 1];
  while (prev?.state && prev.state.routes.length > 0) {
    prev = prev.state.routes[prev.state.index ?? 0];
  }
  const name = prev?.name === 'Tabs' ? 'Send' : prev?.name;
  return (name && (BACK_TO as Record<string, string>)[name]) ?? null;
}
