import { useEffect, useState } from 'react';
import { localStore } from './localStore';
import { DEFAULT_PREFS, StripPrefs, parseDismissed, parsePrefs } from './noticeQueue';

const PREFS_KEY = 'pz_strip_prefs';
const DISMISSED_KEY = 'pz_strip_dismissed';

export const stripPrefs = localStore<StripPrefs>(PREFS_KEY, parsePrefs, (v) => v.tips === DEFAULT_PREFS.tips && v.ticker === DEFAULT_PREFS.ticker);

export const readDismissed = (): Set<string> => {
  try {
    return parseDismissed(localStorage.getItem(DISMISSED_KEY));
  } catch {
    return new Set();
  }
};

export const keepDismissed = (id: string): void => {
  try {
    const all = readDismissed();
    all.add(id);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify([...all].slice(-500)));
    window.dispatchEvent(new Event(DISMISSED_EVENT));
  } catch {
    return;
  }
};

export const TIP_COUNT = 8;

export const STRIP_RESTORE_EVENT = 'pz-strip-restore';
const DISMISSED_EVENT = 'pz-strip-dismissed';

export const restoreDismissed = (): void => {
  try {
    localStorage.removeItem(DISMISSED_KEY);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(STRIP_RESTORE_EVENT));
};

export const useDismissedCount = (): number => {
  const [count, setCount] = useState(() => readDismissed().size);
  useEffect(() => {
    const on = () => setCount(readDismissed().size);
    window.addEventListener(STRIP_RESTORE_EVENT, on);
    window.addEventListener(DISMISSED_EVENT, on);
    return () => {
      window.removeEventListener(STRIP_RESTORE_EVENT, on);
      window.removeEventListener(DISMISSED_EVENT, on);
    };
  }, []);
  return count;
};
