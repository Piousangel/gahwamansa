import {createContext, useContext} from 'react';
import type {Api, StepName, TodayContent} from '../features/types';
import type {Message} from '../copy/copy';

export type SessionRole = 'parent' | 'child';

export type Session = {
  api: Api;
  content: TodayContent | null | undefined;
  consented: boolean;
  done: StepName[];
  streak: number;
  sync: () => Promise<TodayContent | null | undefined>;
  startToday: () => Promise<TodayContent | null | undefined>;
  syncError: Message | null;
  applyStep: (step: StepName, streak: number, skipped?: boolean) => void;
  applyAnswer: (choice: 'A' | 'B') => void;
  setConsented: (v: boolean) => void;
  clear: () => void;
  resetRole: () => void;
  currentRole?: SessionRole | null;
  switchRole?: (target: SessionRole, opts?: {directHome?: boolean}) => void;
};

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) {
    throw new Error('SessionContext 없음');
  }
  return s;
}
