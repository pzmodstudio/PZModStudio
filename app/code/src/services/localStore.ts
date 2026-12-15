import { useSyncExternalStore } from 'react';

/** One value shared by every screen that uses it, kept in localStorage under `key`. */
export const localStore = <T,>(key: string, parse: (raw: string | null) => T, isDefault: (v: T) => boolean = () => false) => {
  let value: T | null = null;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (value === null) {
      let raw: string | null = null;
      try {
        raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
      } catch {
        raw = null;
      }
      value = parse(raw);
    }
    return value;
  };
  const set = (next: T) => {
    value = next;
    try {
      if (isDefault(next)) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // the session keeps it
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  return { get, set, subscribe, use: () => useSyncExternalStore(subscribe, get) };
};
