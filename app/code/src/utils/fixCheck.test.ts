import { describe, expect, it } from 'vitest';
import type { HealthIssue } from '../types';
import type { Check } from '../services/didItWork';
import { isWaiting } from '../services/didItWork';
import { appCannotTell, bannerState, fixTarget, fixUndo, recentlyFixed, settleChecks, staleChecking, stillThere, undoOf } from './fixCheck';

const issue = (code: string, certainty: string): HealthIssue =>
  ({ severity: 'error', code, mod_id: 'Night', message: code, fixes: [], related: [], params: {}, class: { state: 'act', scope: 'mod', certainty, auto_fix: false } }) as unknown as HealthIssue;

const check = (key: string, recheck: Check['recheck'], more: Partial<Check> = {}): Check => ({
  id: key,
  target: { kind: 'fix', code: 'x', mod_id: 'Night', extra: { issue_key: key, action: 'disable_mod', undo: 'enable_mod', undo_mod: 'Night' } },
  at: 100,
  recheck,
  checked_at: recheck === 'checking' ? 0 : 200,
  ask: false,
  answer: '',
  answered_at: 0,
  played: 0,
  brain: '',
  ...more,
});

describe('one did-it-work store', () => {
  it('keeps how to undo a switch on or off', () => {
    const t = fixTarget(issue('learned_issue', 'seen'), { action: 'disable_mod', mod_id: 'Night' }, 'k1', 100);
    expect(t.extra).toMatchObject({ action: 'disable_mod', fix_at: '100', issue_key: 'k1', undo: 'enable_mod', undo_mod: 'Night', state: 'act' });
    expect(fixUndo({ ...check('k1', 'fixed'), target: t })).toEqual({ action: 'enable_mod', mod_id: 'Night' });
    expect(undoOf({ action: 'remove_from_list', entry: 'x' })).toBeNull();
  });

  it('asks the player only when the app cannot tell', () => {
    expect(appCannotTell(issue('learned_issue', 'seen'))).toBe(true);
    expect(appCannotTell(issue('dependency_not_enabled', 'rule'))).toBe(false);
  });

  it('settles a re-check as fixed or still there', () => {
    const list = [check('gone', 'checking'), check('stays', 'checking'), check('old', 'fixed')];
    expect(settleChecks(list, new Set(['stays']))).toEqual([
      { id: 'gone', result: 'fixed' },
      { id: 'stays', result: 'still' },
    ]);
    expect(settleChecks(list, new Set(), new Set(['gone']))).toEqual([{ id: 'gone', result: 'fixed' }]);
    expect(staleChecking(list, 100 * 1000 + 6000).map((c) => c.id)).toEqual(['gone', 'stays']);
    expect(staleChecking(list, 100 * 1000)).toEqual([]);
  });

  it('holds "nothing more to do" until the re-check ends', () => {
    expect(bannerState([check('a', 'checking')], 50)).toBe('checking');
    expect(bannerState([check('a', 'fixed')], 50)).toBe('fixed');
    expect(bannerState([check('a', 'fixed'), check('b', 'still')], 50)).toBe('still');
    expect(bannerState([check('a', 'fixed')], 150)).toBeNull();
  });

  it('shows the result on the finding', () => {
    expect(recentlyFixed([check('a', 'fixed'), check('b', 'still')], 200 * 1000).map((c) => c.id)).toEqual(['a']);
    expect(recentlyFixed([check('a', 'fixed')], 200 * 1000 + 7 * 3600 * 1000)).toEqual([]);
    expect(stillThere([check('b', 'still')], 'b')?.id).toBe('b');
    expect(stillThere([check('b', 'fixed')], 'b')).toBeNull();
  });

  it('asks about a fix only after a game, and never twice', () => {
    expect(isWaiting(check('a', 'fixed', { ask: true }))).toBe(false);
    expect(isWaiting(check('a', 'fixed', { ask: true, played: 1 }))).toBe(true);
    expect(isWaiting(check('a', 'fixed', { ask: true, played: 1, answer: 'no' }))).toBe(false);
    expect(isWaiting(check('a', 'checking', { ask: true, played: 1 }))).toBe(false);
    expect(isWaiting(check('a', 'fixed', { played: 2 }))).toBe(false);
  });
});
