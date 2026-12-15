import type { DiskReport } from '../../types';

/** The disk at a glance, from one measurement (disk_report). Nothing here is estimated. */

export interface DiskPlace {
  /** Its name's key under `disk.folder`. */
  key: string;
  path: string;
  bytes: number;
  disk: string;
  /** Free space on its drive; null when that drive was not measured. */
  free: number | null;
}

export interface DiskTotals {
  workshopBytes: number;
  localBytes: number;
  uploadBytes: number;
  modsBytes: number;
  /** The Studio's own places that are on disk, biggest first. */
  places: DiskPlace[];
}

/** The Studio's places the Hub names, by folder kind. */
const STUDIO_PLACES: [string, string][] = [
  ['PZModStudio_Versions', 'versions'],
  ['PZModStudio_Backups', 'listBackups'],
  ['PZModStudio_SaveBackups', 'saveBackups'],
  ['second', 'second'],
  ['PZModStudio_GameArchive', 'gameArchive'],
];

export function diskTotals(report: DiskReport): DiskTotals {
  const sum = (kinds: string[]) => report.units.filter((u) => kinds.includes(u.kind)).reduce((n, u) => n + u.bytes, 0);
  const freeOn = (disk: string) => report.disks.find((d) => d.name.toLowerCase() === disk.toLowerCase())?.free_bytes ?? null;
  const places: DiskPlace[] = [];
  for (const [kind, key] of STUDIO_PLACES) {
    const f = report.folders.find((x) => x.kind === kind);
    if (f) places.push({ key, path: f.path, bytes: f.bytes, disk: f.disk ?? '', free: f.disk ? freeOn(f.disk) : null });
  }
  places.sort((a, b) => b.bytes - a.bytes);
  return { workshopBytes: sum(['workshop', 'leftover']), localBytes: sum(['local']), uploadBytes: sum(['upload']), modsBytes: report.mods_bytes, places };
}

export interface ProfileDisk {
  /** The folders holding a mod it has on, and the room they take. */
  folders: number;
  bytes: number;
}

/**
 * What one profile's mods take, by its name as the report records it: the folders holding a mod
 * it has on (a Workshop item counts once, whatever number of its mods are on).
 */
export function profileDisk(report: DiskReport, profileName: string): ProfileDisk {
  const mine = report.units.filter((u) => u.used_by.profiles.includes(profileName));
  return { folders: mine.length, bytes: mine.reduce((n, u) => n + u.bytes, 0) };
}
