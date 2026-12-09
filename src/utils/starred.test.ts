import { describe, expect, it } from 'vitest';
import { atHand, starItemOf, starredEntries } from './starred';

const mods = [
  { mod_id: 'CarA', name: 'Car A', workshop_id: '111', enabled: true },
  { mod_id: 'CarB', name: 'Car B', workshop_id: '111', enabled: false },
  { mod_id: 'Local', name: 'Local', workshop_id: '9999999999', enabled: false },
  { mod_id: 'Elsewhere', name: 'Elsewhere', workshop_id: '222', enabled: false },
  { mod_id: 'Ghost', name: 'Ghost', enabled: false, not_installed: true },
];

describe('starred pins', () => {
  it('stars a local mod by its id, a Workshop mod by its item', () => {
    expect(starItemOf(mods[2])).toMatchObject({ workshop_id: null, mod_id: 'Local' });
    expect(starItemOf(mods[0])).toMatchObject({ workshop_id: '111', mod_id: null });
  });

  it('gives each mod its state in the active profile', () => {
    const items = [
      { workshop_id: '111', name: 'Cars' },
      { mod_id: 'Local', name: 'Local' },
      { workshop_id: '222', name: 'Elsewhere' },
      { workshop_id: '999', name: 'Not here' },
      { mod_id: 'Ghost', name: 'Ghost' },
    ];
    const out = starredEntries(items, mods, ['CarA', 'CarB', '\\Local']);
    expect(out.map((e) => [e.name, e.state])).toEqual([
      ['Car A', 'on'],
      ['Car B', 'off'],
      ['Elsewhere', 'outside'],
      ['Local', 'off'],
      ['Ghost', 'missing'],
      ['Not here', 'missing'],
    ]);
    expect(out.find((e) => e.name === 'Not here')).toMatchObject({ modId: null, workshopId: '999' });
  });

  it('with no profile, nothing is outside it', () => {
    const out = starredEntries([{ workshop_id: '222', name: 'x' }], mods, null);
    expect(out[0].state).toBe('off');
  });

  it("keeps at hand only the active profile's, counting the rest", () => {
    const items = [{ workshop_id: "111", name: "Cars" }, { workshop_id: "222", name: "Elsewhere" }, { workshop_id: "999", name: "Not here" }];
    const { here, elsewhere } = atHand(starredEntries(items, mods, ["CarA", "CarB"]));
    expect(here.map((e) => e.modId)).toEqual(["CarA", "CarB"]);
    expect(elsewhere).toBe(2);
  });
});
