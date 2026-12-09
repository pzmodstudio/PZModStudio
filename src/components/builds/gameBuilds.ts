import type { TFunction } from 'i18next';

/** Stable and pre-release side by side: what the backend says (game_builds) and how it is shown. */

export interface SteamInstallState {
  chosen_branch: string;
  mounted_branch: string;
  build_id: string | null;
  target_build_id: string | null;
  state_flags: number;
  bytes_to_download: number | null;
  bytes_downloaded: number | null;
  updating: boolean;
  ready: boolean;
}

export interface SteamBranch {
  name: string;
  build_id: string;
  time_updated: number;
  description: string;
}

export interface BuildChoice {
  key: string;
  kind: 'steam' | 'frozen' | 'steamcmd';
  version: string | null;
  branch: string;
  build_id: string | null;
  dir: string;
  data: 'normal' | 'prerelease';
  data_dir: string;
  problem: string | null;
}

export interface FrozenView {
  dir: string;
  version: string;
  build_id: string | null;
  branch: string;
  frozen_at: number;
  total_bytes: number;
  linked_bytes: number;
  behind_build: string | null;
  behind_version: string | null;
}

export interface FreezeProgress {
  running: boolean;
  phase: string;
  files_done: number;
  files_total: number;
  bytes_done: number;
  bytes_total: number;
  current: string;
  error: string | null;
  dest: string;
  version: string;
  link_fallbacks: number;
}

export interface LaunchCheck {
  key: string;
  expected_dir: string;
  data_dir: string;
  started_at: number;
  state: 'waiting' | 'ok' | 'wrong' | 'no_log';
  seen: string | null;
}

export interface GameBuildsView {
  game_dir: string;
  installed_version: string | null;
  steam: SteamInstallState | null;
  branches: SteamBranch[];
  branches_source: string;
  stable_version: string | null;
  pre_release_version: string | null;
  pre_release_active: boolean;
  frozen: FrozenView[];
  steamcmd_builds: { dir: string; version: string | null; state: SteamInstallState | null }[];
  choices: BuildChoice[];
  prerelease_dir: string;
  prerelease_default: string;
  prerelease_ready: boolean;
  freeze_root: string;
  freeze: FreezeProgress | null;
  game_running: boolean;
  steamcmd: string | null;
  steam_exe: boolean;
  ready_from: string | null;
  ready_to: string | null;
  last_launch: LaunchCheck | null;
  /** Steam's install is on the pre-release and holds files Steam does not ship. */
  steam_foreign: string[];
}

export interface FreezePlanView {
  dest: string;
  default_dest: string;
  version: string | null;
  branch: string;
  build_id: string | null;
  file_count: number;
  total_bytes: number;
  copy_bytes: number;
  same_volume: boolean;
  free_bytes: number | null;
  has_steam_appid: boolean;
  skipped_links: string[];
  problem: string | null;
}

export interface CarryItem {
  mod_id: string;
  folder: string;
  action: 'link' | 'copy' | 'kept' | 'skip_compat';
  bytes: number;
}

export interface DataDirPlan {
  dir: string;
  default_dir: string;
  exists: boolean;
  prepared: boolean;
  size_now: number;
  free_bytes: number | null;
  mods: string[];
  left_out: string[];
  carry: CarryItem[];
  copy_bytes: number;
  problem: string | null;
  /** The next best place when `dir` is refused for holding other files. */
  instead?: string | null;
}

export type ReadyStatus = 'ships_folder' | 'blocked' | 'taken_down' | 'same' | 'unknown';

export interface ModReadiness {
  mod_id: string;
  name: string;
  status: ReadyStatus;
  folder: string | null;
  version_min: string | null;
  version_max: string | null;
  takes_down: string[];
  by: string | null;
  reason: string | null;
}

export interface Readiness {
  from: string;
  to: string;
  mods: ModReadiness[];
  ships_folder: number;
  blocked: number;
  taken_down: number;
  same: number;
  unknown: number;
  loads: string[];
}

