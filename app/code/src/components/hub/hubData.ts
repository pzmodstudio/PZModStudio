import type { AppProfile, BrainOverview, BrainPeriodReport, DiskReport, ModInfo, SessionDiff } from '../../types';
import type { StarredEntry } from '../../utils/starred';

/** The Hub's numbers, shaped from what the Studio already reads. Nothing here is estimated. */

export type SegmentKey = 'inUse' | 'idle' | 'unused' | 'versions';
export interface Collection {
  onDisk: number;
  /** On in the active profile; null without one. */
  active: number | null;
  /** Measured sizes; null until the disk was measured. */
  modsBytes: number | null;
  versionsBytes: number | null;
  segments: { key: SegmentKey; bytes: number }[];
  /** What nothing plays with: in no profile, save, server or the game's list (unused), or only kept off (idle). */
  freeable: { bytes: number; count: number } | null;
}

const VERSIONS_FOLDER = 'PZModStudio_Versions';

export function collectionOf(report: DiskReport | null, mods: ModInfo[], hasProfile: boolean): Collection {
  // Every installed mod counts, the Studio's own too (they are mods like any other).
  const mine = mods.filter((m) => !m.not_installed);
  const active = hasProfile ? mine.filter((m) => m.enabled).length : null;
  if (!report) return { onDisk: mine.length, active, modsBytes: null, versionsBytes: null, segments: [], freeable: null };
  const versionsBytes = report.folders.find((f) => f.kind === VERSIONS_FOLDER || f.name === VERSIONS_FOLDER)?.bytes ?? 0;
  const inUse = Math.max(0, report.mods_bytes - report.unused_bytes - report.idle_bytes);
  const segments = (
    [
      { key: 'inUse', bytes: inUse },
      { key: 'idle', bytes: report.idle_bytes },
      { key: 'unused', bytes: report.unused_bytes },
      { key: 'versions', bytes: versionsBytes },
    ] as { key: SegmentKey; bytes: number }[]
  ).filter((s) => s.bytes > 0);
  return {
    onDisk: mine.length,
    active,
    modsBytes: report.mods_bytes,
    versionsBytes,
    segments,
    freeable: { bytes: report.unused_bytes + report.idle_bytes, count: report.unused_count + report.idle_count },
  };
}

/** The folders the Folders card lists, with the key of their name under `disk.folder`. */
const MAIN_FOLDERS: [string, string][] = [
  ['game', 'game'],
  ['workshop', 'workshop'],
  ['mods', 'mods'],
  ['saves', 'saves'],
  [VERSIONS_FOLDER, 'versions'],
];

export interface FolderRow {
  key: string;
  path: string | null;
  bytes: number;
}

export function folderRows(report: DiskReport): FolderRow[] {
  const rows: FolderRow[] = [];
  for (const [kind, key] of MAIN_FOLDERS) {
    const f = report.folders.find((x) => x.kind === kind);
    if (f) rows.push({ key, path: f.path, bytes: f.bytes });
  }
  const studio = report.folders.filter((f) => f.kind !== VERSIONS_FOLDER && (f.kind.startsWith('PZModStudio_') || f.kind === 'Logs'));
  const bytes = studio.reduce((n, f) => n + f.bytes, 0);
  if (bytes > 0) rows.push({ key: 'studio', path: null, bytes });
  return rows;
}

/** The newest session each profile was played in, from the saves' session records (unix s). */
export function lastPlayedByProfile(diffs: Record<string, SessionDiff>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of Object.values(diffs)) {
    if (d.profile && d.at > (out[d.profile] ?? 0)) out[d.profile] = d.at;
  }
  return out;
}

export interface ProfileRow {
  id: string;
  name: string;
  active: boolean;
  lastPlayed: number | null;
}

/** The active profile first, then the most recently played; never played last, by name. */
export function profileRows(profiles: AppProfile[], activeId: string | null, last: Record<string, number>): ProfileRow[] {
  return profiles
    .map((p) => ({ id: p.id, name: p.name, active: p.id === activeId, lastPlayed: last[p.id] ?? null }))
    .sort((a, b) => Number(b.active) - Number(a.active) || (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0) || a.name.localeCompare(b.name));
}

export interface WeekCycle {
  sessions: number;
  servers: number;
  minutes: number;
  wentBadly: number;
  crashes: number;
  newErrors: number;
  learned: number;
  fixes: number;
  worked: number;
  notWorked: number;
  waiting: number;
}

/** The week in numbers: what was played, what the Studio saw and learned, the fixes and how they went. */
export function weekCycle(period: BrainPeriodReport, overview: BrainOverview | null, since: number): WeekCycle {
  const v = (verdict: string) => period.fixes.filter((f) => f.verdict === verdict).length;
  return {
    sessions: period.sessions,
    servers: period.servers,
    minutes: period.minutes,
    wentBadly: period.went_badly,
    crashes: period.crashes,
    newErrors: period.new_errors.length,
    learned: overview ? overview.summary.issues.filter((i) => i.first_seen >= since).length : 0,
    fixes: period.fixes.length,
    worked: v('worked'),
    notWorked: v('not_worked'),
    waiting: v('waiting'),
  };
}

export const hoursText = (minutes: number): string => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;

export type CardKind = 'map' | 'library' | 'vehicle' | 'mod';
export interface FavoriteCard {
  key: string;
  modId: string;
  name: string;
  abbr: string;
  kind: CardKind;
  on: boolean;
}

/** Up to three letters from a mod's name: its words' initials, or the start of a single word. */
export const abbr = (name: string): string => {
  const words = name.replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase();
};

const kindOf = (m: ModInfo | undefined): CardKind =>
  !m ? 'mod' : m.is_map_mod || m.category === 'map' ? 'map' : m.is_library ? 'library' : m.category === 'vehicle' ? 'vehicle' : 'mod';

/** The active profile's starred mods (on or off in it), as cards: those on first. */
export function favoriteCards(entries: StarredEntry[], mods: ModInfo[]): FavoriteCard[] {
  return entries
    .filter((e) => e.modId && (e.state === 'on' || e.state === 'off'))
    .map((e) => ({ key: e.key, modId: e.modId!, name: e.name, abbr: abbr(e.name), kind: kindOf(mods.find((m) => m.mod_id === e.modId)), on: e.state === 'on' }))
    .sort((a, b) => Number(b.on) - Number(a.on));
}

/** Whether a card can show its face: without a profile the ones about a profile stay face down. */
export const cardLocked = (needsProfile: boolean, hasProfile: boolean): boolean => needsProfile && !hasProfile;

/** The days of a month as weeks (null where the week has no day of it). `weekStart` 0 = Sunday, 1 = Monday. */
export function monthGrid(year: number, month: number, weekStart: 0 | 1 = 1): (number | null)[][] {
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const lead = (first - weekStart + 7) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
