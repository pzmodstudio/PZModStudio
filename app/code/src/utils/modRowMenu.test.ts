import { describe, expect, it, vi } from 'vitest';
import {
  groupMenuItems, groupsHolding, groupsToJoin, groupsToMoveTo, listMenuItems, listsHolding, profileMenuItems, profilesHolding, profilesToJoin,
} from './modRowMenu';

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key);
const groups = [
  { name: 'Guns', mods: ['a', 'b'] },
  { name: 'Maps', mods: ['c'] },
  { name: 'PZ Mod Studio', mods: ['a'], locked: true },
];

describe('group membership', () => {
  it('leaves the Studio group out and counts the mods in each', () => {
    expect(groupsHolding(groups, ['a'])).toEqual([{ id: 'Guns', name: 'Guns', count: 1 }]);
    expect(groupsHolding(groups, ['a', 'c'])).toEqual([
      { id: 'Guns', name: 'Guns', count: 1 },
      { id: 'Maps', name: 'Maps', count: 1 },
    ]);
  });
  it('offers to join only the groups that do not hold them all', () => {
    expect(groupsToJoin(groups, ['a']).map((g) => g.name)).toEqual(['Maps']);
    expect(groupsToJoin(groups, ['a', 'c']).map((g) => g.name)).toEqual(['Guns', 'Maps']);
  });
  it('moves anywhere but the one group that already holds them all', () => {
    expect(groupsToMoveTo(groups, ['a']).map((g) => g.name)).toEqual(['Maps']);
    expect(groupsToMoveTo([{ name: 'X', mods: ['a'] }, { name: 'Y', mods: ['a'] }], ['a']).map((g) => g.name)).toEqual(['X', 'Y']);
  });
});

describe('groupMenuItems', () => {
  const acts = () => ({ add: vi.fn(), move: vi.fn(), remove: vi.fn(), create: vi.fn(), manage: vi.fn() });
  it('a mod in a group: add, move, take out, new, manage', () => {
    const a = acts();
    const items = groupMenuItems(t, groups, ['a'], a);
    expect(items.map((i) => i.label)).toEqual([
      'modList.rowMenu.addToGroup',
      'modList.rowMenu.moveToGroup',
      'modList.rowMenu.removeFromGroup:{"name":"Guns"}',
      'modList.rowMenu.newGroup',
      'modList.rowMenu.manageGroups',
    ]);
    items[2].onSelect();
    expect(a.remove).toHaveBeenCalledWith('Guns');
  });
  it('no groups yet: add is greyed with why, no move', () => {
    const items = groupMenuItems(t, [], ['a'], acts());
    expect(items[0]).toMatchObject({ disabled: true, disabledReason: 'modList.rowMenu.noGroups' });
    expect(items.map((i) => i.label)).not.toContain('modList.rowMenu.moveToGroup');
  });
  it('several mods: the count taken out is said', () => {
    const items = groupMenuItems(t, groups, ['a', 'b', 'c'], { ...acts(), manage: undefined });
    expect(items.map((i) => i.label)).toContain('modList.rowMenu.removeFromGroupSome:{"name":"Guns","count":2}');
    expect(items.map((i) => i.label)).not.toContain('modList.rowMenu.manageGroups');
  });
});

describe('lists', () => {
  const lists = [
    { id: 'favorites', name: 'Favorites', keys: ['w:1'] },
    { id: 'l1', name: 'Base', keys: ['w:1', 'm:x'] },
    { id: 'l2', name: 'Other', keys: [] },
  ];
  it('the lists holding it, Favorites apart', () => {
    expect(listsHolding(lists, ['w:1'], 'favorites')).toEqual([{ id: 'l1', name: 'Base', count: 1 }]);
  });
  it('add, then one take-out per list; a star for several', () => {
    const remove = vi.fn();
    const toggle = vi.fn();
    const items = listMenuItems(t, listsHolding(lists, ['w:1', 'm:x'], 'favorites'), true, { add: vi.fn(), remove, star: { all: false, count: 2, toggle } });
    expect(items.map((i) => i.label)).toEqual([
      'modList.rowMenu.starMany:{"count":2}',
      'dialogs.keep.addToList',
      'modList.rowMenu.removeFromListSome:{"name":"Base","count":2}',
    ]);
    items[2].onSelect();
    expect(remove).toHaveBeenCalledWith('l1');
    items[0].onSelect();
    expect(toggle).toHaveBeenCalled();
  });
});

describe('profiles', () => {
  const profiles = [
    { id: 'p1', name: 'Main', members: ['a'] },
    { id: 'p2', name: 'Test', members: ['a', 'b'] },
    { id: 'p3', name: 'Empty', members: [] },
  ];
  it('other profiles only: holding and to join', () => {
    expect(profilesHolding(profiles, ['a'], 'p1').map((h) => h.id)).toEqual(['p2']);
    expect(profilesToJoin(profiles, ['a'], 'p1').map((p) => p.id)).toEqual(['p3']);
  });
  it('take-out only when another profile holds it', () => {
    const a = { add: vi.fn(), remove: vi.fn() };
    expect(profileMenuItems(t, profiles, ['a'], 'p1', a).map((i) => i.label)).toEqual(['modList.rowMenu.addToOtherProfile', 'modList.rowMenu.removeFromOtherProfile']);
    expect(profileMenuItems(t, profiles, ['z'], 'p1', a).map((i) => i.label)).toEqual(['modList.rowMenu.addToOtherProfile']);
  });
  it('a single profile: nothing to add to, with why', () => {
    const items = profileMenuItems(t, [profiles[0]], ['a'], 'p1', { add: vi.fn(), remove: vi.fn() });
    expect(items[0]).toMatchObject({ disabled: true, disabledReason: 'modList.rowMenu.noOtherProfile' });
  });
});
