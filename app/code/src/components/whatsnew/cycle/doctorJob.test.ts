import { describe, expect, it } from 'vitest';
import { DOCTOR_PHASES, doctorCount, elapsedText } from './doctorJob';
import { jobAmount, jobCurrent, StudioJob } from '../../../utils/jobs';
import { cycleLine } from './cycle';
import type { Cycle } from './cycleApi';

const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k);
const job = (over: Partial<StudioJob>): StudioJob => ({ id: 'd', kind: 'doctor_update', title: '42.23.0', from: '', to: '', bytes_done: 0, bytes_total: 0, files_done: 0, files_total: 0, steps_done: 0, steps_total: 6, state: 'running', cancellable: true, cancel_note: 'doctor', no_cancel: null, cancel_asked: false, error: null, started: 100, ended: null, current: 'keep', quiet: false, ...over });

describe("the Doctor's run as a job", () => {
  it('has the six phases the backend runs', () => {
    expect(DOCTOR_PHASES).toEqual(['keep', 'read_old', 'read_new', 'compare', 'mod_calls', 'rules']);
  });
  it('counts files or mods only once the total is known', () => {
    expect(doctorCount(job({}))).toBeNull();
    expect(doctorCount(job({ files_done: 50, files_total: 200 }))).toEqual({ done: 50, total: 200, share: 0.25 });
  });
  it('says the time it has taken', () => {
    expect(elapsedText(100, 107_000)).toBe('0:07');
    expect(elapsedText(100, 850_000)).toBe('12:30');
    expect(elapsedText(100, 0)).toBe('0:00');
  });
  it('names its phase in words and its step in Downloads', () => {
    expect(jobCurrent(job({ current: 'compare' }), t)).toContain('jobs.step.compare');
    expect(jobAmount(job({ steps_done: 3, files_done: 10, files_total: 40 }), t)).toBe('jobs.phases:{"done":4,"total":6} · jobs.items:{"done":10,"total":40}');
  });
});

const cycle = (over: Partial<Cycle>): Cycle => ({ key: 'game_update:42.23', kind: 'game_update', version: '42.23', at: 1, phase: 'after', steps: [{ id: 'doctor', state: 'done', reason: null }, { id: 'summary', state: 'waiting', reason: null }, { id: 'clean', state: 'todo', reason: null }], current: 'summary', done: false, ...over });

describe("What's new's one line per game cycle", () => {
  it('says how far it got while a step is left', () => {
    expect(cycleLine(cycle({}))).toEqual({ state: 'todo', done: 1, total: 3 });
  });
  it('says a protected pre-release is ready and a finished update has nothing left', () => {
    expect(cycleLine(cycle({ kind: 'pre_release', done: true })).state).toBe('ready');
    expect(cycleLine(cycle({ done: true })).state).toBe('done');
  });
});
