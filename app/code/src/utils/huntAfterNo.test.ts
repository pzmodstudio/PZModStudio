import { describe, expect, it } from 'vitest';
import type { Check } from '../services/didItWork';
import type { HealthIssue } from '../types';
import { askedInList, huntCheck, huntKey, huntShown, huntsAfterNo } from './huntAfterNo';
import { nextStep } from './diagNext';

const check = (id: string, kind: 'fix' | 'step' | 'card', code: string, answer: Check['answer'], extra: Record<string, string> = {}, more: Partial<Check> = {}): Check => ({
  id, target: { kind, code, mod_id: 'M', extra }, at: 10, recheck: '', checked_at: 0, ask: true, answer, answered_at: 20, played: 1, brain: '', ...more,
});
const none = { otherFix: () => false, doctorOutOfIdeas: false };

describe('a "No" leads to the culprit hunt, crash-type checks only', () => {
  it('offers it after No on a learned or community-known fix with no other known fix', () => {
    expect(huntsAfterNo(check('a', 'fix', 'learned_issue', 'no'), none)).toBe(true);
    expect(huntsAfterNo(check('b', 'fix', 'community_known_issue', 'no'), none)).toBe(true);
  });

  it('never after Yes, Not sure or no answer, on another kind of finding, or while another fix is known', () => {
    expect(huntsAfterNo(check('a', 'fix', 'learned_issue', 'yes'), none)).toBe(false);
    expect(huntsAfterNo(check('a', 'fix', 'learned_issue', 'unsure'), none)).toBe(false);
    expect(huntsAfterNo(check('a', 'fix', 'learned_issue', ''), none)).toBe(false);
    expect(huntsAfterNo(check('a', 'fix', 'missing_dependency', 'no'), none)).toBe(false);
    expect(huntsAfterNo(check('a', 'card', 'learned_issue', 'no'), none)).toBe(false);
    expect(huntsAfterNo(check('a', 'fix', 'learned_issue', 'no'), { ...none, otherFix: () => true })).toBe(false);
  });

  it('after a Doctor crash step only once the Doctor has no other step', () => {
    const crash = check('s', 'step', 'blamed:M', 'no', { symptom: 'crash' });
    expect(huntsAfterNo(crash, none)).toBe(false);
    expect(huntsAfterNo(crash, { ...none, doctorOutOfIdeas: true })).toBe(true);
    expect(huntsAfterNo(check('s', 'step', 'memory', 'no', { symptom: 'slow' }), { ...none, doctorOutOfIdeas: true })).toBe(false);
  });

  it('ends once a hunt started after the answer has ended, finished or stopped', () => {
    const no = check('a', 'fix', 'learned_issue', 'no');
    expect(huntsAfterNo(no, { ...none, huntDoneFrom: 30 })).toBe(false);
    expect(huntsAfterNo(no, { ...none, huntDoneFrom: 20 })).toBe(false);
    expect(huntsAfterNo(no, { ...none, huntDoneFrom: 10 })).toBe(true);
    expect(huntsAfterNo(no, { ...none, huntDoneFrom: null })).toBe(true);
  });

  it('keeps the hunt it was showing once that hunt ends, so its last card stays until Not now', () => {
    const no = check('a', 'fix', 'learned_issue', 'no');
    const ended = { ...none, huntDoneFrom: 30 };
    expect(huntShown([no], ended, true, no)?.id).toBe('a');
    expect(huntShown([no], ended, false, no)?.id).toBe('a');
    expect(huntShown([no], ended, true, null)).toBeNull();
    expect(huntShown([{ ...no, answer: 'yes' }], ended, true, no)).toBeNull();
    expect(huntShown([no], { ...ended, otherFix: () => true }, true, no)).toBeNull();
    expect(huntShown([], ended, true, no)).toBeNull();
    expect(huntShown([no], none, false, null)).toBeNull();
    expect(huntShown([no], none, false, no)).toBeNull();
    expect(huntShown([no], none, true, null)?.id).toBe('a');
  });

  it('takes the newest answer', () => {
    const old = check('old', 'fix', 'learned_issue', 'no', {}, { answered_at: 5 });
    const late = check('late', 'fix', 'community_known_issue', 'no', {}, { answered_at: 50 });
    expect(huntCheck([old, late], none)?.id).toBe('late');
    expect(huntCheck([], none)).toBeNull();
  });

  it('comes after the update cycle and every finding to act on, and Not now puts it off', () => {
    const hunt = check('h', 'fix', 'learned_issue', 'no');
    const act = { code: 'missing_dependency', mod_id: 'A' } as HealthIssue;
    const key = (i: HealthIssue) => i.mod_id ?? '';
    expect(nextStep(null, [act], new Set(), key, hunt)).toMatchObject({ kind: 'issue' });
    expect(nextStep(null, [], new Set(), key, hunt)).toMatchObject({ kind: 'hunt', key: huntKey(hunt) });
    expect(nextStep(null, [], new Set([huntKey(hunt)]), key, hunt)).toBeNull();
  });

  it('asks a Doctor step in Did it work only after a game, like a fix', () => {
    expect(askedInList(check('s', 'step', 'memory', '', {}, { played: 0 }))).toBe(false);
    expect(askedInList(check('s', 'step', 'memory', '', {}, { played: 1 }))).toBe(true);
    expect(askedInList(check('f', 'fix', 'x', ''))).toBe(true);
    expect(askedInList(check('c', 'card', 'x', ''))).toBe(false);
    expect(askedInList(check('f', 'fix', 'x', 'no'))).toBe(false);
  });
});
