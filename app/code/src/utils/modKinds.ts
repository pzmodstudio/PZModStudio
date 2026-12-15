import type { DiskReport, KeptVersionsSummary } from '../types';
import { isStudioMod } from './studioMods';

export type ModKind = 'workshop' | 'modsFolder' | 'linked' | 'studio' | 'copy' | 'kept';

export const MOD_KINDS: ModKind[] = ['workshop', 'modsFolder', 'linked', 'studio', 'copy', 'kept'];

export interface ModKindEntry {
  name: string;
  folder: string;
  target: string | null;
  bytes: number;
}

export interface ModKindRow {
  kind: ModKind;
  count: number;
  bytes: number;
  loads: boolean;
  place: string;
  entries: ModKindEntry[];
}

const join = (base: string, tail: string) => (base ? `${base.replace(/[\\/]+$/, '')}/${tail}` : tail);

export function modKinds(report: DiskReport | null, kept: KeptVersionsSummary | null, workshopDir: string, zomboidDir: string): ModKindRow[] {
  const rows = new Map<ModKind, ModKindRow>();
  const modsDir = join(zomboidDir, 'mods');
  const place: Record<ModKind, string> = { workshop: workshopDir, modsFolder: modsDir, linked: modsDir, studio: modsDir, copy: modsDir, kept: kept?.folder ?? '' };
  for (const kind of MOD_KINDS) rows.set(kind, { kind, count: 0, bytes: 0, loads: kind !== 'kept', place: place[kind], entries: [] });
  const units = report?.units ?? [];
  const workshopIds = new Set(units.filter((u) => u.kind === 'workshop').flatMap((u) => u.mod_ids));
  const add = (kind: ModKind, entry: ModKindEntry) => {
    const row = rows.get(kind)!;
    row.count += 1;
    row.bytes += entry.bytes;
    row.entries.push(entry);
  };
  for (const u of units) {
    const entry = { name: u.name, folder: u.folder, target: u.link_target ?? null, bytes: u.bytes };
    if (u.kind === 'workshop') add('workshop', entry);
    else if (u.kind === 'upload' || u.link_target) add('linked', entry);
    else if (u.kind !== 'local') continue;
    else if (u.mod_ids.some(isStudioMod)) add('studio', entry);
    else if (u.mod_ids.some((id) => workshopIds.has(id))) add('copy', entry);
    else add('modsFolder', entry);
  }
  const status = kept?.status;
  if (status) {
    const row = rows.get('kept')!;
    row.count = status.versions;
    row.bytes = status.bytes;
  }
  for (const row of rows.values()) row.entries.sort((a, b) => b.bytes - a.bytes);
  return MOD_KINDS.map((k) => rows.get(k)!);
}
