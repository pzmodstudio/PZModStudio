import { describe, expect, it } from 'vitest';
import type { CatalogModSummary, HealthIssue, IssueState } from '../types';
import { GROUP_ORDER, alternateWorkshopCopy, buildAllowed, diagGroups, foldForced, foldToggled, freezeNoticeKey, frozenToPlay, groupCount, groupFolded, todoCount, waitingForAuthor, withoutWaiting } from './diagGroups';
import { frozenNotice } from '../components/health/frozenNotice';
import { modsVerdict, nextStep, openCycle, preReleaseCall, topVerdict } from './diagNext';
import { playBlockers } from './playGate';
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
  it('the only thing it offers is a frozen build the mod allows, newest first, or nothing', () => {
    const wait = waitingForAuthor([viewpoint, ...dependents])[0];
    const frozen = [{ version: '42.21', frozen_at: 3 }, { version: '42.22', frozen_at: 1 }, { version: '42.22', frozen_at: 2 }];
    expect(frozenToPlay(wait, frozen)).toEqual({ version: '42.22', frozen_at: 2 });
    expect(frozenToPlay(wait, [{ version: '42.23', frozen_at: 5 }])).toBeUndefined();
    expect(frozenToPlay(wait, [{ version: '?', frozen_at: 5 }])).toBeUndefined();
  });

  it('distinguishes an unmanaged local override from an outdated managed copy', () => {
    const all = [viewpoint, ...dependents, issue('workshop_copy_stale', 'Other', 'recommended')];
    const wait = waitingForAuthor(all)[0];
    expect(wait.staleCopy).toBe(false);
    const local = { id: 'Viewpoint', source: { kind: 'local' }, loadability: { status: 'outside_version_range' }, shadowed_by: null } as CatalogModSummary;
    const workshop = { ...local, source: { kind: 'workshop', workshop_id: '1' }, loadability: { status: 'loadable' }, shadowed_by: 'local' } as CatalogModSummary;
    expect(alternateWorkshopCopy(wait, [local, workshop])).toBe(workshop);
    expect(alternateWorkshopCopy(wait, [workshop])).toBeUndefined();
    expect(alternateWorkshopCopy(wait, [local, { ...workshop, loadability: local.loadability }])).toBeUndefined();
    expect(alternateWorkshopCopy(wait, [local, { ...workshop, id: 'Other' }])).toBeUndefined();
    const managed = diagGroups([...all, issue('workshop_copy_stale', 'Viewpoint', 'recommended')]);
    expect(managed.waits[0].staleCopy).toBe(true);
    expect(groupCount(managed, 'yourCall')).toBe(2);
    expect(groupCount(managed, 'goodToKnow')).toBe(1);
  });

  it('scopes the hidden Frozen suggestion to the same profile, mod and build', () => {
    const wait = waitingForAuthor([viewpoint, ...dependents])[0];
    const key = freezeNoticeKey('p', 'folder', wait, '42.22.2');
    expect(freezeNoticeKey('p', 'folder', { ...wait }, '42.22.2')).toBe(key);
    expect(freezeNoticeKey('q', 'folder', wait, '42.22.2')).not.toBe(key);
    expect(freezeNoticeKey('p', 'folder', wait, '42.22.3')).not.toBe(key);
    expect(freezeNoticeKey('p', 'folder', { ...wait, modId: 'Other' }, '42.22.2')).not.toBe(key);
    expect(freezeNoticeKey('p', 'folder', { ...wait, build: '42.24' }, '42.22.2')).not.toBe(key);
  });

  it('has all seven translations with the correct placeholders', () => {
    const labels = ['en', 'es', 'pt-BR', 'de', 'fr', 'ru', 'zh-CN'].map(frozenNotice);
    expect(new Set(labels.map((l) => l.title)).size).toBe(7);
    for (const l of labels) {
      expect(l.range.match(/\{\w+\}/g)?.sort()).toEqual(['{build}', '{count}', '{max}']);
      expect(l.play).toContain('{version}');
    }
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

  it('counts the wait in Good to know', () => {
    expect(groupCount(d, 'yourCall')).toBe(1);
    expect(groupCount(d, 'goodToKnow')).toBe(2);
    expect(groupCount(d, 'doNow')).toBe(1);
  });
});

describe('folding', () => {
  it('Complete folds all but Do now; Dev opens every group', () => {
    expect(GROUP_ORDER.map((g) => groupFolded({}, `home:${g}`, g))).toEqual([false, true, true, true]);
    expect(GROUP_ORDER.map((g) => groupFolded({}, `home:${g}`, g, true))).toEqual([false, false, false, false]);
  });
  it('a fold the player chose wins over the mode', () => {
    expect(groupFolded({ 'home:info': true }, 'home:info', 'goodToKnow', true)).toBe(true);
    expect(groupFolded({ 'home:handled': false }, 'home:handled', 'handled')).toBe(false);
  });
  it('Simple keeps Your call open while its count was asked, and a click there stores nothing', () => {
    expect(foldForced(true, true, 'yourCall')).toBe(true);
    expect(foldForced(true, false, 'yourCall')).toBe(false);
    expect(foldForced(false, true, 'yourCall')).toBe(false);
    expect(foldForced(true, true, 'doNow')).toBe(false);
    expect(foldToggled({ 'home:call': true }, 'home:call', 'yourCall', false, true)).toBeNull();
    expect(foldToggled({ 'home:call': true }, 'home:call', 'yourCall', false, false)).toEqual({ 'home:call': false });
    expect(foldToggled({}, 'home:info', 'goodToKnow', false, false)).toEqual({ 'home:info': false });
  });
});

