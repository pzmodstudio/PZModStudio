import { describe, expect, it } from 'vitest';
import type { DiskReport, DiskUnit, KeptVersionsSummary } from '../types';
import { modKinds } from './modKinds';

const unit = (kind: DiskUnit['kind'], folder: string, ids: string[], bytes: number, link_target: string | null = null): DiskUnit => ({
  kind, workshop_id: null, folder, name: folder, mod_ids: ids, bytes, files: 1,
  used_by: { profiles: [], profiles_off: [], saves: [], servers: [], active: false } as unknown as DiskUnit['used_by'],
  unused: false, idle: false, link_target,
});

const report = (units: DiskUnit[]) => ({ units, folders: [], mods_bytes: 0, unused_bytes: 0, unused_count: 0, idle_bytes: 0, idle_count: 0, free_bytes: null, total_bytes: null, disks: [] }) as DiskReport;

describe('modKinds', () => {
  it('sorts every folder into one kind', () => {
    const rows = modKinds(report([
      unit('workshop', 'W/1', ['A'], 100),
      unit('workshop', 'W/2', ['B'], 50),
      unit('leftover', 'W/3', [], 9),
      unit('local', 'Z/mods/A', ['A'], 10),
      unit('local', 'Z/mods/Mine', ['Mine'], 7, 'D:/repo/Mine'),
      unit('local', 'Z/mods/Z_StudioLink', ['Z_StudioLink'], 3),
      unit('local', 'Z/mods/Z_PZModStudio_MergedPatch', ['Z_PZModStudio_MergedPatch'], 2),
      unit('local', 'Z/mods/Hand', ['Hand'], 20),
      unit('upload', 'Z/Workshop/Up', ['Up'], 4),
    ]), null, 'W', 'Z');
    const by = Object.fromEntries(rows.map((r) => [r.kind, [r.count, r.bytes]]));
    expect(by).toEqual({ workshop: [2, 150], modsFolder: [1, 20], linked: [2, 11], studio: [2, 5], copy: [1, 10], kept: [0, 0] });
    expect(rows.find((r) => r.kind === 'linked')!.entries.map((e) => e.target)).toEqual(['D:/repo/Mine', null]);
  });

  it('counts kept versions from the store and never as loaded', () => {
    const kept = { folder: 'Z/PZModStudio_Versions', status: { versions: 4, bytes: 400 } } as unknown as KeptVersionsSummary;
    const row = modKinds(report([]), kept, 'W', 'Z').find((r) => r.kind === 'kept')!;
    expect(row).toMatchObject({ count: 4, bytes: 400, loads: false, place: 'Z/PZModStudio_Versions' });
  });

  it('names the folders even before a measure', () => {
    const rows = modKinds(null, null, 'C:/steam/108600', 'C:/Zomboid/');
    expect(rows.find((r) => r.kind === 'workshop')!.place).toBe('C:/steam/108600');
    expect(rows.find((r) => r.kind === 'modsFolder')!.place).toBe('C:/Zomboid/mods');
  });
});
