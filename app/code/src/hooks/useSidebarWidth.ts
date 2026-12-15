import { useEffect, useState, useSyncExternalStore } from 'react';
import { SIDEBAR_ICONS, SIDEBAR_KEYS, SIDEBAR_NARROW_WINDOW, SidebarState, parseSidebarState, shownSidebarWidth, sidebarMax } from '../utils/sidebarWidth';

let current: SidebarState | null = null;
const listeners = new Set<() => void>();
const read = (): SidebarState => {
  if (!current) {
    try {
      current = parseSidebarState(localStorage.getItem(SIDEBAR_KEYS.collapsed), localStorage.getItem(SIDEBAR_KEYS.width));
    } catch {
      current = { collapsed: false, width: null };
    }
  }
  return current;
};
export const getSidebarState = read;
export const subscribeSidebarState = (l: () => void) => subscribe(l);
export const saveSidebarState = (next: SidebarState) => {
  current = next;
  try {
    localStorage.setItem(SIDEBAR_KEYS.collapsed, String(next.collapsed));
    if (next.width == null) localStorage.removeItem(SIDEBAR_KEYS.width);
    else localStorage.setItem(SIDEBAR_KEYS.width, String(next.width));
  } catch {
    // the session keeps it
  }
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The modules column's folded state and width, kept on this PC, fitted to the window. */
export function useSidebarWidth() {
  const state = useSyncExternalStore(subscribe, read);
  const [win, setWin] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWin(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const width = shownSidebarWidth(state, win);
  return { state, save: saveSidebarState, width, compact: width === SIDEBAR_ICONS, narrow: win < SIDEBAR_NARROW_WINDOW, max: sidebarMax(win), win };
}
