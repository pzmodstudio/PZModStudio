import { describe, expect, it, vi } from 'vitest';
import type { MenuItem } from '../common/ContextMenu';
import { ModGroup, ModInfo, STUDIO_LINK_MOD_ID } from '../../types';
import { colorChoices } from '../../utils/groupPanel';
import { GroupHeadingActions, GroupHeadingState, ModMenuActions, ModMenuState, detailMenu, groupHeadingMenu, hideItem, modRowMenu, pickedMenu, unsubscribeItem } from './modListMenus';

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key);

const mod = (id: string, more: Partial<ModInfo> = {}): ModInfo => ({ mod_id: id, name: id.toUpperCase(), dependencies: [], enabled: true, load_order_index: 0, workshop_id: `w-${id}`, ...more });

const show = (items: MenuItem[]): string[] =>
  items.flatMap((i) => {
    const marks = [
      i.slot && `@${i.slot}`,
      i.tone && `tone:${i.tone}`,
      i.danger && 'danger',
      i.separatorBefore && 'sep',
      i.disabled && `off(${i.disabledReason ?? ''})`,
    ].filter(Boolean);
    const line = marks.length ? `${i.label} ${marks.join(' ')}` : i.label;
    return i.children ? [line, ...show(i.children).map((c) => `  ${c}`)] : [line];
  });
const labels = (items: MenuItem[]) => items.map((i) => i.label);

const keepItem = (kind: string) => (list: ModInfo[]): MenuItem[] => [
  { label: `${kind}1:${list.map((m) => m.mod_id).join(',')}`, onSelect: () => undefined },
  { label: `${kind}2`, onSelect: () => undefined },
];

const state = (more: Partial<ModMenuState> = {}): ModMenuState => {
  const mods = more.mods ?? [mod('a'), mod('b'), mod('c', { enabled: false })];
  return {
    mods,
    meta: { notes: {}, groups: [], hidden_mods: [] },
    hiddenIds: new Set(),
    activeProfile: null,
    inActiveProfile: new Set(),
    simple: false,
    canBrowse: true,
    canSearch: true,
    rootOf: (id) => `C:/mods/${id}`,
    isFavorite: () => false,
    keep: { groupItems: keepItem('group'), listItems: keepItem('list'), profileItems: keepItem('profile') },
    pin: (m) => ({ label: `pin:${m.mod_id}`, slot: 'W', separatorBefore: true, onSelect: () => undefined }),
    shared: (m, o) => [{ label: `shared:${m.mod_id}:${o.toggleBlocked ? 'blocked' : 'free'}:${o.noFavorite ? 'nofav' : 'fav'}`, onSelect: () => undefined }],
    ...more,
  };
};

const actions = (): ModMenuActions => ({
  toggle: vi.fn(), openWindow: vi.fn(), searchBrowser: vi.fn(), openBrowser: vi.fn(), diagnose: vi.fn(), openFolder: vi.fn(), toggleFavorite: vi.fn(),
  toTop: vi.fn(), toBottom: vi.fn(), rules: vi.fn(), setInProfile: vi.fn(), setHidden: vi.fn(), editNote: vi.fn(), keepVersion: vi.fn(), keptVersions: vi.fn(),
  copyId: vi.fn(), removeLocal: vi.fn(), unsubscribe: vi.fn(), switchOn: vi.fn(), switchOff: vi.fn(), putInProfile: vi.fn(), takeOutOfProfile: vi.fn(), clearPicked: vi.fn(),
});

const pick = (items: MenuItem[], label: string): MenuItem => {
  const all = items.flatMap((i) => [i, ...(i.children ?? [])]);
  const hit = all.find((i) => i.label === label);
  if (!hit) throw new Error(`no item ${label} in ${labels(all).join(', ')}`);
  return hit;
};

