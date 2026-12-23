import { useSyncExternalStore } from 'react';

let shown = false;
const subs = new Set<() => void>();

export const setWikiShown = (next: boolean) => {
  if (shown === next) return;
  shown = next;
  subs.forEach((f) => f());
};

export const useWikiShown = (): boolean =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => shown,
  );
