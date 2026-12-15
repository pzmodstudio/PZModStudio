import { describe, expect, it } from 'vitest';
import type { AppProfile, BrainOverview, BrainPeriodReport, DiskReport, ModInfo } from '../../types';
import { WIDGETS } from './hubWidgets';
import { abbr, bytesText, calculate, cardLocked, collectionOf, favoriteCards, folderRows, lastPlayedByProfile, monthGrid, profileRows, weekCycle } from './hubData';

const GB = 1024 ** 3;
const mod = (mod_id: string, enabled: boolean, extra: Partial<ModInfo> = {}): ModInfo => ({ mod_id, name: mod_id, dependencies: [], enabled, load_order_index: 0, ...extra });
const report = (over: Partial<DiskReport> = {}): DiskReport => ({
  units: [],
  folders: [
    { name: 'ProjectZomboid', kind: 'game', path: 'C:/game', bytes: 3 * GB, disk: 'C:' },
    { name: '108600', kind: 'workshop', path: 'D:/ws', bytes: 20 * GB, disk: 'D:' },
    { name: 'PZModStudio_Versions', kind: 'PZModStudio_Versions', path: 'D:/Z/PZModStudio_Versions', bytes: 2 * GB, disk: 'D:' },
    { name: 'PZModStudio_Cache', kind: 'PZModStudio_Cache', path: 'D:/Z/PZModStudio_Cache', bytes: GB, disk: 'D:' },
    { name: 'Logs', kind: 'Logs', path: 'D:/Z/Logs', bytes: GB, disk: 'D:' },
  ],
  mods_bytes: 22 * GB,
  unused_bytes: 4 * GB,
  unused_count: 7,
  idle_bytes: GB,
  idle_count: 2,
  free_bytes: null,
  total_bytes: null,
  disks: [],
  ...over,
});

describe('hub data', () => {
  it('counts the collection from the measurement (the Studio own mods too), and says nothing it did not measure', () => {
    const mods = [mod('A', true), mod('B', false), mod('Z_StudioLink', true), mod('Gone', true, { not_installed: true })];
    const before = collectionOf(null, mods, true);
    expect(before).toMatchObject({ onDisk: 3, active: 2, modsBytes: null, freeable: null, segments: [] });
    const c = collectionOf(report(), mods, true);
    expect(c.modsBytes).toBe(22 * GB);
    expect(c.segments).toEqual([
      { key: 'inUse', bytes: 17 * GB },
      { key: 'idle', bytes: GB },
      { key: 'unused', bytes: 4 * GB },
      { key: 'versions', bytes: 2 * GB },
    ]);
    expect(c.freeable).toEqual({ bytes: 5 * GB, count: 9 });
  });

  it('has no active count without a profile', () => {
    expect(collectionOf(report(), [mod('A', true)], false).active).toBeNull();
  });

  it("lists the folders, the Studio's own summed", () => {
    expect(folderRows(report()).map((r) => [r.key, r.bytes / GB])).toEqual([
      ['game', 3],
      ['workshop', 20],
      ['versions', 2],
      ['studio', 2],
    ]);
  });

  it('orders profiles: active, then last played', () => {
    const p = (id: string) => ({ id, name: id }) as AppProfile;
    const last = lastPlayedByProfile({ s1: { at: 100, profile: 'b', added: [], removed: [], updated: [], reordered: false }, s2: { at: 300, profile: 'c', added: [], removed: [], updated: [], reordered: false }, s3: { at: 50, profile: 'c', added: [], removed: [], updated: [], reordered: false } });
    expect(last).toEqual({ b: 100, c: 300 });
    expect(profileRows([p('a'), p('b'), p('c'), p('d')], 'd', last).map((r) => [r.id, r.lastPlayed])).toEqual([
      ['d', null],
      ['c', 300],
      ['b', 100],
      ['a', null],
    ]);
  });

  it('shapes the week from the brain', () => {
    const period = { since: 1000, sessions: 5, servers: 1, went_badly: 1, crashes: 0, minutes: 125, new_errors: [{ mod_id: 'A', title: '', code: '', params: {} }], fixes: [{ verdict: 'worked' }, { verdict: 'not_worked' }, { verdict: 'waiting' }] } as unknown as BrainPeriodReport;
    const overview = { summary: { issues: [{ first_seen: 2000 }, { first_seen: 10 }] } } as unknown as BrainOverview;
    expect(weekCycle(period, overview, 1000)).toEqual({ sessions: 5, servers: 1, minutes: 125, wentBadly: 1, crashes: 0, newErrors: 1, learned: 1, fixes: 3, worked: 1, notWorked: 1, waiting: 1 });
  });

  it('makes favourites cards of the active profile only', () => {
    const entries = [
      { key: 'm:A', name: 'Viewpoint Interaction Overhaul', modId: 'A', workshopId: null, nexusId: null, state: 'off' as const },
      { key: 'm:B', name: 'Raven Creek', modId: 'B', workshopId: null, nexusId: null, state: 'on' as const },
      { key: 'm:C', name: 'Elsewhere', modId: 'C', workshopId: null, nexusId: null, state: 'outside' as const },
      { key: 'i:1', name: 'Not here', modId: null, workshopId: '1', nexusId: null, state: 'missing' as const },
    ];
    const cards = favoriteCards(entries, [mod('A', false), mod('B', true, { is_map_mod: true })]);
    expect(cards.map((c) => [c.modId, c.abbr, c.kind, c.on])).toEqual([
      ['B', 'RC', 'map', true],
      ['A', 'VIO', 'mod', false],
    ]);
    expect(abbr('ZombieBuddy')).toBe('ZO');
  });

  it('keeps the profile cards face down without a profile', () => {
    const locked = WIDGETS.filter((w) => cardLocked(w.needsProfile, false)).map((w) => w.id);
    expect(locked).toEqual(['week', 'profiles', 'favorites', 'servers', 'doctor']);
    expect(WIDGETS.some((w) => cardLocked(w.needsProfile, true))).toBe(false);
    // The basics a player sees before any profile: the collection, Steam, the folders.
    expect(locked).not.toContain('collection');
    expect(locked).not.toContain('accounts');
    expect(locked).not.toContain('folders');
  });

  it('builds a month and calculates without eval', () => {
    const dec = monthGrid(2026, 11, 1);
    expect(dec[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(dec.flat().filter(Boolean)).toHaveLength(31);
    expect(calculate('2+3*4')).toBe(14);
    expect(calculate('(1,5+0.5)/4')).toBe(0.5);
    expect(calculate('50%*200')).toBe(100);
    expect(calculate('-3--2')).toBe(-1);
    expect(calculate('1/0')).toBeNull();
    expect(calculate('alert(1)')).toBeNull();
    expect(calculate('2+')).toBeNull();
    expect(bytesText(38.2 * GB, 'es')).toBe('38,2 GB');
  });
});
