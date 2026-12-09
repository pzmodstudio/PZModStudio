import type { AppProfile, BrainOverview, BrainPeriodReport, DiskReport, ModInfo, SessionDiff } from '../../types';
import type { StarredEntry } from '../../utils/starred';

/** The Hub's numbers, shaped from what the Studio already reads. Nothing here is estimated. */

export const bytesText = (n: number | null | undefined, lang = 'en'): string => {
  if (n == null) return '';
  const fmt = (v: number, d: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
  if (n >= 1024 ** 3) return `${fmt(n / 1024 ** 3, 1)} GB`;
  if (n >= 1024 ** 2) return `${fmt(n / 1024 ** 2, 0)} MB`;
  if (n >= 1024) return `${fmt(n / 1024, 0)} KB`;
  return `${n} B`;
};

/** The player's own mods: the Studio's packages and its Link do not count. */
export const isStudioMod = (id: string) => id.startsWith('Z_PZModStudio_') || id === 'Z_StudioLink';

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
  const mine = mods.filter((m) => !isStudioMod(m.mod_id) && !m.not_installed);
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

/**
 * A calculator line: numbers, + - * / %, parentheses and a decimal point or comma. Returns null
 * for anything else, or a division by zero. No eval.
 */
export function calculate(input: string): number | null {
  const src = input.replace(/,/g, '.').replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  if (!src || !/^[\d.+\-*/%()]+$/.test(src)) return null;
  let at = 0;
  const peek = () => src[at];
  const num = (): number | null => {
    const m = /^\d*\.?\d+|^\d+\.?/.exec(src.slice(at));
    if (!m) return null;
    at += m[0].length;
    return Number(m[0]);
  };
  const factor = (): number | null => {
    if (peek() === '-') {
      at++;
      const f = factor();
      return f === null ? null : -f;
    }
    if (peek() === '(') {
      at++;
      const v = expr();
      if (v === null || peek() !== ')') return null;
      at++;
      return pct(v);
    }
    const n = num();
    return n === null ? null : pct(n);
  };
  const pct = (v: number): number => {
    if (peek() === '%') {
      at++;
      return v / 100;
    }
    return v;
  };
  const term = (): number | null => {
    let v = factor();
    while (v !== null && (peek() === '*' || peek() === '/')) {
      const op = src[at++];
      const r = factor();
      if (r === null || (op === '/' && r === 0)) return null;
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const expr = (): number | null => {
    let v = term();
    while (v !== null && (peek() === '+' || peek() === '-')) {
      const op = src[at++];
      const r = term();
      if (r === null) return null;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  const out = expr();
  return out === null || at !== src.length || !Number.isFinite(out) ? null : Math.round(out * 1e10) / 1e10;
}
