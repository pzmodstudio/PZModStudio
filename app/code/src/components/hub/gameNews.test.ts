import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { BuildEvent, branchText, eventLine, freshness, installedText, recentEvents } from './gameNews';

const t = ((key: string, o?: Record<string, unknown>) => (o ? `${key}${JSON.stringify(o)}` : key)) as unknown as TFunction;

const ev = (over: Partial<BuildEvent>): BuildEvent => ({
  at: 1000,
  kind: 'pre_release_new',
  version: '42.23.0',
  branch: 'unstable',
  installed_version: '42.22.2',
  installed_branch: 'public',
  will_update: false,
  text: '',
  ...over,
});

describe('game news card', () => {
  it('says each change with its version and the game beside it', () => {
    expect(eventLine(ev({}), t)).toBe('hub.news.event.pre{"version":"42.23.0","branch":"unstable","installed":"42.22.2","installedBranch":"hub.news.stable"}');
    expect(eventLine(ev({ kind: 'stable_new', will_update: true }), t)).toBe('hub.news.event.stableUpdate{"version":"42.23.0"}');
    expect(eventLine(ev({ kind: 'stable_new' }), t)).toBe('hub.news.event.stable{"version":"42.23.0"}');
    expect(eventLine(ev({ kind: 'game_updated', installed_version: '42.23.0' }), t)).toBe('hub.news.event.updated{"version":"42.23.0"}');
    expect(eventLine(ev({ version: null, branch: '' }), t)).toContain('"version":"hub.news.unknown","branch":"hub.news.preRelease"');
  });

  it('keeps the last week, newest first', () => {
    const now = 10 * 86400;
    const got = recentEvents([ev({ at: 1 }), ev({ at: now - 60 }), ev({ at: now - 3600 }), ev({ at: now - 120 })], now);
    expect(got.map((e) => e.at)).toEqual([now - 60, now - 120]);
  });

  it('never guesses a build', () => {
    expect(branchText(null, t)).toBe('hub.news.unknown');
    expect(branchText({ name: 'public', build_id: null, time_updated: null, version: null, active: true }, t)).toBe('hub.news.unknown');
    expect(branchText({ name: 'public', build_id: '26486631', time_updated: 1, version: null, active: true }, t)).toBe('hub.news.build{"id":"26486631"}');
    expect(branchText({ name: 'pre-release', build_id: '1', time_updated: 1, version: '42.23.0', active: false }, t)).toBe('hub.news.noPre');
    expect(installedText({ version: '42.22.2', build_id: '1', branch: 'public', up_to_date: null }, t)).toBe('42.22.2 (hub.news.stable)');
    expect(installedText({ version: '42.22.2', build_id: '1', branch: 'unstable', up_to_date: false }, t)).toBe('42.22.2 (unstable) · hub.news.behind');
  });

  it('is offline when the last try failed', () => {
    const g = { news: [], news_fetched_at: 5, news_error: 'no network', stable: null, pre_release: null, builds_source: '', builds_checked_at: null, steamcmd_found: false, installed: null, events: [] };
    expect(freshness(g)).toEqual({ offline: true, at: 5 });
  });
});
