import { describe, expect, it } from 'vitest';
import { changeWords, PerfMeasurement, PerfProfile, PerformanceView, profileLine, refusal, shownProfiles, suggestionAction, trendWords, vanillaProgress, verdictWords } from './performance';

const m = (over: Partial<PerfMeasurement> = {}): PerfMeasurement => ({
  session: 1,
  ended: 2,
  build: '42.22.2',
  profile_id: 'a',
  profile_name: 'Main',
  mods_on: 3,
  mods: [],
  vanilla: false,
  folder: 'zomboid',
  load_menu_secs: null,
  load_game_secs: null,
  fps_median: 44.6,
  fps_low: 30,
  frame_p95_ms: 40,
  worst_ms: 90,
  heap_peak_mb: null,
  ram_peak_mb: null,
  ram_max_mb: null,
  minutes: 10,
  profiler: false,
  top_mods: [],
  ...over,
});

const prof = (over: Partial<PerfProfile> = {}): PerfProfile => ({ profile_id: 'a', profile_name: 'Main', active: false, sessions: 1, latest: m(), vs_baseline: null, trend: null, ...over });

describe('performance words', () => {
  it('says a profile against the game alone, or alone when the game was never measured', () => {
    expect(profileLine(prof(), m({ vanilla: true, fps_median: 60 }))).toEqual({ key: 'perf.profileVs', params: { name: 'Main', fps: '45', base: '60' } });
    expect(profileLine(prof(), null).key).toBe('perf.profileAlone');
    expect(profileLine(prof({ profile_name: null }), null).key).toBe('perf.listAlone');
    expect(verdictWords(null)).toBeNull();
    expect(verdictWords({ verdict: 'much_slower', fps_percent: 60, frame_ratio: 3, same_build: true })?.key).toBe('perf.verdict.much_slower');
  });

  it('offers a button only where there is something to press', () => {
    expect(suggestionAction('measure_vanilla')).toBe('measure_vanilla');
    expect(suggestionAction('remeasure')).toBe('measure_vanilla');
    expect(suggestionAction('turn_on_profiler')).toBe('profiler');
    for (const code of ['all_good', 'trend', 'top_mod', 'measure_profile'] as const) expect(suggestionAction(code)).toBeNull();
    expect(suggestionAction(undefined)).toBeNull();
  });

  it('tells a slow-down and what was different then, mods by name', () => {
    const tr = { kind: 'frame_longer' as const, since: 5, before_session: 4, before: 20, after: 41, factor: 2.05, changes: [], more: 0 };
    expect(trendWords(tr, 'today').key).toBe('perf.trend.frameDoubled');
    expect(trendWords({ ...tr, factor: 3.2 }, 'today').key).toBe('perf.trend.frameLonger');
    expect(trendWords({ ...tr, kind: 'fps_lower', before: 60, after: 42.4 }, 'x')).toEqual({ key: 'perf.trend.fpsLower', params: { date: 'x', before: '60', after: '42' } });
    const nameOf = (id: string) => (id === 'big' ? 'Big Mod' : id);
    expect(changeWords({ kind: 'added', mod_id: 'big', from: '', to: '' }, nameOf)).toEqual({ key: 'perf.change.added', params: { name: 'Big Mod' } });
    expect(changeWords({ kind: 'updated', mod_id: 'big', from: '1.0', to: '1.1' }, nameOf).key).toBe('perf.change.updatedFrom');
    expect(changeWords({ kind: 'updated', mod_id: 'big', from: '', to: '' }, nameOf).key).toBe('perf.change.updated');
    expect(changeWords({ kind: 'build', mod_id: '', from: '42.21', to: '42.22' }, nameOf).params).toEqual({ from: '42.21', to: '42.22' });
  });

  it('Simple shows one profile, the active one first', () => {
    const view: PerformanceView = { baseline: null, profiles: [prof({ profile_id: 'b' }), prof({ profile_id: 'a', active: true })], history: [], suggestion: null, current: null, min_minutes: 3 };
    expect(shownProfiles(view, true).map((p) => p.profile_id)).toEqual(['a']);
    expect(shownProfiles(view, false)).toHaveLength(2);
    expect(shownProfiles({ ...view, profiles: [] }, true)).toEqual([]);
  });

  it('follows the run of the game alone only', () => {
    expect(vanillaProgress(null, 3)).toBeNull();
    expect(vanillaProgress({ started: 1, minutes: 1.5, folder: 'zomboid', enough: false }, 3)).toBeNull();
    expect(vanillaProgress({ started: 1, minutes: 1.5, folder: 'vanilla', enough: false }, 3)).toEqual({ key: 'perf.vanilla.measuring', params: { minutes: '1.5', min: 3 } });
    expect(vanillaProgress({ started: 1, minutes: 4.2, folder: 'vanilla', enough: true }, 3)?.key).toBe('perf.vanilla.enough');
  });

  it('reads a refusal of the backend', () => {
    expect(refusal('game_running: The game is already running.')).toEqual({ code: 'game_running', words: 'The game is already running.' });
    expect(refusal(new Error('boom'))).toEqual({ code: '', words: 'boom' });
  });
});
