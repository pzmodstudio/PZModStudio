import { describe, expect, it } from 'vitest';
import type { StudioJob } from './jobs';
import type { SteamDownloads } from '../types';
import { elapsedText, flashLeftMs, logSeconds, jobTone, pillView, recentEnded, steamProgress, PillItem } from './jobsPill';

const job = (over: Partial<StudioJob>): StudioJob => ({
  id: 'a', kind: 'studio_home', title: 'D:', from: 'C:/x', to: 'D:/x', bytes_done: 0, bytes_total: 0, files_done: 0, files_total: 0,
  steps_done: 0, steps_total: 0, state: 'running', cancellable: true, cancel_note: null, no_cancel: null, cancel_asked: false,
  error: null, started: 100, ended: null, current: '', ...over,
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
    expect(flashLeftMs(job({ ended: 198 }), 200)).toBe(3000);
    expect(flashLeftMs(null, 200)).toBeNull();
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
