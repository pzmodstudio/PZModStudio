import { describe, expect, it } from 'vitest';
import { LinkLive, LiveSnapshot, ProfilerLive } from '../types';
import { fpsSeries, fpsTone, gb, heapTone, sparkPoints, summarizeLive, worstTone } from './liveStrip';

const link = (over: Partial<LinkLive> = {}): LinkLive => ({
  age_ms: 500,
  link_version: '1.20.0',
  fps: 58,
  frame_ms: 17.2,
  worst_ms: 42,
  heap_mb: 3000,
  heap_total_mb: 4000,
  errors: 0,
  error_mods: [],
  overlay: true,
  cost_ms_per_s: 0.1,
  profiler: false,
  ...over,
});

const prof = (over: Partial<ProfilerLive> = {}): ProfilerLive => ({
  age_ms: 500,
  in_game: true,
  window_ms: 10000,
  fps: 40,
  frame_ms: 25,
  worst_ms: 90,
  total_ms: 50,
  total_ms_per_s: 5,
  share_percent: 0.5,
  cost_ms_per_s: 0.2,
  handlers: 120,
  mods: [
    { mod_id: null, name: '', ms: 30, ms_per_s: 3, share_percent: 0.3, calls: 100, worst: 4 },
    { mod_id: 'Hydrocraft', name: 'Hydrocraft', ms: 20, ms_per_s: 2, share_percent: 0.2, calls: 80, worst: 3 },
  ],
  ...over,
});

const snap = (over: Partial<LiveSnapshot> = {}): LiveSnapshot => ({
  running: true,
  pid: 42,
  ram_mb: 11000,
  ram_max_mb: 6144,
  cpu_percent: 11.4,
  pc_free_mb: 8000,
  pc_total_mb: 32000,
  link: null,
  profiler_on: false,
  profiler: null,
  history: [],
  ...over,
});

describe('when the strip shows', () => {
  it('not without a reading or with the game closed', () => {
    expect(summarizeLive(null)).toBeNull();
    expect(summarizeLive(snap({ running: false }))).toBeNull();
  });

  it('with the game open in its menu: memory and CPU, no FPS or errors yet', () => {
    const s = summarizeLive(snap())!;
    expect(s.inGame).toBe(false);
    expect(s.fps).toBeNull();
    expect(s.errors).toBeNull();
    expect(s.heap).toBeNull();
    expect(s.ramMb).toBe(11000);
    expect(s.cpu).toBeCloseTo(11.4);
  });

  it('in a game: the Link speaks first, heap against the Java limit', () => {
    const s = summarizeLive(snap({ link: link({ errors: 3 }), profiler: prof() }))!;
    expect(s.inGame).toBe(true);
    expect(s.fps).toBe(58);
    expect(s.worstMs).toBe(42);
    expect(s.heap).toEqual({ used: 3000, max: 6144 });
    expect(s.errors).toBe(3);
  });

  it('the profiler stands in for FPS when the Link is missing', () => {
    const s = summarizeLive(snap({ profiler: prof() }))!;
    expect(s.fps).toBe(40);
    expect(s.frameMs).toBe(25);
    expect(s.worstMs).toBe(90);
    expect(s.errors).toBeNull();
  });

  it('the top mod leaves the game itself out', () => {
    expect(summarizeLive(snap({ profiler: prof() }))!.top).toEqual({ modId: 'Hydrocraft', name: 'Hydrocraft', msPerS: 2 });
    expect(summarizeLive(snap({ profiler: prof({ in_game: false }) }))!.top).toBeNull();
  });
});

describe('tones', () => {
  it('FPS', () => {
    expect(fpsTone(60)).toBe('ok');
    expect(fpsTone(30)).toBe('ok');
    expect(fpsTone(25)).toBe('warn');
    expect(fpsTone(12)).toBe('bad');
  });

  it('longest frame', () => {
    expect(worstTone(40)).toBe('ok');
    expect(worstTone(150)).toBe('warn');
    expect(worstTone(400)).toBe('bad');
  });

  it('heap against its limit', () => {
    expect(heapTone(3000, 6000)).toBe('ok');
    expect(heapTone(4600, 6000)).toBe('warn');
    expect(heapTone(5500, 6000)).toBe('bad');
    expect(heapTone(5000, 0)).toBe('ok');
  });
});

describe('formatting', () => {
  it('GB with one decimal', () => {
    expect(gb(11366)).toBe('11.1');
    expect(gb(6144)).toBe('6.0');
  });

  it('the FPS line keeps the last readings and skips unknown ones', () => {
    const history = [10, null, 20, 30].map((fps, i) => ({ t: i, fps, worst_ms: null, ram_mb: null, heap_mb: null, cpu: null, lua_ms_per_s: null, errors: null }));
    expect(fpsSeries(history)).toEqual([10, 20, 30]);
    expect(fpsSeries(history, 2)).toEqual([20, 30]);
  });

  it('a sparkline needs two values and fits its box', () => {
    expect(sparkPoints([5], 50, 10)).toBeNull();
    const pts = sparkPoints([0, 10], 50, 10)!.split(' ').map((p) => p.split(',').map(Number));
    expect(pts[0][0]).toBe(0);
    expect(pts[1][0]).toBe(50);
    expect(pts[1][1]).toBeGreaterThanOrEqual(0);
    expect(pts[0][1]).toBeLessThanOrEqual(10);
  });
});
