import { useCallback } from 'react';
import { DEFAULT_SIDEBAR_MODULES, SIDEBAR_MODULES_KEY, SidebarModules, isDefaultModules, parseSidebarModules } from '../utils/sidebarModules';
import { localStore } from '../services/localStore';

const modules = localStore<SidebarModules>(SIDEBAR_MODULES_KEY, parseSidebarModules, isDefaultModules);
export const getSidebarModules = modules.get;
export const saveSidebarModules = modules.set;
export const subscribeSidebarModules = modules.subscribe;

/** The player's own modules column, kept on this PC and the same in every place that shows it. */
export function useSidebarModules() {
  const state = modules.use();
  const reset = useCallback(() => modules.set(DEFAULT_SIDEBAR_MODULES), []);
  return { state, save: modules.set, reset };
}
