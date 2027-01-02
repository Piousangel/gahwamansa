import {copy} from '../copy/copy';
import type {ParentParams} from './ParentStack';
import {registerBackDestinations, resolveBackDestination, type NavState} from './backRegistry';

export type ParentRouteName = keyof ParentParams;

const to = copy.nav.to;

export const PARENT_BACK_TO: Record<ParentRouteName, string> = {
  Connect: to.Connect,
  Consent: to.Consent,
  LivingFrame: to.LivingFrame,
  CourseHome: to.CourseHome,
  StandByFrame: to.StandByFrame,
  VoiceReply: to.VoiceReply,
  SundayInterview: to.SundayInterview,
  SundayArchive: to.SundayArchive,
  DailyJoy: '오늘의 가족 일력으로',
  Settings: to.Settings,
  Family: to.Family,
  DeleteAccount: to.DeleteAccount,
  DeleteDone: to.DeleteDone,
  Web: to.Web,
  Oss: to.Oss,
  FamilyPreview: to.FamilyPreview,
};

registerBackDestinations(PARENT_BACK_TO);

export function parentBackDestination(state: NavState | undefined): string | null {
  return resolveBackDestination(state, PARENT_BACK_TO);
}