describe('modRowMenu', () => {
  it('a Workshop mod in Complete, in the middle of the list, no profile', () => {
    const s = state();
    expect(show(modRowMenu(t, s, actions(), s.mods[1], 1))).toEqual([
      'modList.menu.switchOff @S tone:good',
      'windows.openInWindow @NE',
      'modList.menu.openBrowser @N sep',
      'modDiagnosis.menu',
      'modList.menu.openFolder @E',
      'dialogs.keep.favorite tone:fav sep',
      'modList.menu.order @W sep',
      '  modList.menu.toTop @N',
      '  modList.menu.toBottom @S',
      '  modList.menu.rules @E',
      'modList.menu.groups sep',
      '  group1:b',
      '  group2',
      'modList.rowMenu.lists sep',
      '  list1:b',
      '  list2',
      'modList.rowMenu.profiles sep',
      '  profile1:b',
      '  profile2',
      'modList.hide.hide sep',
      'modList.menu.addNote',
      'modList.menu.keepVersion sep',
      'modList.menu.keptVersions',
      'pin:b @W sep',
      'modList.menu.copyId sep',
      'modList.menu.unsubscribe @SE danger sep',
    ]);
  });

  it('first and last rows grey out the move that goes nowhere', () => {
    const s = state();
    const first = modRowMenu(t, s, actions(), s.mods[0], 0);
    const last = modRowMenu(t, s, actions(), s.mods[2], 2);
    expect(pick(first, 'modList.menu.toTop').disabled).toBe(true);
    expect(pick(first, 'modList.menu.toBottom').disabled).toBe(false);
    expect(pick(last, 'modList.menu.toBottom').disabled).toBe(true);
    expect(pick(last, 'modList.menu.switchOn').icon).toBeDefined();
  });

  it('Simple drops the load-order rules and Keep this version, and puts a line before Versions', () => {
    const s = state({ simple: true });
    const items = modRowMenu(t, s, actions(), s.mods[1], 1);
    expect(labels(items)).not.toContain('modList.menu.keepVersion');
    expect(show(items)).toContain('modList.menu.keptVersions sep');
    expect(show(items.filter((i) => i.label === 'modList.menu.order'))).toEqual(['modList.menu.order @W sep', '  modList.menu.toTop @N', '  modList.menu.toBottom @S']);
  });

  it('the Link: no star, groups, lists, profiles, note, versions or unsubscribe; on/off locked only with a profile', () => {
    const link = mod(STUDIO_LINK_MOD_ID, { workshop_id: undefined });
    const free = state({ mods: [link, mod('a')] });
    expect(labels(modRowMenu(t, free, actions(), link, 0))).toEqual([
      'modList.menu.switchOff', 'windows.openInWindow', 'modList.menu.openBrowser', 'modDiagnosis.menu', 'modList.menu.openFolder', 'modList.menu.order', 'modList.hide.hide', `pin:${STUDIO_LINK_MOD_ID}`, 'modList.menu.copyId',
    ]);
    expect(pick(modRowMenu(t, free, actions(), link, 0), 'modList.menu.switchOff').disabled).toBeUndefined();
    const inProfile = state({ mods: [link, mod('a')], activeProfile: { name: 'P' } });
    expect(show(modRowMenu(t, inProfile, actions(), link, 0))[0]).toBe('modList.menu.switchOff @S tone:good off(modList.menu.linkAlwaysOn)');
    const linkOff = { ...link, enabled: false };
    expect(pick(modRowMenu(t, inProfile, actions(), linkOff, 0), 'modList.menu.switchOn').disabled).toBeUndefined();
  });

  it('a mod not installed with no Workshop item is searched for by name, greyed without a browser', () => {
    const gone = mod('gone', { workshop_id: undefined, not_installed: true, name: 'Gone Mod' });
    const a = actions();
    const items = modRowMenu(t, state(), a, gone, 1);
    expect(show(items)[2]).toBe('modList.menu.searchBrowser @N sep');
    pick(items, 'modList.menu.searchBrowser').onSelect();
    expect(a.searchBrowser).toHaveBeenCalledWith('Gone Mod');
    expect(show(modRowMenu(t, state({ canSearch: false }), a, gone, 1))[2]).toBe('modList.menu.searchBrowser @N sep off(modList.menu.notWorkshop)');
  });

  it('Open in Mod Browser is greyed with no Workshop item or no browser', () => {
    const local = mod('loc', { workshop_id: undefined });
    expect(pick(modRowMenu(t, state(), actions(), local, 1), 'modList.menu.openBrowser').disabled).toBe(true);
    expect(pick(modRowMenu(t, state({ canBrowse: false }), actions(), mod('a'), 1), 'modList.menu.openBrowser').disabled).toBe(true);
    const a = actions();
    pick(modRowMenu(t, state(), a, mod('a'), 1), 'modList.menu.openBrowser').onSelect();
    expect(a.openBrowser).toHaveBeenCalledWith('w-a');
  });

  it('no folder greys Open its folder and Keep this version', () => {
    const items = modRowMenu(t, state({ rootOf: () => undefined }), actions(), mod('a'), 1);
    expect(show(items)).toContain('modList.menu.openFolder @E off(modList.menu.noFolder)');
    expect(show(items)).toContain('modList.menu.keepVersion sep off(modList.menu.noFolder)');
  });

  it('a favourite offers to unstar; a note offers to edit it', () => {
    const s = state({ isFavorite: () => true, meta: { notes: { a: 'mine' }, groups: [], hidden_mods: [] } });
    const items = modRowMenu(t, s, actions(), mod('a'), 1);
    expect(labels(items)).toContain('dialogs.keep.unfavorite');
    expect(labels(items)).toContain('modList.menu.editNote');
  });

  it('with a profile: add to it or take out of it, before the other profiles', () => {
    const s = state({ activeProfile: { name: 'P' }, inActiveProfile: new Set(['a']) });
    const a = actions();
    const inside = modRowMenu(t, s, a, mod('a'), 1).find((i) => i.label === 'modList.rowMenu.profiles');
    expect(show(inside ? [inside] : [])).toEqual(['modList.rowMenu.profiles sep', '  modList.menu.removeFromProfile:{"name":"P"}', '  profile1:a', '  profile2']);
    pick(inside?.children ?? [], 'modList.menu.removeFromProfile:{"name":"P"}').onSelect();
    expect(a.setInProfile).toHaveBeenCalledWith(expect.objectContaining({ mod_id: 'a' }), false);
    expect(labels(modRowMenu(t, s, a, mod('b'), 1))).toContain('modList.rowMenu.profiles');
    expect(labels(pick(modRowMenu(t, s, a, mod('b'), 1), 'modList.rowMenu.profiles').children ?? [])[0]).toBe('modList.menu.addToProfile:{"name":"P"}');
  });

  it('a single keep item stands in the group heading\'s place', () => {
    const one = (list: ModInfo[]): MenuItem[] => [{ label: `only:${list.length}`, onSelect: () => undefined }];
    const s = state({ keep: { groupItems: one, listItems: () => [], profileItems: () => [] } });
    const items = modRowMenu(t, s, actions(), mod('a'), 1);
    expect(show(items)).toContain('only:1 sep');
    expect(labels(items)).not.toContain('modList.rowMenu.lists');
    expect(labels(items)).not.toContain('modList.rowMenu.profiles');
  });

  it('each item calls its action with the mod', () => {
    const s = state();
    const a = actions();
    const items = modRowMenu(t, s, a, s.mods[1], 1);
    for (const label of ['modList.menu.switchOff', 'windows.openInWindow', 'modDiagnosis.menu', 'modList.menu.openFolder', 'dialogs.keep.favorite', 'modList.menu.toTop', 'modList.menu.toBottom', 'modList.menu.rules', 'modList.hide.hide', 'modList.menu.addNote', 'modList.menu.keepVersion', 'modList.menu.keptVersions', 'modList.menu.copyId', 'modList.menu.unsubscribe']) pick(items, label).onSelect();
    expect(a.toggle).toHaveBeenCalledWith('b');
    expect(a.openWindow).toHaveBeenCalledWith('b', 'B');
    expect(a.toTop).toHaveBeenCalledWith(1);
    expect(a.toBottom).toHaveBeenCalledWith(1);
    expect(a.setHidden).toHaveBeenCalledWith([s.mods[1]], true);
    expect(a.copyId).toHaveBeenCalledWith('b');
    expect(a.unsubscribe).toHaveBeenCalledWith([s.mods[1]], ['w-b']);
    for (const f of [a.diagnose, a.openFolder, a.toggleFavorite, a.rules, a.editNote, a.keepVersion, a.keptVersions]) expect(f).toHaveBeenCalledWith(s.mods[1]);
  });
});

