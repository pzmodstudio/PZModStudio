import { useSyncExternalStore } from 'react';
import type { CatalogModSummary, HealthIssue, ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { bareId } from '../../utils/modItem';

/**
 * What every list of mods reads from the app: the installed mods, where they live and what
 * Diagnostics says about them. The window layer publishes it (it already gets all of it), so a
 * list on any screen or in any window draws the same mod the same way without its own props.
 */
export interface ModItemEnv {
  paths: StudioPathsUI;
  mods: ModInfo[];
  catalogById?: Map<string, CatalogModSummary>;
  healthIssues: HealthIssue[] | null;
  /** Switches a mod in the active profile (the Mod List's switch). */
  onToggleMod: (modId: string) => void;
  onShowInModList: (modId: string) => void;
  onSearchInBrowser?: (text: string) => void;
}

export interface ModItemIndex {
  env: ModItemEnv;
  byId: Map<string, ModInfo>;
  issuesById: Map<string, HealthIssue[]>;
}

let index: ModItemIndex | null = null;
const listeners = new Set<() => void>();

const build = (env: ModItemEnv): ModItemIndex => {
  const byId = new Map(env.mods.map((m) => [bareId(m.mod_id), m]));
  const issuesById = new Map<string, HealthIssue[]>();
  for (const i of env.healthIssues ?? []) {
    if (!i.mod_id) continue;
    const id = bareId(i.mod_id);
    const list = issuesById.get(id);
    if (list) list.push(i);
    else issuesById.set(id, [i]);
  }
  return { env, byId, issuesById };
};

/** Called on every render of the window layer: only a change of the data itself is news. */
export const publishModItemEnv = (env: ModItemEnv) => {
  const old = index?.env;
  if (old && old.mods === env.mods && old.catalogById === env.catalogById && old.healthIssues === env.healthIssues && old.paths === env.paths) {
    // The callbacks are new functions each render: keep the latest without waking the lists. In
    // place: a new snapshot object would re-shape every list and make React render it twice.
    index!.env = env;
    return;
  }
  index = build(env);
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const getModItemIndex = () => index;
export const useModItemIndex = (): ModItemIndex | null => useSyncExternalStore(subscribe, () => index);