describe('the one count', () => {
  it('is Do now plus Your call without the waits, the same for the tab and the sidebar', () => {
    const all = [viewpoint, ...dependents, issue('duplicate_entry', 'H', 'act'), issue('load_after_order', 'R', 'recommended'), issue('api_missing', 'J', 'info'), issue('compatible_copy', 'RV', 'handled')];
    expect(todoCount(all)).toBe(2);
    expect(todoCount([])).toBe(0);
  });
});

describe('verdict and next step', () => {
  const cycle = { key: 'u1', kind: 'game_update', version: '42.23', at: 1, phase: 'after', current: 'doctor', done: false, steps: [{ id: 'update', state: 'done', reason: null }, { id: 'doctor', state: 'current', reason: null }, { id: 'clean', state: 'todo', reason: null }] } as Cycle;
  const view = { cycles: [cycle] } as unknown as CycleView;
  const doNow = [issue('duplicate_entry', 'A', 'act'), issue('duplicate_entry', 'B', 'act')];
  const key = (i: HealthIssue) => i.mod_id ?? '';

  it('says how many things in the mods stop the game, else how many are left to do', () => {
    expect(topVerdict({ stops: 0, todo: 0 }, null, false)).toEqual({ kind: 'clear', todo: 0 });
    expect(topVerdict({ stops: 0, todo: 2 }, null, false)).toEqual({ kind: 'clear', todo: 2 });
    expect(topVerdict({ stops: 3, todo: 2 }, null, false)).toEqual({ kind: 'stops', count: 3 });
    expect(topVerdict(null, null, true)).toEqual({ kind: 'checking' });
    expect(topVerdict(null, null, false)).toEqual({ kind: 'unknown' });
  });

  it('counts what stops the game with the function Play asks on, over the whole report', () => {
    const suspicion = { ...issue('missing_dependency', 'S', 'act'), class: { state: 'act', scope: 'mod', certainty: 'suspicion', auto_fix: false } } as unknown as HealthIssue;
    const all = [viewpoint, ...dependents, issue('dependency_not_enabled', 'BetterLockpicking', 'act'), issue('duplicate_entry', 'H', 'act'), issue('missing_dependency', 'M', 'act'), suspicion, issue('require_cycle', 'R', 'handled')];
    const v = modsVerdict(all);
    expect(playBlockers(all)).toHaveLength(57);
    expect(v.stops).toBe(2);
    expect(diagGroups(all).groups.doNow.filter((i) => playBlockers(all).includes(i))).toHaveLength(1);
    expect(v.todo).toBe(3);
  });

  it('lets an open update cycle lead while a step waits', () => {
    expect(openCycle(view)).toBe(cycle);
    expect(topVerdict({ stops: 2, todo: 0 }, cycle, false)).toEqual({ kind: 'cycle', cycle, left: 2, stops: 2 });
    expect(topVerdict(null, cycle, false)).toEqual({ kind: 'cycle', cycle, left: 2, stops: 0 });
    expect(nextStep(cycle, doNow, new Set(), key)).toMatchObject({ kind: 'cycle', stepId: 'doctor' });
    expect(openCycle({ cycles: [{ ...cycle, done: true }] } as unknown as CycleView)).toBeNull();
  });

  it('never lets a pre-release lead or be a step: it is a Your call card', () => {
    const pre = { ...cycle, key: 'p1', kind: 'pre_release', version: '42.24', phase: 'prepare', current: 'freeze', steps: [{ id: 'freeze', state: 'current', reason: null }] } as Cycle;
    const both = { cycles: [pre, cycle], readiness: { target: '42.24', checked_at: 1, total: 10, now: 6, before: null, before_at: null, newly: [], lost: [], ships: [] } } as unknown as CycleView;
    expect(openCycle(both)).toBe(cycle);
    expect(openCycle({ cycles: [pre] } as unknown as CycleView)).toBeNull();
    expect(topVerdict({ stops: 0, todo: 0 }, pre, false)).toEqual({ kind: 'clear', todo: 0 });
    expect(nextStep(pre, doNow, new Set(), key)).toMatchObject({ kind: 'issue' });
    expect(preReleaseCall(both)).toEqual({ cycle: pre, notReady: 4 });
    expect(preReleaseCall({ cycles: [pre], readiness: null } as unknown as CycleView)).toEqual({ cycle: pre, notReady: null });
    expect(preReleaseCall({ cycles: [{ ...pre, done: true }, cycle] } as unknown as CycleView)).toBeNull();
  });

  it('skips what the player put off with Not now', () => {
    expect(nextStep(null, doNow, new Set(), key)).toMatchObject({ kind: 'issue', index: 1, total: 2 });
    expect(nextStep(null, doNow, new Set(['A']), key)).toMatchObject({ kind: 'issue', index: 2 });
    expect(nextStep(cycle, doNow, new Set(['cycle:u1:doctor', 'A', 'B']), key)).toBeNull();
  });
});

it('offers one repair for a shared server copy outside the build instead of waiting on the author', () => {
  const refresh = issue('compatible_copy_unneeded', 'Viewpoint', 'act', { variant: 'server_range' });
  const all = [viewpoint, ...['A','B','C','D','D','E','E','E'].map(needs), refresh];
  expect(modsVerdict(all)).toEqual({ stops: 1, todo: 0 });
  expect(diagGroups(all).groups.doNow).toEqual([refresh]);
  expect(diagGroups(all).waits).toEqual([]);
  expect(playBlockers(all)).toHaveLength(8);
});