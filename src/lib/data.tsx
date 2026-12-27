import { createContext, use, type ReactNode } from 'react';
import { useSavedList, type SavedList } from './savedList';
import type { SessionRecord } from './sessions';
import type { HandRecord } from './stats';

type Data = { hands: SavedList<HandRecord>; sessions: SavedList<SessionRecord> };

const DataContext = createContext<Data | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  // Changing these keys would orphan everything already saved on people's phones.
  const hands = useSavedList<HandRecord>('hands.v1');
  const sessions = useSavedList<SessionRecord>('sessions.v1');
  return <DataContext value={{ hands, sessions }}>{children}</DataContext>;
}

export function useData() {
  const value = use(DataContext);
  if (!value) throw new Error('useData must be used inside DataProvider');
  return value;
}

export const newId = (now: number) => `${now}-${Math.random().toString(36).slice(2, 8)}`;
