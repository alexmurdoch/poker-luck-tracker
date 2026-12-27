import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import type { HandRecord } from './stats';

const KEY = 'hands.v1';

type Hands = {
  status: 'loading' | 'ready' | 'error';
  /** Oldest first. */
  hands: HandRecord[];
  addHand: (hand: HandRecord) => Promise<void>;
  removeHand: (id: string) => Promise<void>;
};

const HandsContext = createContext<Hands | null>(null);

export function HandsProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Hands['status']>('loading');
  const [hands, setHands] = useState<HandRecord[]>([]);
  const latest = useRef<HandRecord[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((json) => {
        const saved: unknown = json ? JSON.parse(json) : [];
        if (!Array.isArray(saved)) throw new Error('Saved hands are not a list');
        latest.current = saved;
        setHands(saved);
        setStatus('ready');
      })
      .catch((error) => {
        console.error('Could not load saved hands', error);
        setStatus('error');
      });
  }, []);

  // Writes run one at a time, and the screen only updates once a write succeeds.
  const change = (edit: (current: HandRecord[]) => HandRecord[]) => {
    const write = queue.current.then(async () => {
      // Never write over saved data that failed to load.
      if (status !== 'ready') throw new Error('Saved hands are not loaded');
      const next = edit(latest.current);
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
      latest.current = next;
      setHands(next);
    });
    queue.current = write.catch(() => {});
    return write;
  };

  return (
    <HandsContext
      value={{
        status,
        hands,
        addHand: (hand) => change((current) => [...current, hand]),
        removeHand: (id) => change((current) => current.filter((h) => h.id !== id)),
      }}>
      {children}
    </HandsContext>
  );
}

export function useHands() {
  const value = use(HandsContext);
  if (!value) throw new Error('useHands must be used inside HandsProvider');
  return value;
}
