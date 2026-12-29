import { describe, expect, it } from 'vitest';
import type { Answer, Feedback, FeedbackTarget } from '../../services/doctorMemory';
import { observations, scoped, impact, priority, followups, type Played } from './gameplayMemory';
import { evidenceNote } from './useGameplay';
import type { TFunction } from 'i18next';

const base: FeedbackTarget = { kind: 'observation', code: 'fishing', mod_id: 'Fish', extra: { diagnostic: 'java_mod_error' } };
const play = (n: number, version = '1'): Played => ({ session: 'client|' + n, build: '42', versions: { Fish: version, Viewpoint: '2' } });
const event = (n: number, answer: Answer | '', v = '1'): Feedback => ({ at: n, target: scoped(base, play(n, v)), sessions: [], answer, app_version: '2.3' });
const state = (...rows: Feedback[]) => ({ played: play(3), records: observations(rows) });

describe('observed impact', () => {
  it('counts only the latest choice per play and removes cleared answers', () => {
    expect(impact(state(event(2, 'no'), event(2, 'no')), base)).toMatchObject({ rank: 0, no: 1 });
    expect(impact(state(event(2, 'yes'), event(2, 'no')), base)).toMatchObject({ rank: 0, no: 1, yes: 0 });
    expect(state(event(2, 'yes'), event(2, '')).records).toEqual([]);
  });
  it('keeps guesses, other contexts and unlinked answers out of decisions', () => {
    const a = event(1, 'yes');
    expect(state({ ...a, target: base }, { ...a, target: { ...a.target, kind: 'card' } }).records).toEqual([]);
    for (const played of [play(3, '2'), play(3, ''), { ...play(3), build: '43' }, { ...play(3), versions: { Fish: '1', Viewpoint: '3' } }]) {
      expect(impact({ played, records: [a] }, base)).toMatchObject({ rank: 0, yes: 0, history: [a] });
    }
    expect(impact(state(a), { ...base, mod_id: 'Other' }).yes).toBe(0);
  });
  it('keeps answers neutral when untested and raises priority on recurrence', () => {
    const e = state(event(1, 'no'), event(2, 'no'), event(3, 'unsure'));
    expect(impact(e, base)).toMatchObject({ rank: -1, no: 2, yes: 0 });
    expect(impact(state(...e.records, event(3, 'yes')), base).rank).toBe(1);
    expect(priority([0, -1, 1, 0], n => n)).toEqual([1, 0, 0, -1]);
  });
  it('asks after a version change even without the original warning, once per topic', () => {
    const e = state(event(1, 'yes', '0.8'), event(2, 'yes', '0.9'));
    expect(followups(e, [])).toHaveLength(1);
    expect(followups(e, [base])).toEqual([]);
    expect(followups({ ...e, played: play(3, '') }, [])).toEqual([]);
    expect(followups(state(event(1, 'no', '0.8')), [])).toEqual([]);
    expect(followups(state(event(1, 'yes', '0.8'), event(2, 'no')), [])).toEqual([]);
  });
  it('only adds relevant player evidence and never includes paths or session ids', () => {
    const t = ((key: string) => key) as TFunction;
    expect(evidenceNote(state(event(1, 'yes', '0.8')), base, t)).toBe('');
    expect(evidenceNote(state(event(1, 'unsure')), base, t)).toBe('');
    expect(evidenceNote(state(event(1, 'yes')), base, t)).toBe('[Fish · java_mod_error] doctorMemory.learning.report');
  });
});