describe('unsubscribeItem', () => {
  const s = state({ mods: [mod('a', { workshop_id: '7' }), mod('b', { workshop_id: '7' }), mod('c')] });
  it('names the other mods the item takes with it', () => {
    expect(unsubscribeItem(t, s, actions(), s.mods[0])[0].title).toBe('modList.menu.unsubscribeWithTitle:{"count":1,"mods":"B"}');
    expect(unsubscribeItem(t, s, actions(), s.mods[2])[0].title).toBe('modList.menu.unsubscribeTitle');
  });
  it('takes every mod of the item', () => {
    const a = actions();
    unsubscribeItem(t, s, a, s.mods[0])[0].onSelect();
    expect(a.unsubscribe).toHaveBeenCalledWith([s.mods[0], s.mods[1]], ['7']);
  });
  it.each([['9999999999'], ['0'], [undefined]])('workshop id %s on a mod in the folder: remove the local folder, greyed while on', (w) => {
    const local = mod('l', { workshop_id: w });
    expect(show(unsubscribeItem(t, s, actions(), local))).toEqual(['modList.menu.removeLocal @SE danger sep off(modList.menu.removeLocalOn)']);
    expect(show(unsubscribeItem(t, s, actions(), { ...local, enabled: false }))).toEqual(['modList.menu.removeLocal @SE danger sep']);
  });
  it('a mod not installed with no item: Unsubscribe greyed', () => {
    const gone = mod('g', { workshop_id: '0', not_installed: true });
    const a = actions();
    const [item] = unsubscribeItem(t, s, a, gone);
    expect(show([item])).toEqual(['modList.menu.unsubscribe @SE danger sep off(modList.menu.notWorkshop)']);
    item.onSelect();
    expect(a.unsubscribe).not.toHaveBeenCalled();
  });
  it('nothing for the Studio\'s own mods', () => {
    expect(unsubscribeItem(t, s, actions(), mod(STUDIO_LINK_MOD_ID))).toEqual([]);
    expect(unsubscribeItem(t, s, actions(), mod('Z_PZModStudio_MergedPatch'))).toEqual([]);
  });
});

