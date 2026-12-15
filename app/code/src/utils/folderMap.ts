import type { DiskReport, KeptVersionsSummary } from '../types';
import type { StudioHomePlace } from '../services/studioHome';
import type { BridgeStatus } from '../services/zomboidBridge';

export type MapWho = 'studio' | 'game' | 'steam' | 'you';

export interface MapNode {
  key: string;
  label: string;
  path: string | null;
  bytes: number | null;
  who: MapWho;
  loads: boolean;
  link: string | null;
  bridge: boolean;
  children: MapNode[];
}

export interface FolderMapInput {
  studioHome: string | null;
  places: StudioHomePlace[];
  bridge: BridgeStatus | null;
  disk: DiskReport | null;
  kept: KeptVersionsSummary | null;
  workshopDir: string;
}

const node = (key: string, label: string, path: string | null, bytes: number | null, who: MapWho, loads: boolean, children: MapNode[] = []): MapNode => ({ key, label, path, bytes, who, loads, link: null, bridge: false, children });

const tail = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? p;

const join = (base: string, name: string) => `${base.replace(/[\\/]+$/, '')}${base.includes('\\') ? '\\' : '/'}${name}`;

const folderBytes = (disk: DiskReport | null, kinds: (k: string) => boolean): number | null => (disk ? disk.folders.filter((f) => kinds(f.kind)).reduce((n, f) => n + f.bytes, 0) : null);

export function folderMap(input: FolderMapInput): MapNode[] {
  const { studioHome, places, bridge, disk, kept, workshopDir } = input;
  const parts = places.filter((p) => p.kind !== 'stays');
  const studioBytes = parts.reduce((n, p) => n + p.bytes, 0);
  const studio = node(
    'studio',
    'folderMap.node.studio',
    studioHome,
    studioBytes,
    'studio',
    false,
    parts.map((p) => node(`studio:${p.kind}:${p.path}`, `studioHome.place_${p.kind}`, p.path, p.bytes, 'studio', false)),
  );
  const out: MapNode[] = [studio];
  const z = bridge?.zomboid ?? null;
  if (z) {
    const mods = node('mods', 'folderMap.node.mods', join(z, 'mods'), folderBytes(disk, (k) => k === 'mods'), 'you', true);
    mods.children = (bridge?.mods_links ?? []).map((l) => ({ ...node(`link:${l.path}`, tail(l.path), l.path, null, 'you', true), link: l.target }));
    const saves = node('saves', 'folderMap.node.saves', join(z, 'Saves'), folderBytes(disk, (k) => k === 'saves'), 'game', true);
    const stays = places.filter((p) => p.kind === 'stays').map((p) => node(`stays:${p.path}`, 'studioHome.place_stays', p.path, p.bytes, 'studio', false));
    const zomboid = node('zomboid', 'folderMap.node.zomboid', z, folderBytes(disk, (k) => k !== 'game' && k !== 'workshop'), 'game', true, [mods, saves, ...stays]);
    zomboid.bridge = !!bridge?.is_link;
    zomboid.link = bridge?.is_link ? bridge.target : null;
    out.push(zomboid);
  }
  if (workshopDir) out.push(node('workshop', 'folderMap.node.workshop', workshopDir, folderBytes(disk, (k) => k === 'workshop'), 'steam', true));
  if (kept) out.push(node('kept', 'folderMap.node.kept', kept.folder || null, kept.status?.bytes ?? 0, 'studio', false));
  return out;
}
