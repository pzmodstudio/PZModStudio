import { describe, expect, it } from 'vitest';
import { LinkLive, ProfilerLive } from '../types';
import { offersTurnOn, profilerState } from './profilerState';

const link = (profiler: boolean): LinkLive => ({
  age_ms: 500,
  link_version: '1.20.0',
  fps: 58,
  frame_ms: 17.2,
  worst_ms: 42,
  heap_mb: 3000,
  heap_total_mb: 4000,
  errors: 0,
  error_mods: [],
  overlay: false,
  cost_ms_per_s: 0.1,
  profiler,
});

const sample = (in_game: boolean): ProfilerLive => ({
  age_ms: 500,
  in_game,
  window_ms: 10000,
  fps: 40,
  frame_ms: 25,
  worst_ms: 90,
  total_ms: 50,
  total_ms_per_s: 5,
  share_percent: 0.5,
  cost_ms_per_s: 0.05,
  handlers: 300,
  mods: [],
});

const snap = (over: { profiler_on?: boolean; profiler_loaded?: boolean; profiler?: ProfilerLive | null; link?: LinkLive | null }) => ({
  running: true,
  profiler_on: false,
  profiler_loaded: false,
  profiler: null,
  link: null,
  ...over,
});

describe('profilerState', () => {
  it('measures when the sample comes from a game', () => {
    expect(profilerState(snap({ profiler: sample(true), link: link(true) }))).toBe('measuring');
    // Even when the list no longer has it (switched off or another profile written after launch).
    expect(profilerState(snap({ profiler_on: false, profiler: sample(true) }))).toBe('measuring');
  });

  it('the Link seeing the profiler in this game wins over the list and the log', () => {
    // The owner's case: the list has it, the log was read before its line (or another folder's
    // log): the old message said "opened without it" although it runs.
    expect(profilerState(snap({ profiler_on: true, profiler_loaded: false, link: link(true) }))).toBe('runs');
    // Not in the list any more, yet loaded in this game: no button to switch it on.
    const s = profilerState(snap({ profiler_on: false, link: link(true) }));
    expect(s).toBe('runs');
    expect(offersTurnOn(s)).toBe(false);
  });

  it('a fresh sample from the menu while the Link already writes is still the profiler running', () => {
    expect(profilerState(snap({ profiler_on: true, profiler: sample(false), link: link(false) }))).toBe('runs');
  });

  it('in a game the Link says it is not running: never "it starts once you are in a game"', () => {
    // The log showed it loading at the start, but the save loaded its own list without it.
    expect(profilerState(snap({ profiler_on: true, profiler_loaded: true, link: link(false) }))).toBe('notInGameOn');
    const off = profilerState(snap({ profiler_on: false, profiler_loaded: false, link: link(false) }));
    expect(off).toBe('off');
    expect(offersTurnOn(off)).toBe(true);
  });

  it('before a game: loaded when its menu sample is fresh or the log shows it', () => {
    expect(profilerState(snap({ profiler_on: true, profiler: sample(false) }))).toBe('loaded');
    expect(profilerState(snap({ profiler_on: true, profiler_loaded: true }))).toBe('loaded');
    // The list lost it after launch: the menu sample still says it was loaded.
    expect(profilerState(snap({ profiler_on: false, profiler: sample(false) }))).toBe('loaded');
  });

  it('listed but not seen yet: says only that, not that the game was opened without it', () => {
    const s = profilerState(snap({ profiler_on: true }));
    expect(s).toBe('notSeenOn');
    expect(offersTurnOn(s)).toBe(false);
  });

  it('off when nothing shows it and the list lacks it', () => {
    expect(profilerState(snap({}))).toBe('off');
  });
});
