import { describe, expect, it } from 'vitest';
import type { BrainInsight, KeptVersion } from '../../../types';
import type { Cycle, CycleView } from './cycleApi';
import { adviceFor, advise, canSkip, currentStep, groups, hubLine, keptToClean, modEventKey, modStages, notReadyFor, openCount, progress, shipsFor, skipMark, skippedIn, stepLook, unseenCycles } from './cycle';

const cycle = (over: Partial<Cycle> = {}): Cycle => ({
  key: 'pre_release:42.24',
  kind: 'pre_release',
  version: '42.24.0',
  at: 100,
  phase: 'prepare',
  steps: [
    { id: 'freeze', state: 'done', reason: null },
    { id: 'ready', state: 'current', reason: null },
    { id: 'keep', state: 'todo', reason: null },
    { id: 'switch', state: 'todo', reason: null },
    { id: 'play', state: 'todo', reason: null },
  ],
  current: 'ready',
  done: false,
  ...over,
});

const view = (over: Partial<CycleView> = {}): CycleView => ({
  cycles: [cycle()],
  facts: { events: [], installed_version: '42.23.1', steam_branch: 'public', pre_release_active: true, pre_release_version: '42.24.0', frozen: [], keep_missing: 4, data_ready: false },
  readiness: { target: '42.24', checked_at: 200, total: 9, now: 7, before: 3, before_at: 150, newly: ['D', 'E', 'F', 'G'], lost: [], ships: ['A', 'D'] },
  doctor: null,
  after: null,
  game_running: false,
  ...over,
});

const kept = (id: string, at: string, over: Partial<KeptVersion> = {}): KeptVersion => ({
  mod_id: id, mod_name: id, folder: id, kept_at: at, version: null, workshop_id: null, source_dir: '', path: `${at}::${id}`, bytes: 1, kind: 'auto', current: false, in_use: false, published: null, ...over,
});

describe('the stepper', () => {
  it('stamps each state and counts what is done', () => {
    expect(stepLook({ state: 'done' })).toEqual({ stamp: 'done', tone: 'ok' });
    expect(stepLook({ state: 'blocked' }).tone).toBe('warn');
    expect(progress(cycle())).toEqual({ done: 1, total: 5 });
    expect(currentStep(cycle())?.id).toBe('ready');
    expect(currentStep(cycle({ current: null }))).toBeNull();
  });

  it('gives the Hub the newest cycle and tells each cycle once', () => {
    expect(hubLine(view())).toMatchObject({ done: 1, total: 5 });
    expect(hubLine(view({ cycles: [] }))).toBeNull();
    expect(unseenCycles(view(), [])).toHaveLength(1);
    expect(unseenCycles(view(), ['pre_release:42.24'])).toHaveLength(0);
  });

  it('flags a mod update that brings a folder for the build being prepared', () => {
    expect(shipsFor({ mod_ids: ['D'] }, view().readiness)).toBe('42.24');
    expect(shipsFor({ mod_ids: ['B'] }, view().readiness)).toBeNull();
    expect(shipsFor({ mod_ids: ['D'] }, null)).toBeNull();
  });
});

describe('the recommendation once the pre-release is stable', () => {
  it('keeps the frozen build while mods are not ready, freezes first when Steam has not updated', () => {
    expect(advise(2, true, true)).toBe('keep_frozen');
    expect(advise(2, false, false)).toBe('freeze_now');
    expect(advise(2, false, true)).toBe('move_on_careful');
    expect(advise(0, true, true)).toBe('move_on');
    expect(advise(null, true, true)).toBe('unknown');
  });

  it('reads the not-ready count only for the same build', () => {
    expect(notReadyFor(view().readiness, '42.24.0')).toBe(2);
    expect(notReadyFor(view().readiness, '42.25.0')).toBeNull();
  });

  it('is shaped from the view', () => {
    const stable = cycle({ key: 'stable:42.24', kind: 'stable', phase: 'after' });
    expect(adviceFor(view(), stable)).toBe('freeze_now');
    const frozen = view({ facts: { ...view().facts, frozen: [{ version: '42.23.1', branch: 'public' }] } });
    expect(adviceFor(frozen, stable)).toBe('keep_frozen');
    const updated = view({ facts: { ...view().facts, installed_version: '42.24.0' } });
    expect(adviceFor(updated, stable)).toBe('move_on_careful');
  });
});

