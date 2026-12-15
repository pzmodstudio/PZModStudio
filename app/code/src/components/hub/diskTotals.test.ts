import { describe, expect, it } from 'vitest';
import type { DiskReport, DiskUnit } from '../../types';
import { diskTotals, profileDisk } from './diskTotals';

const unit = (kind: DiskUnit['kind'], bytes: number, profiles: string[] = []): DiskUnit => ({
  kind,
  workshop_id: null,
  folder: `${kind}-${bytes}`,
  name: kind,
  mod_ids: ['A'],
  bytes,
  files: 1,
  used_by: { profiles, profiles_off: [], saves: [], servers: [], active: false },
  unused: false,
  idle: false,
});

const report: DiskReport = {
  units: [unit('workshop', 500, ['Main']), unit('leftover', 50), unit('local', 200, ['Main', 'Test']), unit('upload', 30)],
  folders: [
    { name: 'PZModStudio_Versions', kind: 'PZModStudio_Versions', path: 'E:/V', bytes: 900, disk: 'E:' },
    { name: 'Zomboid2', kind: 'second', path: 'C:/Users/x/Zomboid2', bytes: 300, disk: 'C:' },
    { name: 'PZModStudio_Cache', kind: 'PZModStudio_Cache', path: 'D:/Z/PZModStudio_Cache', bytes: 99, disk: 'D:' },
  ],
  mods_bytes: 780,
  unused_bytes: 50,
  unused_count: 1,
  idle_bytes: 0,
  idle_count: 0,
  free_bytes: null,
  total_bytes: null,
  disks: [{ name: 'C:', free_bytes: 1000, total_bytes: 5000, holds: ['second'] }],
};

describe('disk totals', () => {
  it('splits the mods by where they live and lists the Studio places with their drive', () => {
    const d = diskTotals(report);
    expect(d).toMatchObject({ workshopBytes: 550, localBytes: 200, uploadBytes: 30, modsBytes: 780 });
    expect(d.places.map((p) => [p.key, p.bytes, p.free])).toEqual([
      ['versions', 900, null],
      ['second', 300, 1000],
    ]);
  });

  it('counts a profile only the folders of mods it has on', () => {
    expect(profileDisk(report, 'Main')).toEqual({ folders: 2, bytes: 700 });
    expect(profileDisk(report, 'Test')).toEqual({ folders: 1, bytes: 200 });
    expect(profileDisk(report, 'None')).toEqual({ folders: 0, bytes: 0 });
  });
});
