import { describe, expect, it } from 'vitest';
import { DEFAULT_TASKBAR, TrayInput, fitPins, parseTaskbar, trayBusy, traySlots } from './taskbar';

const idle: TrayInput = { download: null, game: null, server: null, notices: { unread: 0, total: 0 }, jobs: [] };

describe('parseTaskbar', () => {
  it('is on, at the bottom, not hiding by default', () => {
    expect(parseTaskbar(null)).toEqual(DEFAULT_TASKBAR);
    expect(DEFAULT_TASKBAR).toEqual({ on: true, position: 'bottom', autoHide: false });
  });
  it('reads a kept choice', () => {
    expect(parseTaskbar(JSON.stringify({ on: false, position: 'top', autoHide: true }))).toEqual({ on: false, position: 'top', autoHide: true });
  });
  it('falls back field by field on junk', () => {
    expect(parseTaskbar('{oops')).toEqual(DEFAULT_TASKBAR);
    expect(parseTaskbar('[1]')).toEqual(DEFAULT_TASKBAR);
    expect(parseTaskbar(JSON.stringify({ on: 'no', position: 'left', autoHide: 1 }))).toEqual(DEFAULT_TASKBAR);
  });
});

describe('traySlots', () => {
  it('shows nothing while nothing goes on', () => {
    expect(traySlots(idle)).toEqual([]);
    expect(traySlots({ ...idle, download: { active: false, percent: null, done: null, waiting: 0 }, game: { running: false, build: '42.13' }, server: { running: false, name: 'A' } })).toEqual([]);
  });
  it('shows a download with its progress, then how it ended', () => {
    expect(traySlots({ ...idle, download: { active: true, percent: 0.4, done: null, waiting: 0 } })).toEqual([{ kind: 'download', id: 'download', progress: 0.4, state: 'active' }]);
    expect(traySlots({ ...idle, download: { active: false, percent: null, done: 'failed', waiting: 0 } })[0]).toMatchObject({ state: 'failed', progress: null });
    expect(traySlots({ ...idle, download: { active: false, percent: null, done: null, waiting: 2 } })[0]).toMatchObject({ state: 'waiting' });
  });
  it('orders jobs, download, server, game, notices', () => {
    const job = { id: 'copy', title: 'Copying', progress: 0.5 };
    const kinds = traySlots({
      download: { active: true, percent: null, done: null, waiting: 0 },
      game: { running: true, build: '42.13' },
      server: { running: true, name: 'Amigos' },
      notices: { unread: 1, total: 3 },
      jobs: [job],
    }).map((s) => s.kind);
    expect(kinds).toEqual(['job', 'download', 'server', 'game', 'notices']);
  });
  it('keeps notices while some were shown, with the unread count', () => {
    expect(traySlots({ ...idle, notices: { unread: 0, total: 2 } })).toEqual([{ kind: 'notices', id: 'notices', unread: 0 }]);
  });
  it('is busy only while something moves', () => {
    expect(trayBusy(traySlots({ ...idle, game: { running: true, build: null } }))).toBe(false);
    expect(trayBusy(traySlots({ ...idle, download: { active: true, percent: 0.1, done: null, waiting: 0 } }))).toBe(true);
    expect(trayBusy(traySlots({ ...idle, download: { active: false, percent: null, done: 'ok', waiting: 0 } }))).toBe(false);
    expect(trayBusy(traySlots({ ...idle, jobs: [{ id: 'j', title: 'Freezing 42.13', progress: null }] }))).toBe(true);
  });
});

describe('fitPins', () => {
  it('fits everything when there is room', () => {
    expect(fitPins(5, 500, 36, 36)).toBe(5);
    expect(fitPins(0, 10, 36, 36)).toBe(0);
  });
  it('leaves room for the » button when some must fold', () => {
    expect(fitPins(20, 360, 36, 36)).toBe(9);
    expect(fitPins(11, 396, 36, 36)).toBe(11);
    expect(fitPins(12, 396, 36, 36)).toBe(10);
  });
  it('folds all of them in a tiny bar', () => {
    expect(fitPins(4, 30, 36, 36)).toBe(0);
  });
});
