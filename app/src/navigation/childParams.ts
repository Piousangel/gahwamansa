import type {WebTarget} from '../shared/appLink';

export type ChildWebParams = {target: WebTarget};

export type ChildParams = {
  Gate: undefined;
  Login: undefined;
  LoginEmail: undefined;
  LoginCode: {email: string};
  Relation: undefined;
  Code: {code: string; title: string; renewed?: boolean; expiresAt?: string};
  Wait: undefined;
  Tabs: undefined;
  Settings: undefined;
  AppInfo: undefined;
  DeleteAccount: undefined;
  DeleteDone: undefined;
  Web: ChildWebParams;
  Oss: undefined;
};
