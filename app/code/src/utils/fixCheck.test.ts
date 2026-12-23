import { describe, expect, it } from 'vitest';
import type { HealthIssue, SaveSummary } from '../types';
import type { Check } from '../services/didItWork';
import { isWaiting } from '../services/didItWork';
import { appCannotTell, bannerState, fixTarget, fixUndo, nextIdeaFor, recentlyFixed, settleChecks, staleChecking, stillReason, stillThere, trackFix, undoOf } from './fixCheck';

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

describe('a fix is tracked before the game is asked about', () => {
  const target = fixTarget(issue('learned_issue', 'seen'), { action: 'disable_mod', mod_id: 'Night' }, 'k', 100);
  const io = (open: Promise<boolean>) => {
    const calls: string[] = [];
    return {
      calls,
      add: async () => void calls.push('add'),
      gameOpen: () => open.then((o) => (calls.push('asked'), o)),
      markOpen: async () => void calls.push('open'),
    };
  };

  it('adds the check at once, whether or not the game answers', () => {
    const x = io(new Promise(() => undefined));
    void trackFix([{ target, ask: true }], x);
    expect(x.calls).toEqual(['add']);
  });

  it('marks it made with the game open only after it is added, and only when the game was open', async () => {
    const open = io(Promise.resolve(true));
    await trackFix([{ target, ask: true }], open);
    expect(open.calls).toEqual(['add', 'asked', 'open']);
    const closed = io(Promise.resolve(false));
    await trackFix([{ target, ask: true }], closed);
    expect(closed.calls).toEqual(['add', 'asked']);
  });
});

describe('the next idea after a fix that did not help', () => {
  const off = { action: 'disable_mod', mod_id: 'Night' } as const;
  it('a second fix is offered; with none, it says no other fix is known; a finding gone sends to the Monitor', () => {
    expect(nextIdeaFor(issue('x', 'rule'), [off, { action: 'enable_mod', mod_id: 'Day' }])).toBe('other_fix');
    expect(nextIdeaFor(issue('x', 'rule'), [off])).toBe('none_known');
    expect(nextIdeaFor(undefined, [])).toBe('monitor');
  });
});

describe('"still there": the reason, only when the app can tell', () => {
  const save = (world: string, modified: number, mods: string[]) => ({ id: `Sandbox/${world}`, mode: 'Sandbox', world, modified, mods }) as unknown as SaveSummary;
  const still = (action: string, extra: Record<string, string> = {}) => check('k', 'still', { target: { kind: 'fix', code: 'learned_issue', mod_id: 'Night', extra: { issue_key: 'k', action, ...extra } } });

  it('the game was open when the fix was made', () => {
    expect(stillReason(still('disable_mod', { game_open: '1' }), [], true)).toEqual({ kind: 'gameOpen' });
  });

  it('a game played since the fix was not the one left open', () => {
    const played = { ...still('disable_mod', { game_open: '1' }), played: 1 };
    expect(stillReason(played, [], true)).toBeNull();
    expect(stillReason(played, [save('Riverside', 150, ['Night'])], true)).toEqual({ kind: 'saveList', save: 'Riverside' });
  });

  it('the save played since keeps its own list without the change', () => {
    expect(stillReason(still('disable_mod'), [save('Old', 50, []), save('Riverside', 150, ['Night'])], true)).toEqual({ kind: 'saveList', save: 'Riverside' });
    expect(stillReason(still('enable_mod'), [save('Riverside', 150, ['Day'])], true)).toEqual({ kind: 'saveList', save: 'Riverside' });
  });

  it('only for a finding read from what the game ran: a rule about the list is not explained by either', () => {
    expect(stillReason(still('disable_mod', { game_open: '1' }), [], false)).toBeNull();
    expect(stillReason(still('disable_mod'), [save('Riverside', 150, ['Night'])], false)).toBeNull();
  });

  it('otherwise no guessed cause', () => {
    expect(stillReason(still('disable_mod'), [save('Riverside', 150, [])], true)).toBeNull();
    expect(stillReason(still('disable_mod'), [save('Riverside', 50, ['Night'])], true)).toBeNull();
    expect(stillReason(still('move_before'), [save('Riverside', 150, ['Night'])], true)).toBeNull();
    expect(stillReason(still('disable_mod'), [], true)).toBeNull();
  });

  it('a save that lists no mods has no list of its own to blame', () => {
    expect(stillReason(still('enable_mod'), [save('Riverside', 150, [])], true)).toBeNull();
  });
});
