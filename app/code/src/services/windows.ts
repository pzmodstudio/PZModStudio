import { useEffect, useRef, useSyncExternalStore } from 'react';
import {
  AppWin, EMPTY_WINS, HalfZone, Rect, SnapZone, WinKind, WinPage, WinsState, backWin, closeKind, closeWin, focusWin, keyDown, minimiseWin, navigateWin, openWin, outsideClick,
  placeWin, refitWins, setWinMeta, snapWin, taskClick, toggleMaxWin,
} from '../utils/windows';

/** The session's windows (gone when the app closes; pins stay). */
let state: WinsState = EMPTY_WINS;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The help draws itself: the manager tells it when it is minimised, restored or closed from outside. */
interface ExternalHandlers {
  minimise: (m: boolean) => void;
  close: () => void;
}
const external = new Map<string, ExternalHandlers>();
/** What had focus when each window opened: it gets it back when the window closes. */
const openers = new Map<string, HTMLElement>();

const set = (next: WinsState) => {
  if (next === state) return;
  const prev = state;
  state = next;
  // Windows gone by any path (closed by kind, an outside click): their openers go too.
  for (const id of openers.keys()) if (!next.wins.some((w) => w.id === id)) openers.delete(id);
  for (const w of prev.wins) {
    const h = w.external ? external.get(w.id) : undefined;
    if (!h) continue;
    const now = next.wins.find((x) => x.id === w.id);
    if (!now) h.close();
    else if ((now.state === 'minimised') !== (w.state === 'minimised')) h.minimise(now.state === 'minimised');
  }
  listeners.forEach((l) => l());
};

export const getWins = () => state;
export const useWins = () => useSyncExternalStore(subscribe, getWins);
const metricsVisible = () => state.wins.some(w => w.kind === 'metrics' && w.state !== 'minimised');
export const useMetricsVisible = () => useSyncExternalStore(subscribe, metricsVisible);

/** The screens' area: under the top bar, above the taskbar (the help's own maths for the rest). */
export const appArea = (): Rect => {
  const main = typeof document === 'undefined' ? null : document.querySelector('main.pz-main');
  if (main) {
    const r = main.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  }
  const w = typeof window === 'undefined' ? 1280 : window.innerWidth;
  const h = typeof window === 'undefined' ? 800 : window.innerHeight;
  return { x: 0, y: 56, w, h: h - 56 };
};

const activeEl = () => (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);

/** Opens a viewer window, or brings the one showing it to front. */
export const openWindow = (page: WinPage) => {
  const before = new Set(state.wins.map((w) => w.id));
  set(openWin(state, page, appArea()));
  const made = state.wins.find((w) => !before.has(w.id));
  const opener = activeEl();
  if (made && opener && !opener.closest('[data-app-window]')) openers.set(made.id, opener);
};

export const winFocus = (id: string) => set(focusWin(state, id));
export const winMinimise = (id: string) => set(minimiseWin(state, id));
export const winToggleMax = (id: string) => set(toggleMaxWin(state, id));
export const winPlace = (id: string, rect: Rect) => set(placeWin(state, id, rect, appArea()));
export const winSnap = (id: string, zone: SnapZone | HalfZone) => set(snapWin(state, id, zone));
export const winNavigate = (id: string, page: WinPage) => set(navigateWin(state, id, page));
export const winBack = (id: string) => set(backWin(state, id));
export const winMeta = (id: string, meta: { title?: string; thumb?: string }) => set(setWinMeta(state, id, meta));
export const winTaskClick = (id: string) => set(taskClick(state, id));
export const winOutside = () => set(outsideClick(state));
export const winKeyDown = (id: string) => set(keyDown(state, id));
export const winRefit = () => set(refitWins(state, appArea()));
export const winCloseKind = (kind: WinKind) => set(closeKind(state, kind));

export const winClose = (id: string) => {
  const back = openers.get(id);
  set(closeWin(state, id));
  openers.delete(id);
  return back?.isConnected ? back : null;
};

export const winById = (id: string): AppWin | undefined => state.wins.find((w) => w.id === id);

/**
 * A window its owner draws (the help): in the taskbar and the window order while `open`; the
 * owner's minimise and close follow the taskbar, Ctrl+Tab and Ctrl+Down. Returns its id.
 */
export function useExternalWindow(kind: WinKind, open: boolean, minimised: boolean, title: string, handlers: ExternalHandlers): string | null {
  const latest = useRef(handlers);
  latest.current = handlers;
  const id = useRef<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const before = new Set(state.wins.map((w) => w.id));
    set(openWin(state, { kind, target: kind, title }, appArea(), true));
    const mine = state.wins.find((w) => !before.has(w.id)) ?? state.wins.find((w) => w.kind === kind && w.external);
    if (!mine) return;
    id.current = mine.id;
    external.set(mine.id, { minimise: (m) => latest.current.minimise(m), close: () => latest.current.close() });
    return () => {
      external.delete(mine.id);
      id.current = null;
      set(closeWin(state, mine.id));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind]);
  useEffect(() => {
    const w = id.current ? winById(id.current) : undefined;
    if (!w) return;
    if (minimised && w.state !== 'minimised') set(minimiseWin(state, w.id));
    else if (!minimised && w.state === 'minimised') set(focusWin(state, w.id));
  }, [minimised, open]);
  useEffect(() => {
    if (id.current) set(setWinMeta(state, id.current, { title }));
  }, [title]);
  const wins = useWins();
  return wins.wins.some((w) => w.id === id.current) ? id.current : null;
}

/** The layer the windows are drawn in: the help joins it so it stacks with them. */
let root: HTMLElement | null = null;
const rootListeners = new Set<() => void>();
export const setWindowLayer = (el: HTMLElement | null) => {
  if (el === root) return;
  root = el;
  rootListeners.forEach((l) => l());
};
export const useWindowLayer = () =>
  useSyncExternalStore(
    (l) => {
      rootListeners.add(l);
      return () => void rootListeners.delete(l);
    },
    () => root,
  );
