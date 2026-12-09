import type { HealthIssue, ModInfo } from '../types';
import { issueStateOf } from './issueState';

/**
 * One mod as every list of mods shows it (a profile's window, a collection, a save, a server,
 * Diagnostics, the Hub, the update cycle): its picture, name, state and small badges. Pure: the
 * component (`components/mods/ModItem.tsx`) draws what this says.
 */

/** on / off in the list it is shown for; warning: something to fix; missing: not on this PC. */
export type ModItemState = 'on' | 'off' | 'warning' | 'missing';
export type ModBadge = 'java' | 'map' | 'library' | 'favorite';
export const BADGE_ORDER: ModBadge[] = ['favorite', 'java', 'map', 'library'];

export interface ModItemInput {
  /** The mod id (a leading `\` as servers write it is dropped), or a Workshop id for an item not installed. */
  id: string;
  /** Used when the mod is not on this PC. */
  name?: string;
  /** The installed mod, when there is one. */
  mod?: ModInfo | null;
  /** On in the list it is shown for; defaults to the mod's own state. */
  on?: boolean;
  /** Diagnostics' findings about this mod. */
  issues?: HealthIssue[];
  favorite?: boolean;
  /** Its Java is known by the caller (else read from the findings). */
  java?: boolean;
  workshopId?: string | null;
  /** A picture the caller already has (a Workshop preview URL). */
  preview?: string | null;
}

export interface ModItemShape {
  key: string;
  id: string;
  name: string;
  state: ModItemState;
  /** On in the list it is shown for (a warning can be either). */
  on: boolean;
  badges: ModBadge[];
  installed: boolean;
  workshopId: string | null;
  /** Its poster on disk (`poster_url` of mod.info), read through the backend. */
  posterFile: string | null;
  preview: string | null;
  /** The finding that made it a warning, for its tip. */
  warning: HealthIssue | null;
}

export const bareId = (id: string) => id.replace(/^\\/, '');
/** A real Workshop id: local mods carry none, or the placeholder 9999999999. */
const realWorkshop = (id?: string | null) => (id && id !== '0' && id !== '9999999999' ? id : null);
/** Findings only a mod that ships Java gets. */
const JAVA_CODE = /^(java_|zb_)/;

export const shapeModItem = (input: ModItemInput): ModItemShape => {
  const id = bareId(input.id);
  const mod = input.mod ?? null;
  const installed = !!mod && !mod.not_installed;
  const issues = input.issues ?? [];
  const warning = issues.find((i) => issueStateOf(i) === 'act' || issueStateOf(i) === 'recommended') ?? null;
  const on = input.on ?? mod?.enabled ?? false;
  const state: ModItemState = !installed ? 'missing' : warning ? 'warning' : on ? 'on' : 'off';
  const has: Record<ModBadge, boolean> = {
    favorite: !!input.favorite,
    java: !!input.java || issues.some((i) => JAVA_CODE.test(i.code)),
    map: !!mod?.is_map_mod,
    library: !!mod?.is_library,
  };
  return {
    key: id,
    id,
    name: mod?.name || input.name || id,
    state,
    on: installed && on,
    badges: BADGE_ORDER.filter((b) => has[b]),
    installed,
    workshopId: realWorkshop(mod?.workshop_id ?? input.workshopId),
    posterFile: installed ? mod?.poster_url || null : null,
    preview: input.preview ?? null,
    warning,
  };
};

// ---- density, remembered per kind of list ----

export type ModListKind = 'profile' | 'collection' | 'save' | 'server' | 'join' | 'diagnostics' | 'hub' | 'cycle';
export type ModItemDensity = 'compact' | 'big';
export const DENSITY_KEY = 'pz_mod_item_density';
/** Where a picture says most (a collection to pick from) the bigger rows come first. */
const DEFAULT_DENSITY: Record<ModListKind, ModItemDensity> = {
  profile: 'compact',
  collection: 'big',
  save: 'compact',
  server: 'compact',
  join: 'compact',
  diagnostics: 'compact',
  hub: 'compact',
  cycle: 'compact',
};
export const ROW_HEIGHT: Record<ModItemDensity, number> = { compact: 34, big: 58 };

export type Densities = Partial<Record<ModListKind, ModItemDensity>>;

export const parseDensities = (raw: string | null): Densities => {
  let v: unknown;
  try {
    v = raw ? JSON.parse(raw) : null;
  } catch {
    v = null;
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Densities = {};
  for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
    if (k in DEFAULT_DENSITY && (d === 'compact' || d === 'big')) out[k as ModListKind] = d;
  }
  return out;
};

export const densityOf = (s: Densities, kind: ModListKind): ModItemDensity => s[kind] ?? DEFAULT_DENSITY[kind];

/** Kept only when it differs from the kind's default, so a default change reaches everyone. */
export const setDensity = (s: Densities, kind: ModListKind, d: ModItemDensity): Densities => {
  const next = { ...s };
  if (d === DEFAULT_DENSITY[kind]) delete next[kind];
  else next[kind] = d;
  return next;
};

// ---- virtual window: only the rows in view (and a few around) are drawn ----

/** Lists longer than this draw only what is in view. */
export const VIRTUAL_FROM = 60;

export interface RowWindow {
  start: number;
  end: number;
  padTop: number;
  padBottom: number;
}

export const rowWindow = (scrollTop: number, viewHeight: number, rowHeight: number, count: number, overscan = 8): RowWindow => {
  if (count <= 0) return { start: 0, end: 0, padTop: 0, padBottom: 0 };
  const first = Math.floor(Math.max(0, scrollTop) / rowHeight);
  const start = Math.max(0, Math.min(count - 1, first) - overscan);
  const end = Math.min(count, first + Math.ceil(Math.max(viewHeight, rowHeight) / rowHeight) + overscan);
  return { start, end, padTop: start * rowHeight, padBottom: (count - end) * rowHeight };
};

/** The keys that appear more than once in a list: only those rows add their place to their key. */
export const repeatedKeys = (list: { key: string }[]): Set<string> => {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const s of list) (seen.has(s.key) ? twice : seen).add(s.key);
  return twice;
};
