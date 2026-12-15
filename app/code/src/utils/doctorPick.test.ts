import { describe, expect, it } from 'vitest';
import { modByName, pickMods, sinceOf, suggestGroups, whyInList } from './doctorPick';
import { ModInfo } from '../types';

const mod = (mod_id: string, name: string, deps: string[] = []): ModInfo => ({ mod_id, name, dependencies: deps, enabled: true }) as unknown as ModInfo;
const mods = [
  mod('Viewpoint', 'Project Viewpoint'),
  mod('ViewpointLight', 'Viewpoint - Light Fix', ['Viewpoint']),
  mod('ViewpointDoor', 'Viewpoint - Door Fix', ['Viewpoint']),
  mod('ViewpointFences', 'Viewpoint Fences', ['Viewpoint']),
  mod('RC_RealisticColdMod', 'Realistic Temperature'),
];

describe('doctorPick', () => {
  it('finds a mod by name, id, part of its name or a typo', () => {
    expect(modByName('light fix', mods).map((m) => m.mod_id)).toEqual(['ViewpointLight']);
    expect(modByName('viewpoint', mods).map((m) => m.mod_id)).toEqual(['Viewpoint']);
    expect(modByName('realistic temperatre', mods).map((m) => m.mod_id)).toEqual(['RC_RealisticColdMod']);
    expect(pickMods('v', mods)).toEqual([]);
    expect(pickMods('fix', mods).map((m) => m.mod_id)).toEqual(['ViewpointLight', 'ViewpointDoor']);
  });

  it('turns the When? answer into a start time', () => {
    const now = new Date(2026, 11, 14, 15, 30);
    expect(sinceOf('today', null, now)).toBe(Math.floor(new Date(2026, 11, 14).getTime() / 1000));
    expect(sinceOf('update', 1234, now)).toBe(1234);
    expect(sinceOf('always', 1234, now)).toBeNull();
  });

  it('says why a mod is in the list', () => {
    const why = whyInList(mods[0], mods, [{ name: 'Looks', mods: ['Viewpoint'] } as never]);
    expect(why.neededBy.map((m) => m.mod_id)).toEqual(['ViewpointLight', 'ViewpointDoor', 'ViewpointFences']);
    expect(why.groups).toEqual(['Looks']);
  });

  it('suggests a group for three or more mods sharing a name, leaving grouped ones out', () => {
    expect(suggestGroups(mods, new Set(), mods)[0].group).toBe('Viewpoint');
    expect(suggestGroups(mods, new Set(['Viewpoint', 'ViewpointLight', 'ViewpointDoor', 'ViewpointFences']), mods)).toEqual([]);
  });
});
