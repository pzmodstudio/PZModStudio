import type { HealthIssue } from '../types';
import type { Cycle, CycleView } from '../components/whatsnew/cycle/cycleApi';
import { currentStep, progress } from '../components/whatsnew/cycle/cycle';

export type TopVerdict =
  | { kind: 'cycle'; cycle: Cycle; left: number }
  | { kind: 'todo'; count: number }
  | { kind: 'play' }
  | { kind: 'checking' }
  | { kind: 'unknown' };

export type NextStep =
  | { kind: 'cycle'; cycle: Cycle; stepId: string; key: string }
  | { kind: 'issue'; issue: HealthIssue; index: number; total: number; key: string }
  | null;

export const openCycle = (view: CycleView | null): Cycle | null =>
  view?.cycles.find((c) => !c.done && currentStep(c)?.state === 'current') ?? null;

export const topVerdict = (doNow: number, cycle: Cycle | null, hasReport: boolean, checking: boolean): TopVerdict => {
  if (cycle) {
    const p = progress(cycle);
    return { kind: 'cycle', cycle, left: Math.max(1, p.total - p.done) };
  }
  if (!hasReport) return { kind: checking ? 'checking' : 'unknown' };
  return doNow > 0 ? { kind: 'todo', count: doNow } : { kind: 'play' };
};

export const cycleStepKey = (c: Cycle, stepId: string) => `cycle:${c.key}:${stepId}`;

export const nextStep = (cycle: Cycle | null, doNow: HealthIssue[], notNow: ReadonlySet<string>, keyOf: (i: HealthIssue) => string): NextStep => {
  const step = cycle ? currentStep(cycle) : null;
  if (cycle && step && !notNow.has(cycleStepKey(cycle, step.id))) return { kind: 'cycle', cycle, stepId: step.id, key: cycleStepKey(cycle, step.id) };
  const index = doNow.findIndex((i) => !notNow.has(keyOf(i)));
  return index < 0 ? null : { kind: 'issue', issue: doNow[index], index: index + 1, total: doNow.length, key: keyOf(doNow[index]) };
};
