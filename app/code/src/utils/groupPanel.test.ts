import { describe, expect, it } from 'vitest';
import { colorChoices, GROUP_COLOR_KEYS, GROUP_COLORS, groupActions, groupMembers, groupMenuActions, groupMenuPlan, groupStillThere, groupTagClass, headerClick, headerKey, headingToUnfold, NO_SELECTION, selectGroup, selectMod } from './groupPanel';
import { layoutRadial, ringCount } from '../components/common/radialRules';
import { STUDIO_GROUP } from './studioMods';
import { STUDIO_LINK_MOD_ID } from '../types';

describe('the Mod List selection', () => {
  it('is a mod or a group, never both', () => {
    expect(selectGroup('Cars')).toEqual({ mod: null, group: 'Cars' });
    expect(selectMod('A')).toEqual({ mod: 'A', group: null });
    expect(NO_SELECTION).toEqual({ mod: null, group: null });
  });

  it('lets go of a group that is gone', () => {
    expect(groupStillThere('Cars', [{ name: 'Cars' }])).toBe('Cars');
    expect(groupStillThere('Cars', [{ name: 'Guns' }])).toBeNull();
    expect(groupStillThere(null, [{ name: 'Cars' }])).toBeNull();
  });
});

describe('the group panel', () => {
  const mods = [
    { mod_id: 'B', enabled: true },
    { mod_id: 'A', enabled: false },
    { mod_id: 'C', enabled: true },
  ];

  it('lists the members in load order, leaving out ids not in the list', () => {
    expect(groupMembers({ mods: ['A', '\\C', 'Gone', 'B'] }, mods).map((m) => m.mod_id)).toEqual(['B', 'A', 'C']);
  });

  it('offers a player group everything that does something', () => {
    const actions = groupActions({ name: 'Cars', mods: ['A', 'B'] }, mods.slice(0, 2));
    expect(actions).toEqual(['editNote', 'rename', 'hide', 'allOn', 'allOff', 'addImage', 'color', 'delete']);
    const withImage = groupActions({ name: 'Cars', mods: ['B'], image: 'cars-1.png', hidden: true }, [mods[0]]);
    expect(withImage).toContain('changeImage');
    expect(withImage).toContain('removeImage');
    expect(withImage).toContain('show');
    expect(withImage).not.toContain('addImage');
    expect(withImage).not.toContain('allOn');
  });

  it('offers no button with nothing to do', () => {
    const allOff = groupActions({ name: 'Cars', mods: ['A'] }, [mods[1]]);
    expect(allOff).not.toContain('allOff');
    expect(allOff).not.toContain('removeImage');
  });

  it('offers the Studio group only hiding and on / off', () => {
    const studio = { name: STUDIO_GROUP, mods: [STUDIO_LINK_MOD_ID, 'Z_ClaudeAgent'], locked: true };
    expect(groupActions(studio, [{ mod_id: STUDIO_LINK_MOD_ID, enabled: true }, { mod_id: 'Z_ClaudeAgent', enabled: false }])).toEqual(['hide', 'allOn']);
    // Only the Link on: it stays on, so "All off" has nothing to do.
    expect(groupActions({ ...studio, hidden: true }, [{ mod_id: STUDIO_LINK_MOD_ID, enabled: true }])).toEqual(['show']);
  });

  it('colours a tag by the group colour, violet without one', () => {
    expect(groupTagClass('sky')).toBe(GROUP_COLORS.sky.tag);
    expect(groupTagClass(null)).toContain('violet');
    expect(groupTagClass('nope')).toContain('violet');
  });
});

