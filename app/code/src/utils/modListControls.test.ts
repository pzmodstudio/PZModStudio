import { describe, expect, it } from 'vitest';
import { DEFAULT_MOD_LIST_CONTROLS, DEFAULT_SHOWN, FilterValues, folded, hiddenFilterChips, isDefaultControls, parseModListControls, toggleShown } from './modListControls';

const none: FilterValues = { stateFilter: 'all', groupBy: 'none', groupFilter: 'all', source: 'all', tag: 'all', everyMod: false, search: '', sort: 'order' };

describe('Mod List controls', () => {
  it('shows only what is always used by default', () => {
    expect(DEFAULT_MOD_LIST_CONTROLS.shown).toEqual(['search', 'stateTabs', 'sort', 'autoSort', 'undo', 'enableAll']);
    expect(folded(DEFAULT_MOD_LIST_CONTROLS)).toEqual(['moreTabs', 'groupBy', 'groupFilter', 'source', 'tags', 'profileOnly', 'presets', 'history', 'refresh']);
  });
  it('the checklist moves a control between the toolbar and the fold, in the list order', () => {
    const s = toggleShown(toggleShown(DEFAULT_MOD_LIST_CONTROLS, 'presets', true), 'sort', false);
    expect(s.shown).toEqual(['search', 'stateTabs', 'autoSort', 'undo', 'enableAll', 'presets']);
    expect(isDefaultControls(s)).toBe(false);
    expect(isDefaultControls(toggleShown(toggleShown(s, 'presets', false), 'sort', true))).toBe(true);
  });
  it('remembers the fold open and drops unknown controls', () => {
    expect(parseModListControls(JSON.stringify({ shown: ['search', 'bogus', 'tags'], open: true }))).toEqual({ shown: ['search', 'tags'], open: true });
    expect(parseModListControls('nope')).toEqual(DEFAULT_MOD_LIST_CONTROLS);
    expect(parseModListControls(JSON.stringify({ open: false })).shown).toEqual(DEFAULT_SHOWN);
  });
});

describe('chips for filters set out of sight', () => {
  it('none when nothing is set', () => {
    expect(hiddenFilterChips(DEFAULT_MOD_LIST_CONTROLS, none)).toEqual([]);
  });
  it('one per folded filter that narrows or rearranges the list', () => {
    const v = { ...none, stateFilter: 'maps', groupFilter: 'Guns', source: 'steam', tag: 'slow', everyMod: true, groupBy: 'author' };
    expect(hiddenFilterChips(DEFAULT_MOD_LIST_CONTROLS, v).map((c) => `${c.control}=${c.value}`)).toEqual([
      'moreTabs=maps',
      'groupBy=author',
      'groupFilter=Guns',
      'source=steam',
      'tags=slow',
      'profileOnly=',
    ]);
  });
  it('none while the fold is open or the control is in the toolbar', () => {
    const v = { ...none, source: 'steam', stateFilter: 'enabled', sort: 'name' };
    expect(hiddenFilterChips({ ...DEFAULT_MOD_LIST_CONTROLS, open: true }, v)).toEqual([]);
    expect(hiddenFilterChips(DEFAULT_MOD_LIST_CONTROLS, v).map((c) => c.control)).toEqual(['source']);
  });
  it('the main tabs and search get a chip when the player folded them', () => {
    const s = toggleShown(toggleShown(DEFAULT_MOD_LIST_CONTROLS, 'stateTabs', false), 'search', false);
    expect(hiddenFilterChips(s, { ...none, stateFilter: 'disabled', search: 'gun' }).map((c) => c.control)).toEqual(['search', 'stateTabs']);
  });
});
