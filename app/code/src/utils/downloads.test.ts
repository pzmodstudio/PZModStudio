import { describe, expect, it } from 'vitest';
import type { DownloadRow } from '../types';
import { barOrigin, canMoveUp, downloadTime, failReason, originLabel, removableIds, rowPercent } from './downloads';

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key);
const row = (id: string, patch: Partial<DownloadRow> = {}): DownloadRow => ({
  id,
  origin: { kind: 'explore' },
  state: 'waiting',
  why: null,
  update: false,
  job_others: 0,
  done_bytes: null,
  total_bytes: null,
  finished_at: null,
  queued_at: 1,
  asked_next: false,
  can_remove: true,
  ...patch,
});

describe('downloads', () => {
  it('shows the completion time or the local request time for pending rows', () => {
    const queued_at = new Date(2026, 11, 28, 18, 55, 31).getTime() / 1000;
    expect(downloadTime(row('1', { queued_at }))).toBe('2026-12-28 18:55:31');
    expect(downloadTime(row('1', { queued_at, finished_at: '2026-12-28 18:55:39' }))).toBe('2026-12-28 18:55:39');
    expect(downloadTime(row('1', { queued_at: null, started_at: '2026-12-28 18:55:32' }))).toBe('2026-12-28 18:55:32');
  });
  it('says where each download came from', () => {
    expect(originLabel({ kind: 'collection_profile', collection: 'Pack', profile: 'Mine' }, t)).toBe('downloads.origin.collectionProfile:{"collection":"Pack","profile":"Mine"}');
    expect(originLabel({ kind: 'collection_profile', collection: 'Pack', profile: 'Pack' }, t)).toBe('downloads.origin.collectionProfileSame:{"collection":"Pack"}');
    expect(originLabel({ kind: 'profile', profile: 'Main' }, t)).toBe('downloads.origin.profile:{"profile":"Main"}');
    expect(originLabel({ kind: 'explore' }, t)).toBe('downloads.origin.explore');
    expect(originLabel({ kind: 'steam' }, t)).toBe('downloads.origin.steam');
  });

  it('the bar names one origin, or the first and how many more', () => {
    expect(barOrigin([row('1'), row('2')], t)).toBe('downloads.origin.explore');
    const mixed = [row('1'), row('2', { origin: { kind: 'steam' } }), row('3', { state: 'installed', origin: { kind: 'profile', profile: 'X' } })];
    expect(barOrigin(mixed, t)).toBe('downloads.origin.andOthers:{"origin":"downloads.origin.explore","count":1}');
    expect(barOrigin([row('1', { state: 'installed' })], t)).toBeNull();
  });

  it('progress only when Steam says it', () => {
    expect(rowPercent(row('1'))).toBeNull();
    expect(rowPercent(row('1', { state: 'downloading', done_bytes: 25, total_bytes: 100 }))).toBe(25);
    expect(rowPercent(row('1', { state: 'downloading', done_bytes: 250, total_bytes: 100 }))).toBe(100);
    expect(rowPercent(row('1', { state: 'installing' }))).toBe(100);
  });

  it('remove all leaves updates and finished rows alone', () => {
    const rows = [row('1'), row('2', { can_remove: false, update: true, state: 'downloading' }), row('3', { state: 'installed', can_remove: false }), row('4', { state: 'failed' })];
    expect(removableIds(rows)).toEqual(['1']);
  });

  it('only a waiting row behind another can move up', () => {
    const rows = [row('1', { state: 'downloading' }), row('2'), row('3')];
    expect(canMoveUp(rows, rows[0])).toBe(false);
    expect(canMoveUp(rows, rows[1])).toBe(false);
    expect(canMoveUp(rows, rows[2])).toBe(true);
  });

  it('failures in plain words', () => {
    expect(failReason('Access Denied (15)', t)).toBe('downloads.why.denied');
    expect(failReason('Steam says this item does not exist (removed or private).', t)).toBe('downloads.why.gone');
    expect(failReason('Disk write failure', t)).toBe('downloads.why.disk:{"why":"Disk write failure"}');
    expect(failReason(null, t)).toBe('downloads.why.unknown');
  });
});
