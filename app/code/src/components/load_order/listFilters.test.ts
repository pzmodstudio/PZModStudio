import { describe, expect, it } from 'vitest';
import type { CatalogModSummary, ModInfo } from '../../types';
import { MOD_FILTERS, type ModFilterId } from './modFacets';
import { listedMods, modInFilter, sortShown } from './listFilters';

const mod = (mod_id: string, extra: Partial<ModInfo> = {}): ModInfo => ({ mod_id, name: mod_id, dependencies: [], enabled: true, ...extra }) as ModInfo;
const catalog = (status: CatalogModSummary['loadability']['status'], state: Partial<NonNullable<CatalogModSummary['workshop_state']>> | null = null) =>
  ({ loadability: { status }, workshop_state: state }) as CatalogModSummary;
const inFilters = (m: ModInfo, c?: CatalogModSummary, favourite = false, problem = false) =>
  MOD_FILTERS.filter((id) => modInFilter(m, id, c, () => favourite, () => problem));

describe('which filters a mod is in', () => {
  const cases: [string, ModFilterId[], ModFilterId[]][] = [
    ['an ordinary mod on', inFilters(mod('A')), ['all', 'enabled']],
    ['an ordinary mod off', inFilters(mod('A', { enabled: false })), ['all', 'disabled']],
    ['a starred mod', inFilters(mod('A'), undefined, true), ['all', 'enabled', 'favourites']],
    ['a mod the health check flags', inFilters(mod('A'), undefined, false, true), ['all', 'enabled', 'problems']],
    ['a mod not installed', inFilters(mod('A', { not_installed: true })), ['all', 'enabled', 'problems']],
    ['a map', inFilters(mod('A', { is_map_mod: true })), ['all', 'enabled', 'maps']],
    ['a library', inFilters(mod('A', { is_library: true })), ['all', 'enabled', 'libraries']],
    ['not loadable on this build', inFilters(mod('A', { loadable_on_installed_build: false })), ['all', 'enabled', 'unloadable']],
    ['loadability unknown is not unloadable', inFilters(mod('A', { loadable_on_installed_build: null })), ['all', 'enabled']],
    ['the catalog says it has no folder for this build', inFilters(mod('A'), catalog('no_folder_for_build')), ['all', 'enabled', 'unloadable']],
    ['the catalog says loadable', inFilters(mod('A'), catalog('loadable')), ['all', 'enabled']],
    ['updated since the last session', inFilters(mod('A'), catalog('loadable', { updated_since_last_play: true })), ['all', 'enabled', 'updated']],
    ['an update waiting in Steam', inFilters(mod('A'), catalog('loadable', { update_pending: true })), ['all', 'enabled', 'updated']],
  ];
  it.each(cases)('%s', (_, got, want) => {
    expect(got).toEqual(want);
  });

  it('asks for the star and the problems only for their own filter', () => {
    const asked: string[] = [];
    for (const id of MOD_FILTERS) modInFilter(mod('A'), id, undefined, () => (asked.push(`fav:${id}`), false), () => (asked.push(`problem:${id}`), false));
    expect(asked).toEqual(['fav:favourites', 'problem:problems']);
  });
});

describe('how the shown mods are sorted', () => {
  const list = [mod('b', { name: 'beta', installed_at: 20 }), mod('a', { name: 'Alpha', installed_at: null }), mod('c', { name: 'gamma', installed_at: 10 }), mod('d', { name: 'delta', installed_at: 20 })];
  const ids = (l: ModInfo[]) => l.map((m) => m.mod_id);
  it.each([
    ['order', ['b', 'a', 'c', 'd']],
    ['name', ['a', 'b', 'd', 'c']],
    ['newest', ['b', 'd', 'c', 'a']],
    ['oldest', ['c', 'b', 'd', 'a']],
  ] as const)('%s', (sortBy, want) => {
    expect(ids(sortShown(list, sortBy))).toEqual(want);
  });
  it('keeps the list itself for the load order and copies it for the others', () => {
    expect(sortShown(list, 'order')).toBe(list);
    expect(sortShown(list, 'name')).not.toBe(list);
    expect(ids(list)).toEqual(['b', 'a', 'c', 'd']);
  });
  it('puts mods with no date last either way, by name among themselves', () => {
    const undated = [mod('z', { name: 'zed' }), mod('y', { name: 'Yak' }), mod('x', { name: 'x', installed_at: 5 })];
    expect(ids(sortShown(undated, 'newest'))).toEqual(['x', 'y', 'z']);
    expect(ids(sortShown(undated, 'oldest'))).toEqual(['x', 'y', 'z']);
  });
});

describe('which mods the list is made of', () => {
  const scope = [mod('a'), mod('b'), mod('c')];
  const orphans = [mod('x'), mod('y')];
  it('is the profile scope normally', () => {
    expect(listedMods(false, orphans, scope)).toBe(scope);
  });
  it('is only the mods in no profile after "Show them", so the header total counts those', () => {
    expect(listedMods(true, orphans, scope)).toBe(orphans);
    expect(listedMods(true, orphans, scope).length).toBe(2);
  });
});