/** "9.6 GB", "120 MB", "0 MB". */
export const size = (bytes: number | null | undefined): string => {
  const b = bytes ?? 0;
  if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.round(b / 1024 ** 2)} MB`;
};

/** The code before the colon of a backend answer ("data_missing: ..."), or ''. */
export const problemCode = (problem: string | null | undefined): string => {
  const m = (problem ?? '').match(/^([a-z_]+):/);
  return m ? m[1] : '';
};

/** A backend problem in the player's language when its code is known, else its own words. */
export const problemText = (problem: string, t: TFunction): string => {
  const code = problemCode(problem);
  const key = `builds.problem.${code}`;
  const said = code ? t(key) : key;
  return said !== key ? said : problem.replace(/^[a-z_]+:\s*/, '');
};

export const isStable = (branch: string) => branch === 'public' || branch === 'stable';

/** Stable, the pre-release (`pre`: the backend said so, or the name says it), or another Steam
 *  branch (legacy41, a pinned build), which is named by its branch. */
export const branchKind = (branch: string, pre = false): 'stable' | 'pre' | 'other' =>
  isStable(branch) ? 'stable' : pre || /pre-?release|unstable/i.test(branch) ? 'pre' : 'other';

/** "Stable (Steam)", "Pre-release 42.23 (Steam)", "Stable (frozen 42.22.2)", "legacy41 41.78.16 (Steam)". */
export const choiceLabel = (c: BuildChoice, t: TFunction): string => {
  const which = branchKind(c.branch, c.data === 'prerelease');
  const o = { version: c.version ?? '', branch: c.branch };
  if (c.kind === 'frozen') return t(`builds.choice.frozen.${which}`, o);
  if (c.kind === 'steamcmd') return t(`builds.choice.steamcmd.${which}`, o);
  return t(`builds.choice.steam.${which}`, o);
};

/** The selector shows once there is something to choose, or Steam is off stable. */
export const selectorShown = (v: GameBuildsView | null): boolean =>
  !!v && (v.choices.length > 1 || v.choices.some((c) => c.data === 'prerelease'));

/** The build Play starts: the one saved when it is still there, else Steam's install. */
export const pickChoice = (v: GameBuildsView | null, saved: string | null): BuildChoice | null => {
  if (!v || v.choices.length === 0) return null;
  return v.choices.find((c) => c.key === saved) ?? v.choices.find((c) => c.kind === 'steam') ?? v.choices[0];
};

/** Steam's install on stable with the Zomboid folder is the plain launch; anything else goes through game_builds. */
export const needsBuildRoute = (c: BuildChoice | null): boolean => !!c && !(c.kind === 'steam' && c.data === 'normal');

/** Copy everything, or share Steam's unchanged files (hardlinks). The full copy is best when it fits. */
export const freezeOptions = (p: FreezePlanView) => {
  const spare = 1024 ** 3;
  const free = p.free_bytes;
  const fitsFull = free == null || free >= p.total_bytes + spare;
  const linked = p.same_volume ? p.copy_bytes : null;
  const fitsLinked = linked != null && (free == null || free >= linked + spare);
  const recommended: 'full' | 'linked' | null = fitsFull ? 'full' : fitsLinked ? 'linked' : null;
  return { full: p.total_bytes, linked, fitsFull, fitsLinked, recommended };
};

/** Where Steam's switch is: not chosen yet, downloading (percent when Steam says), or done. */
export const switchStage = (s: SteamInstallState | null, wanted: string): { stage: 'not_chosen' | 'downloading' | 'done'; percent: number | null } => {
  if (!s || s.chosen_branch !== wanted) return { stage: 'not_chosen', percent: null };
  if (s.ready && s.mounted_branch === wanted) return { stage: 'done', percent: 100 };
  const pct = s.bytes_to_download ? Math.min(99, Math.floor(((s.bytes_downloaded ?? 0) / s.bytes_to_download) * 100)) : null;
  return { stage: 'downloading', percent: pct };
};

/** The pre-release branch's name as Steam lists it ("pre-release" today). */
export const preReleaseBranch = (branches: SteamBranch[]): string | null => {
  const says = (s: string) => /pre-?release|unstable/i.test(s);
  return branches.find((b) => b.name !== 'public' && (says(b.name) || says(b.description)))?.name ?? null;
};

const ORDER: ReadyStatus[] = ['blocked', 'taken_down', 'ships_folder', 'unknown', 'same'];

/** The report's mods grouped, what needs a look first. */
export const readinessGroups = (r: Readiness) =>
  ORDER.map((status) => ({ status, mods: r.mods.filter((m) => m.status === status) })).filter((g) => g.mods.length > 0);

/** The dedicated server's branch list: Steam's names, the one set now even when Steam dropped it. */
export const branchOptions = (branches: SteamBranch[], current: string): { name: string; known: boolean }[] => {
  const names = branches.length ? branches.map((b) => b.name) : ['public'];
  const out = names.includes('public') ? names : ['public', ...names];
  const list = out.map((name) => ({ name, known: true }));
  if (current && !out.includes(current)) list.push({ name: current, known: branches.length === 0 });
  return list;
};

export const OPEN_EVENT = 'pz:game-builds';
export const LAUNCHED_EVENT = 'pz:game-build-launched';
export const SAVED_KEY = 'pz_launch_build';

/** Opens the builds window at a section (freeze, switch, data, ready, steamcmd). */
/**
 * The part of the builds window to bring into view now: the one asked for, once per opening
 * (`opened` counts openings, `shownAt` is the opening it was last shown for) and only once there is
 * something to show. Never again on a later read of the builds, so progress updates leave the
 * player's scroll where it is.
 */
export const partToShow = (section: string | null, hasView: boolean, opened: number, shownAt: number): string | null =>
  section && hasView && opened !== shownAt ? section : null;

export const openGameBuilds = (section?: string) => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: section ?? '' }));
