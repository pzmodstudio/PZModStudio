import { describe, expect, it } from 'vitest';
import { BeforeInput, beforeInstall, diagnosisButton, focusOf, parseTarget, targetKey } from './modDiagnosis';
import { EMPTY_WINS, minimiseWin, openWin, type WinsState } from '../../utils/windows';
import type { CommunityRegistry } from '../../types';

const area = { x: 0, y: 60, w: 1400, h: 800 };
const open = (s: WinsState, kind: 'mod' | 'workshop' | 'profile' | 'diagnosis', target: string, title = target) => openWin(s, { kind, target, title }, area);

// Fixture: a Workshop item as Steam describes it (tags, last update, required items).
const base = (over: Partial<BeforeInput> = {}): BeforeInput => ({
  builds: ['42'],
  timeUpdated: Date.UTC(2026, 10, 25) / 1000,
  required: [],
  installedByItem: new Map(),
  profileName: 'Main',
  profileMembers: new Set(['ModA']),
  installedBuild: '42.21.1',
  gameUpdated: '2026-11-20',
  registries: [],
  mp: null,
  nameOf: (id) => id,
  ...over,
});
const reg = (over: Partial<CommunityRegistry>): CommunityRegistry => ({ id: 'X', authors: [], builds: [], requires: [], incompatible: [], load_after: [], issues: [], ...over });
const keys = (r: ReturnType<typeof beforeInstall>) => r.points.map((p) => `${p.key}:${p.certainty}`);

describe('which mod the top bar button is about', () => {
  it('opens Diagnostics with nothing in view', () => {
    expect(diagnosisButton(focusOf(EMPTY_WINS, null))).toEqual({ mode: 'all' });
  });
  it('takes the Mod List selection', () => {
    const b = diagnosisButton(focusOf(EMPTY_WINS, { kind: 'mod', id: 'ModA', name: 'Mod A' }));
    expect(b).toEqual({ mode: 'mod', target: { kind: 'mod', id: 'ModA' }, name: 'Mod A' });
  });
  it('prefers the front window: a Workshop page over the selection', () => {
    const s = open(EMPTY_WINS, 'workshop', '123', 'Cool mod');
    expect(diagnosisButton(focusOf(s, { kind: 'mod', id: 'ModA', name: 'A' }))).toMatchObject({ mode: 'mod', target: { kind: 'workshop', id: '123' } });
  });
  it('ignores a minimised window and a window about something else', () => {
    const s = minimiseWin(open(EMPTY_WINS, 'mod', 'ModB'), 'w1');
    expect(focusOf(s, null)).toBeNull();
    expect(focusOf(open(EMPTY_WINS, 'profile', 'p1'), null)).toBeNull();
  });
  it('stays on the mod while its diagnosis is in front', () => {
    const s = open(EMPTY_WINS, 'diagnosis', targetKey({ kind: 'mod', id: 'ModB' }), 'B');
    expect(focusOf(s, null)).toEqual({ kind: 'mod', id: 'ModB', name: 'B' });
    expect(parseTarget('ws:42')).toEqual({ kind: 'workshop', id: '42' });
    expect(parseTarget('nope')).toBeNull();
  });
});

describe('before installing: can it work in my profile?', () => {
  it('never says yes: tagged for the build and updated after the game is only likely', () => {
    const r = beforeInstall(base());
    expect(r.overall).toBe('nothing_against');
    expect(keys(r)).toEqual(['buildTagged:likely', 'updatedAfter:likely', 'reqNone:known', 'indexNone:unknown', 'mpSilent:unknown']);
  });
  it('a mod tagged only for Build 41 is probably not for 42', () => {
    const r = beforeInstall(base({ builds: ['41'] }));
    expect(r.overall).toBe('no');
    expect(r.points[0]).toMatchObject({ key: 'buildOther', tone: 'bad', certainty: 'likely', params: { builds: 'B41', build: '42' } });
  });
  it('no tags and no game build are unknowns, not problems', () => {
    const r = beforeInstall(base({ builds: [], installedBuild: null, timeUpdated: null }));
    expect(keys(r).slice(0, 2)).toEqual(['buildNoGame:unknown', 'updatedUnknown:unknown']);
    expect(r.overall).toBe('nothing_against');
  });
  it('says which requirements the profile lacks', () => {
    const r = beforeInstall(base({
      required: [{ workshop_id: '1', title: 'Lib' }, { workshop_id: '2', title: 'Other' }, { workshop_id: '3', title: 'Base' }],
      installedByItem: new Map([['2', ['OtherMod']], ['3', ['ModA']]]),
    }));
    expect(r.points.filter((p) => p.key.startsWith('req')).map((p) => p.key)).toEqual(['reqMissing', 'reqNotInProfile', 'reqHave']);
    expect(r.overall).toBe('maybe');
  });
  it('an index conflict with a mod in the profile: known when verified, likely when only reported', () => {
    const verified = beforeInstall(base({ registries: [reg({ incompatible: [{ id: 'ModA', status: 'verified' }, { id: 'NotHere', status: 'verified' }] })] }));
    expect(verified.points.filter((p) => p.key === 'indexConflict')).toEqual([{ key: 'indexConflict', tone: 'bad', certainty: 'known', params: { name: 'ModA', profile: 'Main' } }]);
    const reported = beforeInstall(base({ registries: [reg({ incompatible: [{ id: 'ModA', status: 'reported' }] })] }));
    expect(reported.points.find((p) => p.key === 'indexConflict')?.certainty).toBe('likely');
  });
  it('index issues and a clean entry', () => {
    const r = beforeInstall(base({ registries: [reg({ issues: [{ title: 'Breaks X', fix: { kind: 'none' }, status: 'reported', build: '42.19' }] })] }));
    expect(r.points.find((p) => p.key === 'indexIssue')).toMatchObject({ tone: 'warn', certainty: 'likely', params: { title: 'Breaks X', build: '42.19' } });
    expect(keys(beforeInstall(base({ registries: [reg({ builds: ['42'] })] })))).toContain('indexClean:known');
  });
  it('reads the author’s multiplayer words as known words, not as a test', () => {
    const sp = beforeInstall(base({ mp: { declared: 'sp_only', quote: 'singleplayer only' } }));
    expect(sp.points[sp.points.length - 1]).toEqual({ key: 'mpSpOnly', tone: 'warn', certainty: 'known', params: { quote: 'singleplayer only' } });
    expect(beforeInstall(base({ mp: undefined })).points.some((p) => p.key.startsWith('mp'))).toBe(false);
  });
  it('an update older than the game’s is a point to look at', () => {
    const r = beforeInstall(base({ timeUpdated: Date.UTC(2025, 0, 2) / 1000 }));
    expect(r.points[1]).toMatchObject({ key: 'updatedBefore', tone: 'warn', params: { date: '2025-01-02', game: '2026-11-20' } });
  });
});
