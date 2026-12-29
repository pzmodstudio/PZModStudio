/**
 * The Performance tab's data (performance_view_cmd, the MCP tool `performance`) and the choices
 * of what to say, kept apart from the screen so they can be tested: which words a profile's line
 * takes, how a slow-down and what changed then are told, which button (if any) a suggestion has.
 */

export interface PerfTopMod {
  mod_id: string | null;
  name: string;
  ms_per_s: number;
}

export interface PerfMeasurement {
  session: number;
  ended: number;
  build: string;
  profile_id: string | null;
  profile_name: string | null;
  mods_on: number;
  mods: string[];
  vanilla: boolean;
  folder: string;
  load_menu_secs: number | null;
  load_game_secs: number | null;
  fps_median: number;
  fps_low: number;
  frame_p95_ms: number | null;
  interval_p95_upper_ms?: number | null;
  metric_version?: number;
  source?: string;
  mode?: string;
  gap_ms?: number;
  worst_ms: number | null;
  heap_peak_mb: number | null;
  ram_peak_mb: number | null;
  ram_max_mb: number | null;
  minutes: number;
  profiler: boolean;
  top_mods: PerfTopMod[];
}

export interface PerfCompare {
  verdict: 'close' | 'slower' | 'much_slower';
  fps_percent: number;
  frame_ratio: number | null;
  same_build: boolean;
}

export interface PerfChange {
  kind: 'build' | 'added' | 'removed' | 'updated' | 'moved';
  mod_id: string;
  from: string;
  to: string;
}

export interface PerfTrend {
  kind: 'frame_longer' | 'fps_lower';
  since: number;
  before_session: number;
  before: number;
  after: number;
  factor: number;
  changes: PerfChange[];
  more: number;
}

export interface PerfProfile {
  profile_id: string;
  profile_name: string | null;
  active: boolean;
  sessions: number;
  latest: PerfMeasurement;
  vs_baseline: PerfCompare | null;
  trend: PerfTrend | null;
}

export type PerfSuggestionCode = 'measure_vanilla' | 'remeasure' | 'measure_profile' | 'turn_on_profiler' | 'trend' | 'top_mod' | 'all_good' | 'inconclusive';

export interface PerfSuggestion {
  code: PerfSuggestionCode;
  profile_id: string | null;
  mod_id: string | null;
  mod_name: string | null;
}

export interface PerfCurrent {
  started: number;
  minutes: number;
  folder: string;
  enough: boolean;
}

export interface PerformanceView {
  baseline: PerfMeasurement | null;
  profiles: PerfProfile[];
  history: PerfMeasurement[];
  suggestion: PerfSuggestion | null;
  current: PerfCurrent | null;
  min_minutes: number;
}

export interface VanillaPlan {
  dir: string;
  exists: boolean;
  prepared: boolean;
  size_now: number;
  free_bytes: number | null;
  problem: string | null;
  game_running: boolean;
}

/** A text to say: a locale key and its values. */
export interface Words {
  key: string;
  params?: Record<string, string | number>;
}

/** Frames per second as players say them: whole numbers. */
export const fps = (v: number): string => String(Math.round(v));

/** The suggestions that offer a button: the vanilla run, or the profiler. None for the rest. */
export function suggestionAction(code: PerfSuggestionCode | undefined): 'measure_vanilla' | 'profiler' | null {
  if (code === 'measure_vanilla' || code === 'remeasure') return 'measure_vanilla';
  if (code === 'turn_on_profiler') return 'profiler';
  return null;
}

/** A profile's line against the game alone: "This profile: 45 fps, the game alone: 60". */
export function profileLine(p: PerfProfile, baseline: PerfMeasurement | null): Words {
  const name = p.profile_name ?? '';
  if (!baseline) return { key: name ? 'perf.profileAlone' : 'perf.listAlone', params: { name, fps: fps(p.latest.fps_median) } };
  return { key: name ? 'perf.profileVs' : 'perf.listVs', params: { name, fps: fps(p.latest.fps_median), base: fps(baseline.fps_median) } };
}

/** The verdict's words, or none without a baseline. */
export function verdictWords(c: PerfCompare | null): Words | null {
  if (!c) return null;
  return { key: `perf.verdict.${c.verdict}` };
}

/** "Since <date> the longest frames doubled" / "the fps fell from 60 to 42". */
export function trendWords(tr: PerfTrend, date: string): Words {
  if (tr.kind === 'frame_longer') {
    const twice = tr.factor >= 1.95 && tr.factor < 2.5;
    return { key: twice ? 'perf.trend.frameDoubled' : 'perf.trend.frameLonger', params: { date, factor: tr.factor.toFixed(1), before: Math.round(tr.before), after: Math.round(tr.after) } };
  }
  return { key: 'perf.trend.fpsLower', params: { date, before: fps(tr.before), after: fps(tr.after) } };
}

/** One change of the list as words; mods by their names. */
export function changeWords(c: PerfChange, nameOf: (id: string) => string): Words {
  switch (c.kind) {
    case 'build':
      return { key: 'perf.change.build', params: { from: c.from, to: c.to } };
    case 'updated':
      return c.from && c.to ? { key: 'perf.change.updatedFrom', params: { name: nameOf(c.mod_id), from: c.from, to: c.to } } : { key: 'perf.change.updated', params: { name: nameOf(c.mod_id) } };
    case 'removed':
      return { key: 'perf.change.removed', params: { name: nameOf(c.mod_id) } };
    case 'moved':
      return { key: 'perf.change.moved', params: { name: nameOf(c.mod_id), from: c.from, to: c.to } };
    default:
      return { key: 'perf.change.added', params: { name: nameOf(c.mod_id) } };
  }
}

/** The profiles a mode shows: Simple the one spoken of (active, else the latest), Complete all. */
export function shownProfiles(view: PerformanceView, simple: boolean): PerfProfile[] {
  if (!simple) return view.profiles;
  const one = view.profiles.find((p) => p.active) ?? view.profiles[0];
  return one ? [one] : [];
}

/** While the game alone is measured: how far, in words. */
export function vanillaProgress(current: PerfCurrent | null, min: number): Words | null {
  if (!current || current.folder !== 'vanilla') return null;
  if (current.enough) return { key: 'perf.vanilla.enough', params: { minutes: Math.floor(current.minutes) } };
  return { key: 'perf.vanilla.measuring', params: { minutes: current.minutes.toFixed(1), min } };
}

/** The backend's "code: words" refusal, as the code and the words. */
export function refusal(err: unknown): { code: string; words: string } {
  const text = String(err).replace(/^Error:\s*/, '');
  const m = /^([a-z_]+):\s*(.*)$/s.exec(text);
  return m ? { code: m[1], words: m[2] } : { code: '', words: text };
}
