import type { Check } from '../services/didItWork';

const HUNT_CODES = new Set(['learned_issue', 'community_known_issue']);

export interface HuntFacts {
  otherFix: (c: Check) => boolean;
  doctorOutOfIdeas: boolean;
  huntDoneFrom?: number | null;
}

const crashStep = (c: Check) => c.target.kind === 'step' && c.target.extra?.symptom === 'crash';

export const huntsAfterNo = (c: Check, facts: HuntFacts): boolean =>
  c.answer === 'no' &&
  !(facts.huntDoneFrom != null && facts.huntDoneFrom >= c.answered_at) &&
  ((c.target.kind === 'fix' && HUNT_CODES.has(c.target.code) && !facts.otherFix(c)) || (crashStep(c) && facts.doctorOutOfIdeas));

export const huntCheck = (checks: Check[], facts: HuntFacts): Check | null =>
  checks.filter((c) => huntsAfterNo(c, facts)).sort((a, b) => b.answered_at - a.answered_at)[0] ?? null;

export const huntShown = (checks: Check[], facts: HuntFacts, canStart: boolean, showing: Check | null): Check | null => {
  const now = canStart ? huntCheck(checks, facts) : null;
  if (now || !showing) return now;
  const same = checks.find((c) => c.id === showing.id);
  const ended = same != null && facts.huntDoneFrom != null && facts.huntDoneFrom >= same.answered_at;
  return ended && huntsAfterNo(same, { ...facts, huntDoneFrom: null }) ? same : null;
};

export const huntKey = (c: Check) => `hunt:${c.id}`;

export const askedInList = (c: Check): boolean =>
  (c.target.kind === 'fix' || c.target.kind === 'step') && c.ask && !c.answer && c.recheck !== 'checking' && c.played >= 1;
