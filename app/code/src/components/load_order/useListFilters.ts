import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TFunction } from 'i18next';
import type { AppInstance, CatalogModSummary, ModInfo, ModMeta } from '../../types';
import { sourceOf } from '../common/SourceBadge';
import type { useKeepActions } from '../common/keep';
import { MOD_FILTERS, ModFilterId, SIMPLE_MOD_FILTERS, tagLabel } from './modFacets';
import { SORTS, SortBy, listedMods, modInFilter, sortShown } from './listFilters';

type Keep = ReturnType<typeof useKeepActions>;

interface ListFiltersInput {
  t: TFunction;
  simple: boolean;
  scopeMods: ModInfo[];
  orphanMods: ModInfo[];
  onlyOrphans: boolean;
  showHidden: boolean;
  hiddenIds: Set<string>;
  modTags: Map<string, string[]>;
  groupsByMod: Map<string, string[]>;
  meta: ModMeta;
  catalogById?: Map<string, CatalogModSummary>;
  keep: Keep;
  starTarget: (m: ModInfo) => Parameters<Keep['isFavorite']>[0];
  missingActiveDependenciesMap: Record<string, unknown>;
  missingUninstalledDependenciesMap: Record<string, unknown>;
  loadOrderViolationsMap: Record<string, unknown>;
  activeConflictsMap: Record<string, unknown>;
  activeProfile: AppInstance | null;
  showEveryMod: boolean;
  inActiveProfile: unknown;
}

export const useListFilters = ({
  t, simple, scopeMods, orphanMods, onlyOrphans, showHidden, hiddenIds, modTags, groupsByMod, meta, catalogById, keep, starTarget,
  missingActiveDependenciesMap, missingUninstalledDependenciesMap, loadOrderViolationsMap, activeConflictsMap, activeProfile, showEveryMod, inActiveProfile,
}: ListFiltersInput) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<ModFilterId>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  useEffect(() => {
    if (!simple) return;
    setSourceFilter('all');
    setTagFilter('all');
    setGroupFilter('all');
    setStateFilter((f) => (SIMPLE_MOD_FILTERS.includes(f) ? f : 'all'));
  }, [simple]);

  const matchesFilter = useCallback(
    (m: ModInfo, id: ModFilterId): boolean =>
      modInFilter(
        m,
        id,
        catalogById?.get(m.mod_id),
        () => keep.isFavorite(starTarget(m)),
        () => Boolean(
          missingActiveDependenciesMap[m.mod_id] ||
            missingUninstalledDependenciesMap[m.mod_id] ||
            loadOrderViolationsMap[m.mod_id] ||
            activeConflictsMap[m.mod_id]
        )
      ),
    [catalogById, keep, starTarget, missingActiveDependenciesMap, missingUninstalledDependenciesMap, loadOrderViolationsMap, activeConflictsMap]
  );

  const filterCounts = useMemo(() => {
    const counts = {} as Record<ModFilterId, number>;
    for (const id of MOD_FILTERS) counts[id] = 0;
    for (const m of scopeMods) {
      for (const id of MOD_FILTERS) if (matchesFilter(m, id)) counts[id] += 1;
    }
    return counts;
  }, [scopeMods, matchesFilter]);

  const sourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of scopeMods) {
      if (m.not_installed) continue;
      const kind = sourceOf(m.mod_id, catalogById?.get(m.mod_id)).kind;
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    return counts;
  }, [scopeMods, catalogById]);
  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of scopeMods) for (const g of groupsByMod.get(m.mod_id) ?? []) counts.set(g, (counts.get(g) ?? 0) + 1);
    return counts;
  }, [scopeMods, groupsByMod]);
  const tagOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of scopeMods) for (const tag of modTags.get(m.mod_id) ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts.entries()].map(([id, count]) => ({ id, count, label: tagLabel(id, simple ? 'simple' : 'advanced') })).sort((a, b) => a.label.localeCompare(b.label));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modTags, scopeMods, t, simple]);

  const [savedSortBy, setSortByState] = useState<SortBy>(() => {
    try {
      const saved = localStorage.getItem('pzms_sort_by') as SortBy | null;
      return saved && SORTS.includes(saved) ? saved : 'order';
    } catch {
      return 'order';
    }
  });
  const sortBy: SortBy = simple ? 'order' : savedSortBy;
  const setSortBy = (v: SortBy) => {
    setSortByState(v);
    try { localStorage.setItem('pzms_sort_by', v); } catch { return; }
  };
  const filteredMods = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const shown = listedMods(onlyOrphans, orphanMods, scopeMods).filter((m) => {
      if (!showHidden && hiddenIds.has(m.mod_id)) return false;
      if (sourceFilter !== 'all' && (m.not_installed || sourceOf(m.mod_id, catalogById?.get(m.mod_id)).kind !== sourceFilter)) return false;
      if (!matchesFilter(m, stateFilter)) return false;
      if (tagFilter !== 'all' && !(modTags.get(m.mod_id) ?? []).includes(tagFilter)) return false;
      if (groupFilter !== 'all' && !(groupsByMod.get(m.mod_id) ?? []).includes(groupFilter)) return false;
      if (!query) return true;
      return (
        m.name.toLowerCase().includes(query) ||
        m.mod_id.toLowerCase().includes(query) ||
        (m.workshop_id && m.workshop_id.toLowerCase().includes(query)) ||
        (meta.notes[m.mod_id] ?? '').toLowerCase().includes(query)
      );
    });
    return sortShown(shown, sortBy);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    sortBy,
    showHidden,
    hiddenIds,
    groupFilter,
    groupsByMod,
    meta,
    onlyOrphans,
    orphanMods,
    scopeMods,
    searchQuery,
    sourceFilter,
    stateFilter,
    tagFilter,
    modTags,
    catalogById,
    activeProfile,
    showEveryMod,
    inActiveProfile,
    matchesFilter,
  ]);

  const listedCount = listedMods(onlyOrphans, orphanMods, scopeMods).length;

  return {
    listedCount,
    searchQuery, setSearchQuery, sourceFilter, setSourceFilter, stateFilter, setStateFilter, tagFilter, setTagFilter, groupFilter, setGroupFilter,
    sortBy, setSortBy, filterCounts, sourceCounts, groupCounts, tagOptions, filteredMods,
  };
};
