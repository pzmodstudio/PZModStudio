import { describe, expect, it } from 'vitest';
import type { HealthIssue, IssueState } from '../types';
import { buildAllowed, diagGroups, groupCount, waitingForAuthor, withoutWaiting } from './diagGroups';
import { nextStep, openCycle, topVerdict } from './diagNext';
import type { Cycle, CycleView } from '../components/whatsnew/cycle/cycleApi';

const issue = (code: string, mod_id: string, state: IssueState, params: Record<string, string> = {}, fixes: HealthIssue['fixes'] = []): HealthIssue =>
  ({ severity: state === 'act' ? 'error' : 'warning', code, mod_id, message: code, fixes, related: [], params, class: { state, scope: 'mod', certainty: 'rule', auto_fix: false } }) as unknown as HealthIssue;

const viewpoint = issue('outside_version_range', 'Viewpoint', 'act', { variant: '', mod: 'Viewpoint (Viewpoint)', build: '42.23', min: '42.22', max: '42.22' });
const needs = (id: string) => issue('dependency_unavailable', id, 'act', { variant: 'cannot_load', mod: `${id} (${id})`, dep: 'Viewpoint', culprit: 'Viewpoint (Viewpoint)' });
const dependents = Array.from({ length: 56 }, (_, n) => needs(`VP${n}`));

describe('waiting for the author', () => {
  it('makes one card for a required mod outside its own range and every mod that needs it', () => {
    const cards = waitingForAuthor([viewpoint, ...dependents, issue('duplicate_entry', 'Hydrocraft', 'act')]);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ modId: 'Viewpoint', name: 'Viewpoint', min: '42.22', max: '42.22', build: '42.23' });
    expect(cards[0].dependents).toHaveLength(56);
  });

  it('is not a wait when the mod needs a newer game, nobody needs it, or the build fits', () => {
    expect(waitingForAuthor([{ ...viewpoint, params: { ...viewpoint.params, variant: 'newer' } }, ...dependents])).toEqual([]);
    expect(waitingForAuthor([viewpoint])).toEqual([]);
    expect(waitingForAuthor([{ ...viewpoint, params: { ...viewpoint.params, build: '42.22' } }, ...dependents])).toEqual([]);
  });

  it('closes by itself once the range allows the build', () => {
    expect(buildAllowed('42.23.0', '42.22', '42.22')).toBe(false);
    expect(buildAllowed('42.23.0', '42.22', '42.23')).toBe(true);
    expect(buildAllowed('42.23', '', '')).toBe(true);
  });

  it('takes the culprit and its dependents out of the rows', () => {
    const all = [viewpoint, ...dependents, issue('duplicate_entry', 'Hydrocraft', 'act')];
    expect(withoutWaiting(all, waitingForAuthor(all)).map((i) => i.mod_id)).toEqual(['Hydrocraft']);
  });
});

describe('the four groups', () => {
  const all = [
    viewpoint,
    ...dependents,
    issue('dependency_not_enabled', 'BetterLockpicking', 'act', {}, [{ action: 'enable_mod', mod_id: 'ModOptions' }]),
    issue('load_after_order', 'RavenCreek', 'recommended'),
    issue('updated_since_last_play', 'TrueActions', 'info'),
    issue('compatible_copy', 'RV', 'handled'),
  ];
  const d = diagGroups(all);

  it('sorts by what the player does, and the wait is never Do now', () => {
    expect(d.groups.doNow.map((i) => i.mod_id)).toEqual(['BetterLockpicking']);
    expect(d.groups.yourCall.map((i) => i.mod_id)).toEqual(['RavenCreek']);
    expect(d.groups.goodToKnow.map((i) => i.mod_id)).toEqual(['TrueActions']);
    expect(d.groups.handled.map((i) => i.mod_id)).toEqual(['RV']);
    expect(d.waits).toHaveLength(1);
  });

  it('counts the wait in Your call', () => {
    expect(groupCount(d, 'yourCall')).toBe(2);
    expect(groupCount(d, 'doNow')).toBe(1);
  });
});

describe('verdict and next step', () => {
  const cycle = { key: 'u1', kind: 'game_update', version: '42.23', at: 1, phase: 'after', current: 'doctor', done: false, steps: [{ id: 'update', state: 'done', reason: null }, { id: 'doctor', state: 'current', reason: null }, { id: 'clean', state: 'todo', reason: null }] } as Cycle;
  const view = { cycles: [cycle] } as unknown as CycleView;
  const doNow = [issue('duplicate_entry', 'A', 'act'), issue('duplicate_entry', 'B', 'act')];
  const key = (i: HealthIssue) => i.mod_id ?? '';

  it('says you can play, or how many things are left', () => {
    expect(topVerdict(0, null, true, false)).toEqual({ kind: 'play' });
    expect(topVerdict(2, null, true, false)).toEqual({ kind: 'todo', count: 2 });
    expect(topVerdict(0, null, false, true)).toEqual({ kind: 'checking' });
  });

  it('lets an open update cycle lead while a step waits', () => {
    expect(openCycle(view)).toBe(cycle);
    expect(topVerdict(2, cycle, true, false)).toMatchObject({ kind: 'cycle', left: 2 });
    expect(nextStep(cycle, doNow, new Set(), key)).toMatchObject({ kind: 'cycle', stepId: 'doctor' });
    expect(openCycle({ cycles: [{ ...cycle, done: true }] } as unknown as CycleView)).toBeNull();
  });

  it('skips what the player put off with Not now', () => {
    expect(nextStep(null, doNow, new Set(), key)).toMatchObject({ kind: 'issue', index: 1, total: 2 });
    expect(nextStep(null, doNow, new Set(['A']), key)).toMatchObject({ kind: 'issue', index: 2 });
    expect(nextStep(cycle, doNow, new Set(['cycle:u1:doctor', 'A', 'B']), key)).toBeNull();
  });
});
