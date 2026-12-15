import { useEffect, useState } from 'react';
import { CommunityIndex, CommunityRegistry } from '../types';
import { TauriService } from './tauri';
import { StudioPathsUI } from '../components/settings/SettingsModule';

/** One copy per app session: the index is small and changes only when the player dismisses an issue. */
let cached: Promise<CommunityIndex | null> | null = null;

export function loadCommunityIndex(paths: StudioPathsUI, force = false): Promise<CommunityIndex | null> {
  if (!cached || force) cached = TauriService.communityIndex(paths);
  return cached;
}

/** The Studio's mod index, once loaded; null until then. */
export function useCommunityIndex(paths: StudioPathsUI): CommunityIndex | null {
  const [index, setIndex] = useState<CommunityIndex | null>(null);
  useEffect(() => {
    let live = true;
    void loadCommunityIndex(paths).then((i) => live && setIndex(i));
    return () => {
      live = false;
    };
  }, [paths.user_zomboid_dir]); // eslint-disable-line react-hooks/exhaustive-deps
  return index;
}

/** Whether a registry is published under a Workshop item: its id, its other items, its ficha's (rules::index::Registry::has_workshop_id). */
export function hasWorkshopId(r: CommunityRegistry, workshopId: string): boolean {
  return r.workshop_id === workshopId || (r.workshop_ids ?? []).includes(workshopId) || (r.ficha?.workshop_ids?.value ?? []).includes(workshopId);
}

/** The registries that are about one Workshop item, by its id or by the mods installed from it. */
export function registriesForItem(index: CommunityIndex | null, workshopId: string, installedModIds: string[]): CommunityRegistry[] {
  if (!index) return [];
  const seen = new Set<string>();
  const out: CommunityRegistry[] = [];
  for (const r of Object.values(index.mods)) {
    if ((hasWorkshopId(r, workshopId) || installedModIds.includes(r.id)) && !seen.has(r.id)) {
      seen.add(r.id);
      out.push(r);
    }
  }
  return out;
}
