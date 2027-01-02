import type {WebTarget} from '../shared/appLink';
import type {PgPolicyTabId} from '../shared/pgPolicyContent';

export type ChildWebParams = {target: WebTarget};

export type ChildParams = {
  Gate: undefined;
  Login: undefined;
  LoginEmail: undefined;
  LoginCode: {email: string};
  Relation: undefined;
  FamilyRoomSetup:
    | {signedInProvider?: 'apple' | 'kakao' | 'google'; quickSetup?: boolean}
    | undefined;
  SundayInbox: {initialWeek?: number} | undefined;
  FamilyMemoryBook: undefined;
  Subscription: undefined;
  Code: {code: string; title: string; renewed?: boolean; expiresAt?: string};
  Wait: undefined;
  Tabs: undefined;
  Settings: undefined;
  AppInfo: undefined;
  PgPolicy: {initialTab?: PgPolicyTabId} | undefined;
  DeleteAccount: undefined;
  AccountDeletion: undefined;
  DeleteDone: undefined;
  Web: ChildWebParams;
  Oss: undefined;
};
