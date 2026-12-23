import type { CatalogModSummary, ModInfo } from '../../types';
import type { ModFilterId } from './modFacets';

export type SortBy = 'order' | 'name' | 'newest' | 'oldest';
export const SORTS: SortBy[] = ['order', 'name', 'newest', 'oldest'];

export const modInFilter = (m: ModInfo, id: ModFilterId, catalog: CatalogModSummary | undefined, favourite: () => boolean, problem: () => boolean): boolean => {
  switch (id) {
    case 'all':
      return true;
    case 'enabled':
      return m.enabled;
    case 'favourites':
      return favourite();
    case 'disabled':
      return !m.enabled;
    case 'problems':
      return Boolean(m.not_installed || problem());
    case 'maps':
      return Boolean(m.is_map_mod);
    case 'libraries':
      return Boolean(m.is_library);
    case 'unloadable':
      return (
        m.loadable_on_installed_build === false ||
        (catalog ? catalog.loadability.status !== 'loadable' : false)
      );
    case 'updated':
      return Boolean(
        catalog?.workshop_state?.updated_since_last_play || catalog?.workshop_state?.update_pending
      );
  }
};

export const listedMods = (onlyOrphans: boolean, orphanMods: ModInfo[], scopeMods: ModInfo[]): ModInfo[] =>
  onlyOrphans ? orphanMods : scopeMods;

export const sortShown = (shown: ModInfo[], sortBy: SortBy): ModInfo[] => {
  const byName = (x: ModInfo, y: ModInfo) => x.name.localeCompare(y.name, undefined, { sensitivity: 'base' });
  if (sortBy === 'name') return [...shown].sort(byName);
  if (sortBy === 'newest' || sortBy === 'oldest') {
    const sign = sortBy === 'newest' ? -1 : 1;
    return [...shown].sort((x, y) => {
      const a = x.installed_at ?? null;
      const b = y.installed_at ?? null;
      if (a === null || b === null) return a === b ? byName(x, y) : a === null ? 1 : -1;
      return a === b ? byName(x, y) : sign * (a - b);
    });
  }
  return shown;
};