describe('a mod update through the same stages', () => {
  const item = { mod_ids: ['M'], pending: false, installed_time: 1000 };

  it('cannot protect after the fact, and waits for a session to learn', () => {
    const s = modStages(item, [], false, 500, []);
    expect(s.map((x) => x.state)).toEqual(['done', 'blocked', 'current', 'todo', 'waiting', 'done']);
    expect(s[1].reason).toBe('too_late');
  });

  it('protects a pending update by keeping the version on disk', () => {
    const pending = { ...item, pending: true };
    expect(modStages(pending, [], false, null, [])[1].state).toBe('current');
    expect(modStages(pending, [kept('M', '2026-12-01 10:00', { current: true })], false, null, [])[1].state).toBe('done');
  });

  it('follows the decision and the Doctor after a session', () => {
    const before = [kept('M', '2026-11-01 10:00')];
    const played = modStages(item, before, true, 2000, []);
    expect(played.map((x) => x.state)).toEqual(['done', 'done', 'done', 'done', 'done', 'done']);
    const back = modStages(item, [kept('M', '2026-11-01 10:00', { in_use: true })], false, null, []);
    expect(back[3]).toMatchObject({ state: 'done', reason: 'went_back' });
    const onset: BrainInsight = { code: 'error_onset', mod_id: 'M', params: {}, onset: { first_bad: 1500, changes: [], more: 0 }, mods: [] };
    expect(modStages(item, before, true, 2000, [onset])[4]).toMatchObject({ state: 'blocked', reason: 'error_began' });
    const older: BrainInsight = { ...onset, onset: { first_bad: 900, changes: [], more: 0 } };
    expect(modStages(item, before, true, 2000, [older])[4].state).toBe('done');
  });

  it('counts a multi-mod snapshot only once and protects the latest per mod', () => {
    const both = { mod_ids: ['A', 'B'] };
    const versions = ['3', '2', '1'].flatMap(at => ['A', 'B'].map(id => kept(id, at)));
    expect(keptToClean(both, versions).map(k => k.kept_at)).toEqual(['2', '1']);
    versions[2].in_use = true;
    expect(keptToClean(both, versions).map(k => k.kept_at)).toEqual(['1']);
    expect(keptToClean(both, versions.slice(1, 4))).toEqual([]);
  });
  it('offers to clean older kept versions but keeps the one to go back to', () => {
    const list = [kept('M', '2026-11-20 10:00'), kept('M', '2026-11-01 10:00'), kept('M', '2026-10-01 10:00', { kind: 'kept' }), kept('M', '2026-12-01 10:00', { current: true })];
    expect(keptToClean(item, list).map((k) => k.kept_at)).toEqual(['2026-11-01 10:00']);
    expect(modStages(item, list, true, 2000, [])[5].state).toBe('current');
  });
});

describe('protect what works, try it only if you want', () => {
  const split = (over: Partial<Cycle> = {}): Cycle =>
    cycle({
      steps: [
        { id: 'freeze', state: 'done', reason: null },
        { id: 'ready', state: 'skipped', reason: null },
        { id: 'keep', state: 'done', reason: null },
        { id: 'switch', state: 'todo', reason: null, optional: true },
        { id: 'data', state: 'done', reason: null, optional: true },
        { id: 'play', state: 'todo', reason: 'needs_switch', optional: true },
      ],
      current: null,
      done: true,
      phase: 'protected',
      try_it: 'offered',
      ...over,
    });

  it('counts only the recommended steps, a skipped one as not pending', () => {
    expect(groups(split()).protect.map((s) => s.id)).toEqual(['freeze', 'ready', 'keep']);
    expect(groups(split()).tryIt.map((s) => s.id)).toEqual(['switch', 'data', 'play']);
    expect(progress(split())).toEqual({ done: 3, total: 3 });
  });

  it('tells the Hub it is ready for the stable and stops counting it on the badge', () => {
    expect(hubLine(view({ cycles: [split()] }))).toMatchObject({ ready: true, done: 3, total: 3 });
    expect(hubLine(view())).toMatchObject({ ready: false });
    expect(openCount(view({ cycles: [split()] }))).toBe(0);
    expect(openCount(view())).toBe(0);
    const stableOpen = cycle({ key: 'stable:42.24', kind: 'stable', phase: 'after' });
    expect(openCount(view({ cycles: [cycle(), stableOpen] }))).toBe(1);
    const stable = cycle({ key: 'stable:42.24', kind: 'stable', phase: 'after', done: true });
    expect(hubLine(view({ cycles: [stable] }))?.ready).toBe(false);
  });

  it('stamps a skipped step and offers to skip only what is still open', () => {
    expect(stepLook({ state: 'skipped' })).toEqual({ stamp: 'skipped', tone: 'skip' });
    expect(canSkip({ state: 'todo' })).toBe(true);
    expect(canSkip({ state: 'blocked' })).toBe(true);
    expect(canSkip({ state: 'done' })).toBe(false);
    expect(canSkip({ state: 'skipped' })).toBe(false);
  });

  it('reads the skips of one cycle or one mod update', () => {
    const marks = { 'pre_release:42.24': ['skip:freeze', 'not_now'], 'mod:77:500': ['skip:review'] };
    expect(skipMark('freeze')).toBe('skip:freeze');
    expect(skippedIn(marks, 'pre_release:42.24')).toEqual(['freeze']);
    expect(skippedIn(undefined, 'x')).toEqual([]);
    expect(modEventKey({ workshop_id: '77', latest_time: 500, installed_time: 400 })).toBe('mod:77:500');
    expect(modEventKey({ workshop_id: '77', latest_time: null, installed_time: 400 })).toBe('mod:77:400');
    expect(skippedIn(marks, modEventKey({ workshop_id: '77', latest_time: 500, installed_time: 400 }))).toEqual(['review']);
  });
});

describe("skipping a mod update's step", () => {
  const item = { mod_ids: ['M'], pending: false, installed_time: 1000 };

  it('is never pending and the next step becomes the one to do', () => {
    const s = modStages(item, [], false, 500, [], ['review']);
    expect(s.map((x) => x.state)).toEqual(['done', 'blocked', 'skipped', 'current', 'waiting', 'done']);
  });

  it('leaves a done step done, and undoing it brings the step back', () => {
    const before = [{ mod_id: 'M', mod_name: 'M', folder: 'M', kept_at: '2026-11-01 10:00', version: null, workshop_id: null, source_dir: '', path: 'p', bytes: 1, kind: 'auto', current: false, in_use: false, published: null } as KeptVersion];
    expect(modStages(item, before, true, 2000, [], ['review'])[2].state).toBe('done');
    expect(modStages(item, [], false, 500, [], [])[2].state).toBe('current');
  });
});