describe('hideItem', () => {
  const group = (hidden: boolean): ModGroup => ({ name: 'G', mods: ['a'], hidden });
  it('hides a mod that is shown', () => {
    expect(show([hideItem(t, state(), actions(), mod('a'))])).toEqual(['modList.hide.hide sep']);
  });
  it('shows a mod hidden on its own, even inside a hidden group', () => {
    const a = actions();
    const item = hideItem(t, state({ meta: { notes: {}, groups: [group(true)], hidden_mods: ['a'] } }), a, mod('a'));
    expect(show([item])).toEqual(['modList.hide.show sep']);
    item.onSelect();
    expect(a.setHidden).toHaveBeenCalledWith([expect.objectContaining({ mod_id: 'a' })], false);
  });
  it('a mod hidden with its group cannot be shown on its own', () => {
    expect(show([hideItem(t, state({ meta: { notes: {}, groups: [group(true)], hidden_mods: [] } }), actions(), mod('a'))])).toEqual(['modList.hide.show sep off(modList.hide.withGroup:{"name":"G"})']);
    expect(show([hideItem(t, state({ meta: { notes: {}, groups: [group(false)], hidden_mods: [] } }), actions(), mod('a'))])).toEqual(['modList.hide.hide sep']);
  });
});

describe('detailMenu', () => {
  it('the shared items, then groups, lists and profiles, for the Studio\'s mods too', () => {
    const link = mod(STUDIO_LINK_MOD_ID);
    expect(show(detailMenu(t, state(), link))).toEqual([
      `shared:${STUDIO_LINK_MOD_ID}:free:nofav`,
      'modList.menu.groups sep', `  group1:${STUDIO_LINK_MOD_ID}`, '  group2',
      'modList.rowMenu.lists sep', `  list1:${STUDIO_LINK_MOD_ID}`, '  list2',
      'modList.rowMenu.profiles sep', `  profile1:${STUDIO_LINK_MOD_ID}`, '  profile2',
    ]);
  });
  it('locks the on/off item only for the Link, on, with a profile', () => {
    const p = state({ activeProfile: { name: 'P' } });
    expect(detailMenu(t, p, mod(STUDIO_LINK_MOD_ID))[0].label).toBe(`shared:${STUDIO_LINK_MOD_ID}:blocked:nofav`);
    expect(detailMenu(t, p, mod(STUDIO_LINK_MOD_ID, { enabled: false }))[0].label).toBe(`shared:${STUDIO_LINK_MOD_ID}:free:nofav`);
    expect(detailMenu(t, p, mod('a'))[0].label).toBe('shared:a:free:fav');
  });
});

