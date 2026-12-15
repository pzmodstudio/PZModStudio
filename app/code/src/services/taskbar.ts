import { useSyncExternalStore } from 'react';
import { DEFAULT_TASKBAR, TASKBAR_KEY, TaskbarSettings, parseTaskbar } from '../utils/taskbar';
import { effectiveLayout, resolveLayout } from '../utils/workLayouts';
import { getLayoutProfile, getWorkLayouts, useLayoutProfile, useWorkLayouts } from './layoutStore';
import { BACKEND_ERROR_EVENT, BackendErrorDetail, NOTICE_EVENT } from './tauri';

const store = <T,>(initial: T) => {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  return {
    get: () => value,
    subscribe,
    set: (next: T) => {
      value = next;
      listeners.forEach((l) => l());
    },
    use: () => useSyncExternalStore(subscribe, () => value),
  };
};

const read = () => {
  try {
    return parseTaskbar(localStorage.getItem(TASKBAR_KEY));
  } catch {
    return DEFAULT_TASKBAR;
  }
};
const settings = store<TaskbarSettings>(typeof localStorage === 'undefined' ? DEFAULT_TASKBAR : read());

/** The bar's own settings (Settings > Appearance), what the Column layout uses. */
export const getTaskbarSettings = settings.get;
export const useTaskbarSettings = settings.use;
export const subscribeTaskbarSettings = settings.subscribe;
/** The bar as the work layout in use sets it. */
export const getTaskbar = (): TaskbarSettings => {
  const s = getWorkLayouts();
  return effectiveLayout(s, resolveLayout(s, getLayoutProfile()), { collapsed: false, taskbar: settings.get() }).bar;
};
export const useTaskbar = (): TaskbarSettings => {
  const s = useWorkLayouts();
  const id = resolveLayout(s, useLayoutProfile());
  const raw = settings.use();
  const bar = effectiveLayout(s, id, { collapsed: false, taskbar: raw }).bar;
  return bar.on === raw.on && bar.position === raw.position && bar.autoHide === raw.autoHide ? raw : bar;
};
export const saveTaskbar = (next: TaskbarSettings) => {
  settings.set(next);
  try {
    localStorage.setItem(TASKBAR_KEY, JSON.stringify(next));
  } catch {
    // the session keeps it
  }
};

/** Where the bar puts the pins: the modules column renders them there while it is set. */
const slot = store<HTMLElement | null>(null);
export const setPinsSlot = slot.set;
export const usePinsSlot = slot.use;

/** Where "Bar only" puts the modules: at the bar's start, before the pins. */
const modSlot = store<HTMLElement | null>(null);
export const setModulesSlot = modSlot.set;
export const useModulesSlot = modSlot.use;

/** Where the open windows' buttons go: right after the pins. */
const winSlot = store<HTMLElement | null>(null);
export const setWindowsSlot = winSlot.set;
export const useWindowsSlot = winSlot.use;

/** The notices and failures the toasts showed this session, for the tray. */
export interface TrayNotice {
  id: number;
  at: number;
  error: boolean;
  /** A notice's text, or the failed action's key. */
  text: string;
  message?: string;
}
const NOTICES_MAX = 30;
const notices = store<{ list: TrayNotice[]; unread: number }>({ list: [], unread: 0 });
export const useTrayNotices = notices.use;
export const markNoticesRead = () => notices.get().unread && notices.set({ ...notices.get(), unread: 0 });
export const clearNotices = () => notices.set({ list: [], unread: 0 });

let nextId = 0;
const keep = (n: Omit<TrayNotice, 'id' | 'at'>) => {
  const cur = notices.get();
  notices.set({ list: [{ ...n, id: nextId++, at: Date.now() }, ...cur.list].slice(0, NOTICES_MAX), unread: Math.min(NOTICES_MAX, cur.unread + 1) });
};
if (typeof window !== 'undefined') {
  window.addEventListener(NOTICE_EVENT, (e) => keep({ error: false, text: (e as CustomEvent<string>).detail }));
  window.addEventListener(BACKEND_ERROR_EVENT, (e) => {
    const d = (e as CustomEvent<BackendErrorDetail>).detail;
    keep({ error: true, text: d.action, message: d.message });
  });
}
