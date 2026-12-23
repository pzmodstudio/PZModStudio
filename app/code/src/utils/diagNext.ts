import type { HealthIssue } from '../types';
import type { Cycle, CycleView } from '../components/whatsnew/cycle/cycleApi';
import { currentStep, isStepCycle, notReadyFor, progress } from '../components/whatsnew/cycle/cycle';
import { playBlockers, stopsPlay } from './playGate';
import { diagGroups } from './diagGroups';
import type { Check } from '../services/didItWork';
import { huntKey } from './huntAfterNo';

export type TopVerdict =
  | { kind: 'cycle'; cycle: Cycle; left: number; stops: number }
  | { kind: 'stops'; count: number }
  | { kind: 'clear'; todo: number }
  | { kind: 'checking' }
  | { kind: 'unknown' };

export interface ModsVerdict {
  stops: number;
  todo: number;
}

export const modsVerdict = (issues: HealthIssue[]): ModsVerdict => ({
  stops: playBlockers(issues).length,
  todo: diagGroups(issues).groups.doNow.filter((i) => !stopsPlay(i)).length,
});

export type NextStep =
  | { kind: 'cycle'; cycle: Cycle; stepId: string; key: string }
  | { kind: 'issue'; issue: HealthIssue; index: number; total: number; key: string }
  | { kind: 'hunt'; check: Check; key: string }
  | null;

export const openCycle = (view: CycleView | null): Cycle | null =>
  view?.cycles.find((c) => isStepCycle(c) && currentStep(c)?.state === 'current') ?? null;

export interface PreReleaseCall {
  cycle: Cycle;
  notReady: number | null;
}

export const preReleaseCall = (view: CycleView | null): PreReleaseCall | null => {
  const cycle = view?.cycles.find((c) => c.kind === 'pre_release' && !c.done);
  return cycle ? { cycle, notReady: notReadyFor(view?.readiness ?? null, cycle.version) } : null;
};

const leads = (cycle: Cycle | null): cycle is Cycle => !!cycle && cycle.kind !== 'pre_release';

export const topVerdict = (mods: ModsVerdict | null, cycle: Cycle | null, checking: boolean): TopVerdict => {
  if (leads(cycle)) {
    const p = progress(cycle);
    return { kind: 'cycle', cycle, left: Math.max(1, p.total - p.done), stops: mods?.stops ?? 0 };
  }
  if (!mods) return { kind: checking ? 'checking' : 'unknown' };
  return mods.stops > 0 ? { kind: 'stops', count: mods.stops } : { kind: 'clear', todo: mods.todo };
};

export const cycleStepKey = (c: Cycle, stepId: string) => `cycle:${c.key}:${stepId}`;

export const nextStep = (cycle: Cycle | null, doNow: HealthIssue[], notNow: ReadonlySet<string>, keyOf: (i: HealthIssue) => string, hunt: Check | null = null): NextStep => {
  const step = leads(cycle) ? currentStep(cycle) : null;
  if (leads(cycle) && step && !notNow.has(cycleStepKey(cycle, step.id))) return { kind: 'cycle', cycle, stepId: step.id, key: cycleStepKey(cycle, step.id) };
  const index = doNow.findIndex((i) => !notNow.has(keyOf(i)));
  if (index >= 0) return { kind: 'issue', issue: doNow[index], index: index + 1, total: doNow.length, key: keyOf(doNow[index]) };
  return hunt && !notNow.has(huntKey(hunt)) ? { kind: 'hunt', check: hunt, key: huntKey(hunt) } : null;
};