describe('pickedMenu', () => {
  const link = mod(STUDIO_LINK_MOD_ID, { workshop_id: undefined });
  const a1 = mod('a', { workshop_id: '7' });
  const b1 = mod('b', { workshop_id: '7', enabled: false });
  const c1 = mod('c', { workshop_id: '0' });

  it('two Workshop mods, no profile', () => {
    const s = state({ mods: [a1, b1, c1] });
    expect(show(pickedMenu(t, s, actions(), [a1, b1]))).toEqual([
      'modList.picked.switchOn:{"count":1} @N',
      'modList.picked.switchOff:{"count":1} @S',
      'modList.hide.hideMany:{"count":2} sep',
      'modList.menu.groups @W sep', '  group1:a,b', '  group2',
      'modList.rowMenu.lists sep', '  list1:a,b', '  list2',
      'modList.rowMenu.profiles sep', '  profile1:a,b', '  profile2',
      'modList.picked.unsubscribe:{"count":1} @SE danger sep',
      'modList.picked.clear sep',
    ]);
  });

  it('greys switching on when all are on and off when all are off', () => {
    const s = state({ mods: [a1, b1, c1] });
    expect(show(pickedMenu(t, s, actions(), [a1, c1])).slice(0, 2)).toEqual(['modList.picked.switchOn:{"count":0} @N off(modList.picked.allOn)', 'modList.picked.switchOff:{"count":2} @S']);
    expect(show(pickedMenu(t, s, actions(), [b1])).slice(0, 2)).toEqual(['modList.picked.switchOn:{"count":1} @N', 'modList.picked.switchOff:{"count":0} @S off(modList.picked.allOff)']);
  });

  it('the Link counts as switchable off only without a profile', () => {
    expect(labels(pickedMenu(t, state(), actions(), [link, b1]))[1]).toBe('modList.picked.switchOff:{"count":1}');
    expect(labels(pickedMenu(t, state({ activeProfile: { name: 'P' } }), actions(), [link, b1]))[1]).toBe('modList.picked.switchOff:{"count":0}');
  });

  it('hides by what is hidden now, shows by what is hidden on its own', () => {
    const s = state({ hiddenIds: new Set(['a', 'b']), meta: { notes: {}, groups: [], hidden_mods: ['a'] } });
    expect(show(pickedMenu(t, s, actions(), [a1, b1, c1])).filter((l) => l.startsWith('modList.hide'))).toEqual(['modList.hide.hideMany:{"count":1} sep', 'modList.hide.showMany:{"count":1}']);
    const all = state({ hiddenIds: new Set(['a', 'b']), meta: { notes: {}, groups: [], hidden_mods: ['a'] } });
    expect(show(pickedMenu(t, all, actions(), [a1, b1])).filter((l) => l.startsWith('modList.hide'))).toEqual(['modList.hide.showMany:{"count":1} sep']);
  });

  it('with a profile: add the outside ones and take out the inside ones, never the Link', () => {
    const s = state({ activeProfile: { name: 'P' }, inActiveProfile: new Set(['a', STUDIO_LINK_MOD_ID]) });
    const a = actions();
    const items = pickedMenu(t, s, a, [link, a1, b1]);
    expect(show(items.filter((i) => i.label === 'modList.rowMenu.profiles'))).toEqual([
      'modList.rowMenu.profiles sep',
      '  modList.picked.addToProfile:{"count":1,"name":"P"}',
      '  modList.picked.removeFromProfile:{"count":1,"name":"P"}',
      `  profile1:${STUDIO_LINK_MOD_ID},a,b`,
      '  profile2',
    ]);
    pick(items, 'modList.picked.addToProfile:{"count":1,"name":"P"}').onSelect();
    pick(items, 'modList.picked.removeFromProfile:{"count":1,"name":"P"}').onSelect();
    expect(a.putInProfile).toHaveBeenCalledWith([b1]);
    expect(a.takeOutOfProfile).toHaveBeenCalledWith([a1]);
  });

  it('unsubscribes from each Workshop item once, never the Studio\'s', () => {
    const patch = mod('Z_PZModStudio_MergedPatch', { workshop_id: '8' });
    const a = actions();
    const items = pickedMenu(t, state(), a, [a1, b1, c1, patch]);
    pick(items, 'modList.picked.unsubscribe:{"count":1}').onSelect();
    expect(a.unsubscribe).toHaveBeenCalledWith([a1, b1, c1, patch], ['7']);
    expect(show(pickedMenu(t, state(), a, [c1, patch])).slice(-2)[0]).toBe('modList.picked.unsubscribe:{"count":0} @SE danger sep off(modList.picked.noneFromWorkshop)');
  });

  it('switch on, switch off and clear call their actions', () => {
    const a = actions();
    const items = pickedMenu(t, state(), a, [a1, b1]);
    pick(items, 'modList.picked.switchOn:{"count":1}').onSelect();
    pick(items, 'modList.picked.switchOff:{"count":1}').onSelect();
    pick(items, 'modList.picked.clear').onSelect();
    expect(a.switchOn).toHaveBeenCalledWith([b1]);
    expect(a.switchOff).toHaveBeenCalledWith(new Set(['a', 'b']));
    expect(a.clearPicked).toHaveBeenCalled();
  });
});

