import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { mergeById } from './backup';

type Item = { id: string; playedAt: number };

/** A list kept on the device, oldest first. */
export function useSavedList<T extends Item>(key: string) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [items, setItems] = useState<T[]>([]);
  const latest = useRef<T[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    AsyncStorage.getItem(key)
      .then((json) => {
        const saved: unknown = json ? JSON.parse(json) : [];
        if (!Array.isArray(saved)) throw new Error('Saved data is not a list');
        latest.current = saved;
        setItems(saved);
        setStatus('ready');
      })
      .catch((error) => {
        console.error(`Could not load ${key}`, error);
        setStatus('error');
      });
  }, [key]);

  // Writes run one at a time, and the screen only updates once a write succeeds.
  const change = (edit: (current: T[]) => T[]) => {
    const write = queue.current.then(async () => {
      // Never write over saved data that failed to load.
      if (status !== 'ready') throw new Error(`${key} is not loaded`);
      const next = edit(latest.current);
      await AsyncStorage.setItem(key, JSON.stringify(next));
      latest.current = next;
      setItems(next);
    });
    queue.current = write.catch(() => {});
    return write;
  };

  return {
    status,
    items,
    add: (item: T) => change((current) => [...current, item].sort((a, b) => a.playedAt - b.playedAt)),
    remove: (id: string) => change((current) => current.filter((i) => i.id !== id)),
    /** Adds items that aren't already saved and returns how many were new. */
    merge: async (incoming: T[]) => {
      let added = 0;
      await change((current) => {
        const merged = mergeById(current, incoming);
        added = merged.length - current.length;
        return merged;
      });
      return added;
    },
  };
}

export type SavedList<T extends Item> = ReturnType<typeof useSavedList<T>>;
