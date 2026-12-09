import { useEffect, useSyncExternalStore } from 'react';
import { useWins, openWindow } from './windows';
import { DiagTarget, ModFocus, focusOf, targetKey } from '../components/diagnosis/modDiagnosis';

/** The mod a screen has in view (the Mod List's selection); windows count on top of it. */
let screen: ModFocus | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Marks a mod as the one in view while the caller shows it; null shows none. */
export const useScreenModFocus = (focus: ModFocus | null) => {
  const key = focus ? `${targetKey(focus)}|${focus.name}` : '';
  useEffect(() => {
    if (!focus) return;
    screen = focus;
    listeners.forEach((l) => l());
    return () => {
      if (screen && `${targetKey(screen)}|${screen.name}` === key) {
        screen = null;
        listeners.forEach((l) => l());
      }
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
};

/** The mod in view now: the front window's, else the screen's. */
export const useModFocus = (): ModFocus | null => {
  const wins = useWins();
  const s = useSyncExternalStore(subscribe, () => screen);
  return focusOf(wins, s);
};

/** Opens one mod's diagnosis in a window of its own (or brings it to the front). */
export const openModDiagnosis = (target: DiagTarget, name?: string) =>
  openWindow({ kind: 'diagnosis', target: targetKey(target), title: name || target.id });
