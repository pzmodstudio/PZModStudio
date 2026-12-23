import { describe, expect, it } from 'vitest';
import { applyFix, disableWithUsers, mayLead, offerable } from './healthFix';
import { HealthIssue, ModInfo, STUDIO_LINK_MOD_ID } from '../types';
import { AGENT_MOD_ID } from './studioMods';

describe('which fix may be the main button', () => {
  const issue = (code: string, extra: Partial<HealthIssue> = {}) => ({ code, severity: 'warning', message: '', fixes: [], related: [], ...extra }) as unknown as HealthIssue;
  const off = { action: 'disable_mod', mod_id: 'Java' } as const;
  it('a Java mod ZombieBuddy was told not to load leads with the words; switching off is the second way', () => {
    expect(mayLead(issue('zb_excluded', { params: { variant: 'denied_addons' } }), off)).toBe(false);
    expect(mayLead(issue('zb_excluded', { params: { variant: 'unapproved' } }), off)).toBe(false);
    expect(mayLead(issue('zb_excluded', { params: { variant: 'signature' } }), off)).toBe(true);
  });
  it('switching off the player\'s own mod never leads; other fixes do', () => {
    expect(mayLead(issue('require_cycle', { own_mod: true }), off)).toBe(false);
    expect(mayLead(issue('require_cycle', { own_mod: true }), { action: 'remove_from_list', entry: 'X' })).toBe(true);
    expect(mayLead(issue('require_cycle'), off)).toBe(true);
  });
});

const mod = (mod_id: string, enabled = true, extra: Partial<ModInfo> = {}): ModInfo =>
  ({ mod_id, name: mod_id, enabled, dependencies: [], load_order_index: 0, ...extra }) as unknown as ModInfo;

describe('a switch-off from a finding', () => {
  const list = [mod('Lib'), mod('Uses', true, { dependencies: ['Lib'] }), mod('UsesUses', true, { dependencies: ['Uses'] }), mod('Alone'), mod('Gone', false, { dependencies: ['Lib'] })];
  it('a library goes off with every switched-on mod that needs it, and they are named', () => {
    const off = disableWithUsers(list, 'Lib');
    expect(off?.users).toEqual(['Uses', 'UsesUses']);
    expect(off?.next.filter((m) => m.enabled).map((m) => m.mod_id)).toEqual(['Alone']);
  });
  it('a mod nothing needs goes off alone, and one already off offers nothing', () => {
    expect(disableWithUsers(list, 'Alone')?.users).toEqual([]);
    expect(disableWithUsers(list, 'Gone')).toBeNull();
  });
  it('the Studio Link and the Claude agent mod are never switched off, nor a library they need', () => {
    expect(disableWithUsers([mod(STUDIO_LINK_MOD_ID)], STUDIO_LINK_MOD_ID)).toBeNull();
    expect(disableWithUsers([mod(AGENT_MOD_ID)], AGENT_MOD_ID)).toBeNull();
    expect(disableWithUsers([mod('Lib'), mod(AGENT_MOD_ID, true, { dependencies: ['Lib'] })], 'Lib')).toBeNull();
    expect(offerable({ action: 'disable_mod', mod_id: STUDIO_LINK_MOD_ID })).toBe(false);
    expect(offerable({ action: 'disable_mod', mod_id: 'Lib' })).toBe(true);
  });
});

describe('applyFix', () => {
  const list = [mod('A'), mod('B', false), mod('C')];

  it('switches a mod on and off, and says nothing when it already is', () => {
    expect(applyFix(list, { action: 'enable_mod', mod_id: 'B' })?.find((m) => m.mod_id === 'B')?.enabled).toBe(true);
    expect(applyFix(list, { action: 'enable_mod', mod_id: 'A' })).toBeNull();
    expect(applyFix(list, { action: 'disable_mod', mod_id: 'A' })?.find((m) => m.mod_id === 'A')?.enabled).toBe(false);
    expect(applyFix(list, { action: 'enable_mod', mod_id: 'nope' })).toBeNull();
  });

  it('never switches on a draft package: the game cannot read one', () => {
    const draft = mod('Z_PZModStudio_Test', false, { is_packaged: false });
    expect(applyFix([...list, draft], { action: 'enable_mod', mod_id: 'Z_PZModStudio_Test' })).toBeNull();
  });

  it('moves a mod before the one it must precede, and leaves a list already in order alone', () => {
    const moved = applyFix(list, { action: 'move_before', mod_id: 'C', before: 'A' });
    expect(moved?.map((m) => m.mod_id)).toEqual(['C', 'A', 'B']);
    expect(applyFix(list, { action: 'move_before', mod_id: 'A', before: 'C' })).toBeNull();
    expect(applyFix(list, { action: 'move_before', mod_id: 'A', before: 'nope' })).toBeNull();
  });

  it('removes an entry, and the list is untouched by what it does not hold', () => {
    expect(applyFix(list, { action: 'remove_from_list', entry: 'B' })?.map((m) => m.mod_id)).toEqual(['A', 'C']);
    expect(applyFix(list, { action: 'remove_from_list', entry: 'nope' })).toBeNull();
  });

  it('puts a renamed mod where its old id was, switched on', () => {
    const renamed = applyFix([mod('A'), mod('Old'), mod('C'), mod('New', false)], { action: 'replace_in_list', entry: 'Old', mod_id: 'New' });
    expect(renamed?.map((m) => [m.mod_id, m.enabled])).toEqual([['A', true], ['New', true], ['C', true]]);
    expect(applyFix(list, { action: 'replace_in_list', entry: 'nope', mod_id: 'B' })).toBeNull();
  });

  it('is not for fixes that act on disk or open a page', () => {
    expect(applyFix(list, { action: 'subscribe_workshop', hint: 'x' })).toBeNull();
    expect(applyFix(list, { action: 'open_in_merger', relative_path: 'media/x.lua' })).toBeNull();
  });

  it('returns a new list and leaves the given one as it was', () => {
    const before = list.map((m) => ({ ...m }));
    applyFix(list, { action: 'disable_mod', mod_id: 'A' });
    expect(list).toEqual(before);
  });
});
