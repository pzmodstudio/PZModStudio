import { describe, expect, it } from 'vitest';
import type { ModInfo, SortResult } from '../../types';
import { sortOutcome } from './autoSort';

const mod = (mod_id: string, enabled = true): ModInfo => ({ mod_id, name: mod_id, dependencies: [], enabled, load_order_index: 0 }) as ModInfo;
const result = (order: string[], moved: string[], reasons: SortResult['reasons'] = []): SortResult => ({ order, moved, cycle: [], reasons });
const ids = (l: ModInfo[]) => l.map((m) => m.mod_id);

describe('what an auto-sort did', () => {
  const mods = [mod('A'), mod('off', false), mod('B'), mod('C')];

  it('gives the mods in the new order', () => {
    expect(ids(sortOutcome(mods, result(['B', 'A', 'off', 'C'], ['B']), false)!.sorted)).toEqual(['B', 'A', 'off', 'C']);
  });

  it('does nothing when the list changed meanwhile', () => {
    expect(sortOutcome(mods, result(['B', 'A', 'C'], ['B']), false)).toBeNull();
    expect(sortOutcome(mods, result(['B', 'A', 'off', 'C', 'new'], ['B']), false)).not.toBeNull();
    expect(sortOutcome([...mods, mod('new')], result(['B', 'A', 'off', 'C'], ['B']), false)).toBeNull();
  });

  const reasons: SortResult['reasons'] = [
    { mod_id: 'B', other: 'A', kind: 'require' },
    { mod_id: 'off', other: 'C', kind: 'load_after' },
  ];
  const cases: [string, SortResult, boolean, number, string[]][] = [
    ['Complete counts every mod moved', result(['A', 'B', 'C', 'off'], ['off'], reasons), false, 1, ['B', 'off']],
    ['Simple does not count a switched-off mod making room', result(['A', 'B', 'C', 'off'], ['off'], reasons), true, 0, ['B']],
    ['Simple counts the mods on that moved', result(['B', 'A', 'off', 'C'], ['B', 'off'], reasons), true, 1, ['B']],
    ['Complete counts them all', result(['B', 'A', 'off', 'C'], ['B', 'off'], reasons), false, 2, ['B', 'off']],
    ['nothing moved', result(['A', 'off', 'B', 'C'], [], []), true, 0, []],
  ];
  it.each(cases)('%s', (_, r, simple, moved, why) => {
    const out = sortOutcome(mods, r, simple)!;
    expect(out.moved).toBe(moved);
    expect(out.reasons.map((x) => x.mod_id)).toEqual(why);
  });

  it('reads a result with no reasons as none', () => {
    expect(sortOutcome(mods, { order: ['A', 'off', 'B', 'C'], moved: [], cycle: [] }, false)!.reasons).toEqual([]);
    expect(sortOutcome(mods, { order: ['A', 'off', 'B', 'C'], moved: [], cycle: [] }, true)!.reasons).toEqual([]);
  });
});