describe('the group heading', () => {
  const mods = [
    { mod_id: 'A', enabled: true },
    { mod_id: 'B', enabled: false },
  ];
  const cars = { name: 'Cars', mods: ['A', 'B'], image: 'cars.png', color: 'sky' };
  const studio = { name: STUDIO_GROUP, mods: [STUDIO_LINK_MOD_ID, 'Z_ClaudeAgent'], locked: true };

  it('offers in its menu what the panel offers, opening and folding first', () => {
    expect(groupMenuActions(cars, mods, true)).toEqual(['open', 'fold', ...groupActions(cars, mods)]);
    expect(groupMenuActions(cars, mods, false)[1]).toBe('unfold');
  });

  it('gives the Studio group only open, fold, hide and on / off', () => {
    const actions = groupMenuActions(studio, [{ mod_id: STUDIO_LINK_MOD_ID, enabled: true }, { mod_id: 'Z_ClaudeAgent', enabled: false }], true);
    expect(actions).toEqual(['open', 'fold', 'hide', 'allOn']);
    expect(groupMenuPlan(actions).map((e) => e.action)).toEqual(['open', 'fold', 'allOn', 'hide']);
  });

  it('places the actions as on a mod row, in two rings at most', () => {
    const plan = groupMenuPlan(groupMenuActions(cars, mods, true));
    const slot = (a: string) => plan.find((e) => e.action === a)?.slot;
    expect(slot('open')).toBe('N');
    expect(slot('onOff')).toBe('S');
    expect(plan.find((e) => e.action === 'onOff')?.children).toEqual(['allOn', 'allOff']);
    expect(slot('delete')).toBe('SE');
    expect(plan.find((e) => e.action === 'delete')?.danger).toBe(true);
    expect(slot('fold')).toBe('E');
    expect(slot('rename')).toBe('W');
    expect(plan.map((e) => e.action)).toContain('removeImage');
    // Every combination fits in two rings.
    const shapes = [
      cars,
      { ...cars, image: null, color: null, hidden: true },
      { name: 'Empty', mods: [] },
      studio,
    ];
    const sets = [mods, [mods[0]], [mods[1]], []];
    for (const g of shapes) for (const m of sets) for (const open of [true, false]) {
      const p = groupMenuPlan(groupMenuActions(g, m, open));
      expect(ringCount(p)).toBeLessThanOrEqual(2);
      const ring = layoutRadial(p);
      if (p.some((e) => e.action === 'open')) expect(ring.slots.N?.action).toBe('open');
      if (p.some((e) => e.action === 'delete')) expect(ring.slots.SE?.action).toBe('delete');
    }
  });

  it('turns one of All on / All off into the S item itself', () => {
    const plan = groupMenuPlan(groupMenuActions(cars, [mods[1]], true));
    expect(plan.find((e) => e.slot === 'S')?.action).toBe('allOn');
    expect(plan.some((e) => e.action === 'allOff' || e.action === 'onOff')).toBe(false);
  });

  it('offers every colour but the current one, and none only when it has one', () => {
    expect(colorChoices('sky')).toEqual([...GROUP_COLOR_KEYS.filter((k) => k !== 'sky'), null]);
    expect(colorChoices(null)).toEqual(GROUP_COLOR_KEYS);
  });

  it('selects a group on a click and folds it on a double-click, never twice', () => {
    // A double-click comes as click (detail 1), click (detail 2), dblclick.
    expect([headerClick('mine', 'click', 1), headerClick('mine', 'click', 2), headerClick('mine', 'dblclick')]).toEqual(['select', 'none', 'toggle']);
    // Author / category headings fold on a click; the rest of a double-click does nothing more.
    expect([headerClick('other', 'click', 1), headerClick('other', 'click', 2), headerClick('other', 'dblclick')]).toEqual(['toggle', 'none', 'none']);
  });

  it('acts only on the main button: a right or middle press never selects or folds', () => {
    for (const button of [1, 2]) {
      expect([headerClick('mine', 'click', 1, button), headerClick('mine', 'dblclick', 1, button), headerClick('other', 'click', 1, button)]).toEqual(['none', 'none', 'none']);
    }
    // A click made by the code (a menu's "Press it": detail 0, button 0) is a click.
    expect(headerClick('mine', 'click', 0, 0)).toBe('select');
  });

  it('answers the keyboard', () => {
    expect(headerKey('mine', 'Enter')).toBe('select');
    expect(headerKey('other', 'Enter')).toBe('toggle');
    expect(headerKey('mine', ' ')).toBe('toggle');
    expect(headerKey('mine', 'ArrowLeft')).toBe('fold');
    expect(headerKey('mine', 'ArrowRight')).toBe('unfold');
    expect(headerKey('mine', 'ContextMenu')).toBe('menu');
    expect(headerKey('mine', 'F10', true)).toBe('menu');
    expect(headerKey('mine', 'F10', false)).toBeNull();
    expect(headerKey('other', 'ContextMenu')).toBeNull();
    expect(headerKey('mine', 'a')).toBeNull();
  });
});

describe('headingToUnfold', () => {
  it('opens the group the mod was picked from when it is folded', () => {
    expect(headingToUnfold(['Cars', 'Maps'], new Set(['Cars']), 'Cars')).toBe('Cars');
  });
  it('opens nothing when the mod already shows under an open heading', () => {
    expect(headingToUnfold(['Cars', 'Maps'], new Set(['Cars']))).toBeNull();
    expect(headingToUnfold(['Cars'], new Set(['Maps']), 'Cars')).toBeNull();
  });
  it('opens its first heading when every one is folded', () => {
    expect(headingToUnfold(['Cars', 'Maps'], new Set(['Cars', 'Maps']))).toBe('Cars');
    expect(headingToUnfold(['Cars', 'Maps'], new Set(['Cars', 'Maps']), 'Other')).toBe('Cars');
  });
  it('opens nothing for a mod under no heading', () => {
    expect(headingToUnfold([], new Set(['Cars']))).toBeNull();
  });
});
