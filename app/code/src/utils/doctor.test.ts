import { describe, expect, it } from 'vitest';
import type { HealthIssue, TranslatedErrorCard } from '../types';
import type { Check } from '../services/didItWork';
import { afterStepAnswer, doctorStep, outOfIdeasFrom, pointsToNextStep } from './doctor';

const act: HealthIssue = { severity: 'error', state: 'act', code: 'missing_dependency', mod_id: 'A', message: 'A needs B', fixes: [], related: [] };
const card = (mod_name: string, severity: 'EXCEPTION' | 'WARNING' = 'EXCEPTION', extra: Partial<TranslatedErrorCard> = {}): TranslatedErrorCard =>
  ({ id: mod_name, raw_error: 'x', title: 't', explanation: '', recommended_action: '', mod_name, severity, ...extra }) as TranslatedErrorCard;
const none = { issues: [], cards: [], outOfMemory: 0, windowsLow: 0, tried: [] };

describe("the Doctor's next step for a game that crashes", () => {
  it('fixes what the list breaks first', () => {
    expect(doctorStep({ ...none, issues: [act], cards: [card('M')] }).kind).toBe('health');
  });

  it('then the mod an exception names, one at a time; warnings, other logs and the player\'s own mod are not blamed', () => {
    const cards = [card('Warned', 'WARNING'), card('Server', 'EXCEPTION', { log: 'server' }), card('Mine', 'EXCEPTION', { own_mod: true }), card('M1'), card('M2')];
    const first = doctorStep({ ...none, issues: [act], cards, tried: ['health'] });
    expect(first.kind === 'blamed' && first.mod).toBe('M1');
    const second = doctorStep({ ...none, cards, tried: ['health', 'blamed:M1'] });
    expect(second.kind === 'blamed' && second.mod).toBe('M2');
  });

  it('then the memory, then says it does not know', () => {
    expect(doctorStep({ ...none, windowsLow: 2 }).kind).toBe('memory');
    expect(doctorStep({ ...none, windowsLow: 2, tried: ['memory'] }).kind).toBe('unknown');
    expect(doctorStep(none).kind).toBe('unknown');
  });

  it('a game that ran out of memory is about the memory before any mod an error names', () => {
    expect(doctorStep({ ...none, cards: [card('M1')], outOfMemory: 1 }).kind).toBe('memory');
    expect(doctorStep({ ...none, cards: [card('M1')], windowsLow: 1 }).kind).toBe('memory');
    const after = doctorStep({ ...none, cards: [card('M1')], windowsLow: 1, tried: ['memory'] });
    expect(after.kind === 'blamed' && after.mod).toBe('M1');
  });
});

describe('one Doctor voice', () => {
  const health = doctorStep({ ...none, issues: [act] });
  it('on the page, the list step points to Next step when that card already shows something to do', () => {
    expect(pointsToNextStep(health, true, true)).toBe(true);
  });
  it('speaks for itself in the window, with no Next step, or on any other step', () => {
    expect(pointsToNextStep(health, false, true)).toBe(false);
    expect(pointsToNextStep(health, true, false)).toBe(false);
    expect(pointsToNextStep(doctorStep({ ...none, windowsLow: 1 }), true, true)).toBe(false);
  });
});

describe('out of ideas, read from the steps the Doctor stored', () => {
  const stepCheck = (answer: Check['answer'], answered_at: number, tried: string, symptom = 'crash'): Check => ({
    id: `step|${tried}`, target: { kind: 'step', code: 'x', mod_id: '', extra: { symptom, tried } }, at: 1, recheck: '', checked_at: 0, ask: true, answer, answered_at, played: 1, brain: '',
  });

  it('is out once the latest step was answered No and no step is left to offer', () => {
    expect(outOfIdeasFrom([stepCheck('no', 5, 'health,memory')], { ...none, windowsLow: 2 })).toBe(true);
  });

  it('is not out while a step is left, after a Yes, or for another symptom', () => {
    expect(outOfIdeasFrom([stepCheck('no', 5, 'health')], { ...none, windowsLow: 2 })).toBe(false);
    expect(outOfIdeasFrom([stepCheck('no', 5, 'memory'), stepCheck('yes', 6, 'memory')], { ...none, windowsLow: 2 })).toBe(false);
    expect(outOfIdeasFrom([stepCheck('no', 5, 'memory', 'slow')], { ...none, windowsLow: 2 })).toBe(false);
    expect(outOfIdeasFrom([], none)).toBe(false);
  });
});

describe('an answer given in Did it work closes the step it asked about', () => {
  it('Yes starts over; No and Not sure go on to the next step; no answer keeps it open', () => {
    expect(afterStepAnswer('yes')).toBe('startOver');
    expect(afterStepAnswer('no')).toBe('nextStep');
    expect(afterStepAnswer('unsure')).toBe('nextStep');
    expect(afterStepAnswer('')).toBeNull();
  });
});
