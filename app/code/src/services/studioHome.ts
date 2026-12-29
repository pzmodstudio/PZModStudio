import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { StudioPathsUI } from '../components/settings/SettingsModule';

/**
 * The Studio folder (src-tauri/src/studio_home): one folder the player chooses for everything the
 * Studio keeps of its own. Until chosen, everything stays in the usual places and works as before.
 */

export interface StudioHomeJournal {
  home: string;
  /** copying -> switched -> done */
  phase: string;
  files: number;
  bytes: number;
  left: string[];
  started_at: number;
  switched_at: number;
  finished_at: number;
}

export interface StudioHomeStatus {
  recovery?: string | null;
  mode: 'home' | 'legacy';
  home: string | null;
  source: 'beside_exe' | 'app_data' | 'none';
  home_exists: boolean;
  declined: boolean;
  fresh_start: boolean;
  waiting_for_choice: boolean;
  legacy_data: boolean;
  moving_to: string | null;
  journal: StudioHomeJournal | null;
  restart_needed: boolean;
  game_running: boolean;
  server_running: boolean;
}

export interface StudioHomeSuggestion {
  path: string;
  drive: string;
  free_bytes: number | null;
  total_bytes: number | null;
  recommended: boolean;
}

export interface StudioHomePlanItem {
  group: string;
  zomboid: string | null;
  from: string[];
  to: string;
  bytes: number;
  files: number;
  later: boolean;
}

export interface StudioHomeStay {
  what: string;
  path: string;
  why: string;
}

export interface StudioHomePlan {
  home: string;
  items: StudioHomePlanItem[];
  bytes: number;
  files: number;
  drive: string;
  free_bytes: number | null;
  total_bytes: number | null;
  problem: string | null;
  stays: StudioHomeStay[];
}

export interface StudioHomeOutcome {
  home: string;
  files: number;
  bytes: number;
  again: number;
  pointer: string;
}

export interface StudioHomePlace {
  kind: 'settings' | 'media' | 'webview' | 'zomboid' | 'data' | 'stays';
  path: string;
  drive: string;
  bytes: number;
  files: number;
  exists: boolean;
  zomboid: string | null;
  in_home: boolean;
}

export interface StudioHomeMeasure {
  ticket: number;
  files: number;
  bytes: number;
  done: boolean;
}

export const StudioHomeService = {
  onMeasure: (f: (m: StudioHomeMeasure) => void) => listen<StudioHomeMeasure>('studio-home-measure', (e) => f(e.payload)),
  status: (paths: StudioPathsUI) => invoke<StudioHomeStatus>('studio_home_status_cmd', { paths }),
  suggestions: (paths: StudioPathsUI) => invoke<StudioHomeSuggestion[]>('studio_home_suggestions_cmd', { paths }),
  plan: (paths: StudioPathsUI, chosen: string) => invoke<StudioHomePlan>('studio_home_plan_cmd', { paths, chosen }),
  move: (paths: StudioPathsUI, chosen: string) => invoke<StudioHomeOutcome>('studio_home_move_cmd', { paths, chosen }),
  cancel: () => invoke<number>('studio_home_cancel_cmd'),
  decline: () => invoke<void>('studio_home_decline_cmd'),
  places: (paths: StudioPathsUI) => invoke<StudioHomePlace[]>('studio_home_places_cmd', { paths }),
  open: (paths: StudioPathsUI, path: string) => invoke<void>('studio_home_open_cmd', { paths, path }),
  restart: () => invoke<void>('studio_home_restart_cmd'),
  adopt: (paths: StudioPathsUI) => invoke<StudioHomeAdoptReport>('studio_home_adopt_cmd', { paths }),
  adoptPick: (paths: StudioPathsUI, zomboid: string, key: string) => invoke<StudioHomeAdoption>('studio_home_adopt_pick_cmd', { paths, zomboid, key }),
};

