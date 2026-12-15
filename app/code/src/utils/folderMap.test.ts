import { describe, expect, it } from 'vitest';
import { folderMap } from './folderMap';
import { bridgeState, type BridgeStatus } from '../services/zomboidBridge';
import type { DiskReport, KeptVersionsSummary } from '../types';
import type { StudioHomePlace } from '../services/studioHome';

const bridge = (over: Partial<BridgeStatus> = {}): BridgeStatus => ({
  zomboid: 'C:\\Users\\p\\Zomboid',
  real: 'D:\\PZ\\game\\Zomboid',
  is_link: true,
  target: 'D:\\PZ\\game\\Zomboid',
  journal: { from: 'C:\\Users\\p\\Zomboid', to: 'D:\\PZ\\game\\Zomboid', phase: 'done', copy: true, back: false, started_at: 1 },
  game_running: false,
  studio_home: 'D:\\PZ',
  mods_links: [{ path: 'C:\\Users\\p\\Zomboid\\mods\\MyMod', target: 'D:\\repos\\MyMod' }],
  ...over,
});

const place = (kind: StudioHomePlace['kind'], path: string, bytes: number): StudioHomePlace => ({ kind, path, bytes, drive: 'D:', files: 1, exists: true, zomboid: null, in_home: true });

const disk = { folders: [
  { name: 'mods', kind: 'mods', path: '', bytes: 100, disk: 'D:' },
  { name: 'Saves', kind: 'saves', path: '', bytes: 50, disk: 'D:' },
  { name: 'Logs', kind: 'Logs', path: '', bytes: 5, disk: 'D:' },
  { name: 'workshop', kind: 'workshop', path: '', bytes: 900, disk: 'C:' },
  { name: 'game', kind: 'game', path: '', bytes: 4000, disk: 'C:' },
] } as unknown as DiskReport;

describe('folderMap', () => {
  it('draws the Studio parts, the bridged game folder with its links, the Workshop and kept versions', () => {
    const kept = { folder: 'D:\\PZ\\versions', status: { bytes: 7 } } as unknown as KeptVersionsSummary;
    const nodes = folderMap({ studioHome: 'D:\\PZ', places: [place('settings', 'D:\\PZ\\settings', 3), place('stays', 'C:\\Users\\p\\Zomboid', 2)], bridge: bridge(), disk, kept, workshopDir: 'C:\\Steam\\workshop' });
    expect(nodes.map((n) => n.key)).toEqual(['studio', 'zomboid', 'workshop', 'kept']);
    expect(nodes[0]).toMatchObject({ path: 'D:\\PZ', bytes: 3, who: 'studio', loads: false });
    const z = nodes[1];
    expect(z).toMatchObject({ bridge: true, link: 'D:\\PZ\\game\\Zomboid', bytes: 155, loads: true });
    const mods = z.children.find((c) => c.key === 'mods')!;
    expect(mods.path).toBe('C:\\Users\\p\\Zomboid\\mods');
    expect(mods.children[0]).toMatchObject({ label: 'MyMod', link: 'D:\\repos\\MyMod' });
    expect(z.children.some((c) => c.key.startsWith('stays:'))).toBe(true);
    expect(nodes[2]).toMatchObject({ bytes: 900, who: 'steam' });
    expect(nodes[3]).toMatchObject({ bytes: 7, loads: false });
  });

  it('says not measured before the disk measure, and Standard has no Studio folder', () => {
    const nodes = folderMap({ studioHome: null, places: [], bridge: bridge({ is_link: false, target: null, journal: null }), disk: null, kept: null, workshopDir: '' });
    expect(nodes[0].path).toBeNull();
    expect(nodes[1]).toMatchObject({ bytes: null, bridge: false, link: null });
    expect(nodes.map((n) => n.key)).toEqual(['studio', 'zomboid']);
  });
});

describe('bridgeState', () => {
  it('tells ours, foreign, unfinished and none apart', () => {
    expect(bridgeState(null)).toBeNull();
    expect(bridgeState(bridge())).toBe('ours');
    expect(bridgeState(bridge({ journal: null }))).toBe('foreign');
    expect(bridgeState(bridge({ journal: { ...bridge().journal!, phase: 'copied' } }))).toBe('unfinished');
    expect(bridgeState(bridge({ is_link: false, journal: null }))).toBe('none');
  });
});
