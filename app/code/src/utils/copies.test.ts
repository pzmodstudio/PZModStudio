import { describe, expect, it } from 'vitest';
import { consequence, copiesTotal, explainerFacts, removeWay, sortPlaces, CopyPlace } from './copies';

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key);

const place = (over: Partial<CopyPlace>): CopyPlace => ({
  key: 'save_backups',
  kind: 'save_backups',
  label: '',
  path: 'E:\\Zomboid\\PZModStudio_SaveBackups',
  bytes: 1000,
  shared_bytes: 0,
  files: 3,
  disk: 'E:',
  free_bytes: 5000,
  in_use: null,
  in_use_detail: null,
  saves: 0,
  keeps_again: false,
  recycle_refused: null,
  original: null,
  at: null,
  ...over,
});

describe('explanation block', () => {
  it('measures one kind: its folder when there is one, the count when there are several', () => {
    const frozen = [place({ key: 'frozen:a', kind: 'frozen', label: '42.22.2', path: 'E:\\B\\42.22.2', bytes: 5000, shared_bytes: 4000, disk: 'E:', free_bytes: 9 })];
    const facts = explainerFacts([...frozen, place({})], 'frozen');
    expect(facts).toEqual({ count: 1, bytes: 1000, shared: 4000, path: 'E:\\B\\42.22.2', disk: 'E:', free: 9 });
    const two = explainerFacts([place({ key: 'compat:A', kind: 'compat' }), place({ key: 'compat:B', kind: 'compat', bytes: 500 })], 'compat');
    expect(two.count).toBe(2);
    expect(two.bytes).toBe(1500);
    expect(two.path).toBeNull();
    expect(explainerFacts([], 'second')).toEqual({ count: 0, bytes: 0, shared: 0, path: null, disk: null, free: null });
  });

  it('counts only the room each copy takes of its own', () => {
    expect(copiesTotal([place({}), place({ kind: 'frozen', bytes: 5000, shared_bytes: 4500 })])).toBe(1500);
  });
});

describe('removing a copy', () => {
  it('says what is lost before it goes', () => {
    expect(consequence(place({ kind: 'frozen', label: '42.22.2' }), t)).toBe('copies.lose.frozen:{"version":"42.22.2"}');
    expect(consequence(place({ kind: 'versions', keeps_again: true }), t)).toBe('copies.lose.versions copies.lose.keepsAgain');
    expect(consequence(place({ kind: 'prerelease', saves: 2 }), t)).toBe('copies.lose.prerelease:{"count":2}');
    expect(consequence(place({}), t)).toBe('copies.lose.save_backups');
  });

  it('refuses in use, offers the Studio bin when the Recycle Bin cannot take it', () => {
    expect(removeWay(place({ in_use: 'runs_from_it' }), t)).toEqual({ way: 'refused', reason: 'copies.inUse.runs_from_it:{"who":""}' });
    expect(removeWay(place({ recycle_refused: 'too_big' }), t)).toEqual({ way: 'studio_bin', why: 'copies.binRefused.too_big' });
    expect(removeWay(place({}), t)).toEqual({ way: 'recycle' });
    expect(removeWay(place({ kind: 'studio_bin' }), t)).toEqual({ way: 'in_bin' });
  });

  it('lists the biggest first and the Studio bin last', () => {
    const order = sortPlaces([place({ key: 'bin:1', kind: 'studio_bin', bytes: 9e9 }), place({ key: 's', bytes: 10 }), place({ key: 'g', kind: 'game_archive', bytes: 99 })]);
    expect(order.map((p) => p.key)).toEqual(['g', 's', 'bin:1']);
  });
});