export interface StudioHomeAdoption {
  zomboid: string;
  from: string;
  to: string;
  records: number;
}

export interface StudioHomeAdoptReport {
  adopted: StudioHomeAdoption[];
  ambiguous: { zomboid: string; candidates: { key: string; was: string }[] }[];
}

/** Opens the Studio folder's dialog from anywhere (Settings, the offer): detail = 'move' | 'welcome'. */
export const STUDIO_HOME_OPEN_EVENT = 'pzms-studio-home-open';

export type StudioHomeOffer = 'restart' | 'resume' | 'welcome' | 'offer' | null;

/**
 * What the window shows about the Studio folder, at most one thing: start again after a move, a
 * move cut short (finish or undo), the first start's question, or the one-time offer to a player
 * who already uses the Studio. Nothing once answered: then only Settings asks.
 */
export const offerFor = (s: StudioHomeStatus | null): StudioHomeOffer => {
  if (!s) return null;
  if (s.restart_needed) return 'restart';
  if (s.moving_to && s.mode === 'legacy') return 'resume';
  if (s.waiting_for_choice) return 'welcome';
  if (s.mode === 'legacy' && s.legacy_data && !s.declined) return 'offer';
  return null;
};

/** The order the groups are listed in, the app's own first. */
export const GROUP_ORDER = ['settings', 'media', 'webview', 'profiles', 'notes', 'brain', 'mods', 'servers', 'backups', 'versions', 'game-archive', 'logs', 'cache'];

export interface PlanGroup {
  group: string;
  bytes: number;
  files: number;
  later: boolean;
}

/** The plan's items summed per group (one Zomboid folder or several), in a steady order. */
export const planGroups = (plan: StudioHomePlan | null): PlanGroup[] => {
  if (!plan) return [];
  const by = new Map<string, PlanGroup>();
  for (const i of plan.items) {
    const g = by.get(i.group) ?? { group: i.group, bytes: 0, files: 0, later: i.later };
    g.bytes += i.bytes;
    g.files += i.files;
    by.set(i.group, g);
  }
  const rank = (g: string) => (GROUP_ORDER.indexOf(g) < 0 ? GROUP_ORDER.length : GROUP_ORDER.indexOf(g));
  return [...by.values()].sort((a, b) => rank(a.group) - rank(b.group) || a.group.localeCompare(b.group));
};

/** `code: words` from the backend: the code picks the sentence, the words are the detail. */
export const problemOf = (problem: string | null | undefined): { code: string; detail: string } | null => {
  if (!problem) return null;
  const m = /^([a-z_]+):\s*(.*)$/s.exec(problem);
  return m ? { code: m[1], detail: m[2] } : { code: 'other', detail: problem };
};

/** Free bytes left on the destination after the move, or null when the drive cannot say. */
export const roomAfter = (plan: StudioHomePlan | null): number | null => (plan && plan.free_bytes != null ? Math.max(0, plan.free_bytes - plan.bytes) : null);

export const newerMeasure = (prev: StudioHomeMeasure | null, next: StudioHomeMeasure): StudioHomeMeasure => (prev && prev.ticket > next.ticket ? prev : next);

export const MOVE_STEPS = ['measuring', 'preparing', 'copying', 'switching'] as const;

export const stepState = (step: string, current: string): 'done' | 'now' | 'later' => {
  const now = MOVE_STEPS.indexOf((current === 'recheck' ? 'copying' : current || 'measuring') as (typeof MOVE_STEPS)[number]);
  const at = MOVE_STEPS.indexOf(step as (typeof MOVE_STEPS)[number]);
  return at < now ? 'done' : at === now ? 'now' : 'later';
};

/** The Zomboid folders a plan touches, for "per Zomboid folder" lines. */
export const planFolders = (plan: StudioHomePlan | null): string[] => [...new Set((plan?.items ?? []).map((i) => i.zomboid).filter((z): z is string => !!z))];
