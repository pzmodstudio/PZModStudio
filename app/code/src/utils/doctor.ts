import type { HealthIssue, TranslatedErrorCard } from '../types';
import type { Check } from '../services/didItWork';
import { issueStateOf } from './issueState';

export type DoctorStep =
  | { kind: 'health'; id: string; issue: HealthIssue; count: number }
  | { kind: 'blamed'; id: string; mod: string; card: TranslatedErrorCard }
  | { kind: 'memory'; id: string; outOfMemory: number; windowsLow: number }
  | { kind: 'unknown'; id: string };

export interface DoctorInput {
  issues: HealthIssue[];
  /** The game's cards of the last session (the Monitor's). */
  cards: TranslatedErrorCard[];
  outOfMemory: number;
  windowsLow: number;
  /** Steps already tried (their ids): each is offered once. */
  tried: string[];
}

export const doctorStep = (input: DoctorInput): DoctorStep => {
  const tried = new Set(input.tried);
  const act = input.issues.filter((i) => issueStateOf(i) === 'act');
  if (act.length > 0 && !tried.has('health')) return { kind: 'health', id: 'health', issue: act[0], count: act.length };
  if ((input.outOfMemory > 0 || input.windowsLow > 0) && !tried.has('memory')) {
    return { kind: 'memory', id: 'memory', outOfMemory: input.outOfMemory, windowsLow: input.windowsLow };
  }
  for (const card of input.cards) {
    if (card.log || card.severity !== 'EXCEPTION' || !card.mod_name || card.own_mod) continue;
    const id = `blamed:${card.mod_name}`;
    if (!tried.has(id)) return { kind: 'blamed', id, mod: card.mod_name, card };
  }
  return { kind: 'unknown', id: 'unknown' };
};

export const pointsToNextStep = (step: DoctorStep, embedded: boolean, nextShowsAct: boolean): boolean => step.kind === 'health' && embedded && nextShowsAct;

export const afterStepAnswer = (answer: Check['answer']): 'startOver' | 'nextStep' | null =>
  answer === 'yes' ? 'startOver' : answer ? 'nextStep' : null;

export const outOfIdeasFrom = (checks: Check[], input: Omit<DoctorInput, 'tried'>): boolean => {
  const last = checks
    .filter((c) => c.target.kind === 'step' && c.answer)
    .sort((a, b) => b.answered_at - a.answered_at)[0];
  if (!last || last.answer !== 'no' || last.target.extra?.symptom !== 'crash') return false;
  const tried = (last.target.extra?.tried ?? '').split(',').filter(Boolean);
  return tried.length > 0 && doctorStep({ ...input, tried }).kind === 'unknown';
};
