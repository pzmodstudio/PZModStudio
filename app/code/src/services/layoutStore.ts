import { useSyncExternalStore } from 'react';
import { DEFAULT_WORK_LAYOUTS, WORK_LAYOUTS_KEY, WorkLayouts, parseWorkLayouts, resolveLayout } from '../utils/workLayouts';
import { localStore } from './localStore';

const layouts = localStore<WorkLayouts>(WORK_LAYOUTS_KEY, parseWorkLayouts, (v) => v === DEFAULT_WORK_LAYOUTS);
export const getWorkLayouts = layouts.get;
export const saveWorkLayouts = layouts.set;
export const useWorkLayouts = layouts.use;
export const subscribeWorkLayouts = layouts.subscribe;

/** The profile in use, for layouts kept per profile (App sets it). */
let profile: string | null = null;
const listeners = new Set<() => void>();
export const setLayoutProfile = (id: string | null) => {
  if (id === profile) return;
  profile = id;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const subscribeLayoutProfile = subscribe;
export const getLayoutProfile = () => profile;
export const useLayoutProfile = () => useSyncExternalStore(subscribe, getLayoutProfile);
export const useLayoutId = (): string => resolveLayout(useWorkLayouts(), useLayoutProfile());