describe('groupHeadingMenu', () => {
  const swatch = vi.fn(() => undefined);
  const hs = (more: Partial<GroupHeadingState> = {}): GroupHeadingState => ({ mods: [mod('a'), mod('b', { enabled: false })], selectedGroup: null, swatch, ...more });
  const ga = (): GroupHeadingActions => ({ open: vi.fn(), toggleCollapsed: vi.fn(), setManyOn: vi.fn(), rename: vi.fn(), editNote: vi.fn(), pickImage: vi.fn(), removeImage: vi.fn(), setHidden: vi.fn(), remove: vi.fn(), setColor: vi.fn() });
  const g: ModGroup = { name: 'G', mods: ['a', 'b'], color: 'sky' };

  it('an open group with one mod on and one off', () => {
    const items = groupHeadingMenu(t, hs(), ga(), g, 'G', true);
    const colours = colorChoices('sky').map((c) => `  ${c ? `modList.groupPanel.color_${c}` : 'modList.groupPanel.noColor'}`);
    expect(show(items)).toEqual([
      'modList.groupMenu.open @N',
      'modList.groupMenu.fold @E',
      'modList.groupMenu.onOff @S sep',
      '  modList.groupBy.allOn @N',
      '  modList.groupBy.allOff @S tone:good',
      'modList.groupPanel.rename @W sep',
      'modList.groupBy.editNote',
      'modList.groupMenu.color @NE',
      ...colours,
      'modList.groupPanel.addImage',
      'modList.hide.hideGroup',
      'modList.groupPanel.delete @SE danger sep',
    ]);
  });

  it('folded: unfold; already in the panel: open greyed', () => {
    const items = groupHeadingMenu(t, hs({ selectedGroup: 'G' }), ga(), g, 'G', false);
    expect(show(items).slice(0, 2)).toEqual(['modList.groupMenu.open @N off(modList.groupMenu.alreadyOpen)', 'modList.groupMenu.unfold @E']);
  });

  it('each item calls its action with the group', () => {
    const a = ga();
    const items = groupHeadingMenu(t, hs(), a, g, 'key', true);
    for (const label of ['modList.groupMenu.open', 'modList.groupMenu.fold', 'modList.groupBy.allOn', 'modList.groupBy.allOff', 'modList.groupPanel.rename', 'modList.groupBy.editNote', 'modList.groupPanel.addImage', 'modList.hide.hideGroup', 'modList.groupPanel.delete', 'modList.groupPanel.color_emerald', 'modList.groupPanel.noColor']) pick(items, label).onSelect();
    expect(a.open).toHaveBeenCalledWith('G');
    expect(a.toggleCollapsed).toHaveBeenCalledWith('key');
    expect(a.setManyOn).toHaveBeenNthCalledWith(1, hs().mods, true);
    expect(a.setManyOn).toHaveBeenNthCalledWith(2, hs().mods, false);
    expect(a.setHidden).toHaveBeenCalledWith('G', true);
    expect(a.setColor).toHaveBeenCalledWith(g, 'emerald');
    expect(a.setColor).toHaveBeenCalledWith(g, null);
    for (const f of [a.rename, a.editNote, a.pickImage, a.remove]) expect(f).toHaveBeenCalledWith(g);
    expect(swatch).toHaveBeenCalledWith('emerald');
  });
});
