import { describe, expect, it } from 'vitest';
import type { StudioJob } from './jobs';
import type { SteamDownloads } from '../types';
import { elapsedText, logSeconds, jobTone, pillExpansion, pillView, recentEnded, shownRunning, steamProgress, PillItem } from './jobsPill';

const job = (over: Partial<StudioJob>): StudioJob => ({
  id: 'a', kind: 'studio_home', title: 'D:', from: 'C:/x', to: 'D:/x', bytes_done: 0, bytes_total: 0, files_done: 0, files_total: 0,
  steps_done: 0, steps_total: 0, state: 'running', cancellable: true, cancel_note: null, no_cancel: null, cancel_asked: false,
  error: null, started: 100, ended: null, current: '', quiet: false, ...over,
});

const steam = (over: Partial<SteamDownloads>): SteamDownloads => ({
  phase: 'downloading', items: ['1'], started: null, total_bytes: null, done_bytes: null, rate_mbps: null, finished: null, ...over,
});

const item = (id: string, tone: PillItem['tone'] = 'running'): PillItem => ({ id, title: id, step: '', progress: null, tone, started: null });

describe('jobs pill', () => {
  it('tones a job by its state', () => {
    expect(jobTone('running')).toBe('running');
    expect(jobTone('done')).toBe('done');
    expect(jobTone('cancelled')).toBe('failed');
    expect(jobTone('interrupted')).toBe('failed');
  });

  it('flashes only a job that ended a few seconds ago, the newest first', () => {
    const list = [job({ id: 'old', state: 'done', ended: 90 }), job({ id: 'new', state: 'failed', ended: 198 }), job({ id: 'mid', state: 'done', ended: 197 })];
    expect(recentEnded(list, 200)?.id).toBe('new');
    expect(recentEnded(list, 210)).toBeNull();
    expect(recentEnded([job({})], 200)).toBeNull();
  });

  it('does not show a job before it has run two seconds, nor flash one that ended within two', () => {
    const list = [job({ id: 'a', started: 100 }), job({ id: 'b', started: 99 })];
    expect(shownRunning(list, 101.9).map((j) => j.id)).toEqual(['b']);
    expect(shownRunning(list, 102).map((j) => j.id)).toEqual(['a', 'b']);
    expect(shownRunning([job({ state: 'done', ended: 200 })], 300)).toEqual([]);
    const quick = job({ id: 'q', state: 'done', started: 198, ended: 199 });
    const slow = job({ id: 's', state: 'done', started: 196, ended: 198 });
    expect(recentEnded([quick], 200)).toBeNull();
    expect(recentEnded([quick, slow], 200)?.id).toBe('s');
    expect(recentEnded([job({ state: 'failed', started: 198, ended: 199 })], 200)).toBeNull();
  });

  it('expands from two jobs, at most four rows and how many are left out', () => {
    const items = (n: number) => Array.from({ length: n }, (_, i) => item(`j${i}`));
    for (const n of [0, 1]) {
      expect(pillExpansion(items(n), true)).toEqual({ expandable: false, open: false, rows: [], hidden: 0 });
    }
    expect(pillExpansion(items(2), false)).toEqual({ expandable: true, open: false, rows: [], hidden: 0 });
    const two = pillExpansion(items(2), true);
    expect([two.open, two.rows.map((r) => r.id), two.hidden]).toEqual([true, ['j0', 'j1'], 0]);
    const five = pillExpansion(items(5), true);
    expect([five.rows.map((r) => r.id), five.hidden]).toEqual([['j0', 'j1', 'j2', 'j3'], 1]);
    expect(pillExpansion(items(5), true, 3).hidden).toBe(2);
    expect(pillView(items(5), [])?.count).toBe(5);
  });

  it('reads Steam progress, full while installing, none without sizes', () => {
    expect(steamProgress(steam({ total_bytes: 200, done_bytes: 50 }))).toBe(0.25);
    expect(steamProgress(steam({ phase: 'installing' }))).toBe(1);
    expect(steamProgress(steam({ total_bytes: 200 }))).toBeNull();
    expect(steamProgress(steam({ total_bytes: 100, done_bytes: 150 }))).toBe(1);
  });

  it('shows the first running item with the count, else the ended one, else nothing', () => {
    expect(pillView([item('a'), item('b')], [item('z', 'done')])).toEqual({ count: 2, main: item('a') });
    expect(pillView([], [item('z', 'done')])).toEqual({ count: 0, main: item('z', 'done') });
    expect(pillView([], [])).toBeNull();
  });

  it('writes elapsed time short', () => {
    expect(elapsedText(100, 105)).toBe('0:05');
    expect(elapsedText(100, 100 + 125)).toBe('2:05');
    expect(elapsedText(0, 3725)).toBe('1:02:05');
    expect(elapsedText(null, 5)).toBe('');
    expect(elapsedText(10, 5)).toBe('');
  });

  it('reads Steam log times as local time', () => {
    expect(logSeconds('2026-01-01 00:00:10')).toBe(new Date(2026, 0, 1, 0, 0, 10).getTime() / 1000);
    expect(logSeconds(null)).toBeNull();
    expect(logSeconds('soon')).toBeNull();
  });
});
