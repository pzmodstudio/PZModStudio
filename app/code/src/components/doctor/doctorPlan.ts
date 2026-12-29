import type { BrainOverview, HealthIssue, HealthReport, ModInfo } from '../../types';
import { issueStateOf } from '../../utils/issueState';
import { offeredFixes } from '../health/healthFixes';
import { evidenceOf, reasonFor } from './causalPlan';

export interface PlanGroup {
  issues: HealthIssue[];
  mod: string | null;
  blocking: boolean;
  reason: 'dependency' | 'block' | 'optional' | 'verify' | 'cycle';
  affected: string[];
  reviewOnly: boolean;
  previous: boolean;
  reasoning?: ReturnType<typeof reasonFor>;
}

export function planFor(report: HealthReport | null | undefined, mods: ModInfo[], memory?: BrainOverview | null, selected?: string) {
  if (!report || report.partial || report.incomplete?.length) return null;
  const requires = new Map<string, Set<string>>();
  const users = new Map<string, Set<string>>();
  for (const m of mods) {
    if (!m.enabled) continue;
    for (const dep of m.dependencies ?? []) {
      if (!users.has(dep)) users.set(dep, new Set());
      if (!requires.has(m.mod_id)) requires.set(m.mod_id, new Set());
      users.get(dep)!.add(m.mod_id);
      requires.get(m.mod_id)!.add(dep);
    }
  }
  const reachable = (start: string, links: Map<string, Set<string>>) => {
    const seen = new Set([start]);
    for (const current of seen) for (const id of links.get(current) ?? []) seen.add(id);
    seen.delete(start);
    return seen;
  };
  const scope = selected ? reachable(selected, requires).add(selected) : null;
  const groups = new Map<string, PlanGroup>();
  for (const issue of report.issues) {
    const state = issueStateOf(issue);
    if (state !== 'act' && state !== 'recommended') continue;
    const mod = issue.mod_id;
    if (scope && !(mod && scope.has(mod)) && !issue.related?.some(id => scope.has(id))) continue;
    const blocking = state === 'act';
    const source = evidenceOf(issue);
    const reviewOnly = source === 'suspicion' || source === 'unknown' || !offeredFixes(issue, mods, { kind: 'profile' }).fixes.some(f => !['dismiss_known_issue', 'open_workshop_page', 'keep_version'].includes(f.action));
    const key = JSON.stringify([mod, mod ? null : issue.message, issue.code, state, reviewOnly]);
    const existing = groups.get(key);
    if (existing) {
      existing.issues.push(issue);
      continue;
    }
    const affected = mod ? [...reachable(mod, users)] : [];
    const prior = mod ? memory?.fixes.filter(f => f.fix.mod_id === mod && f.fix.code === issue.code).sort((a, b) => b.fix.at - a.fix.at)[0] : undefined;
    const previous = prior?.verdict === 'not_worked';
    groups.set(key, {
      issues: [issue], mod, blocking, affected, reviewOnly, previous,
      reason: issue.code === 'require_cycle' ? 'cycle' : blocking ? 'block' : reviewOnly ? 'verify' : 'optional',
    });
  }
  const ordered: PlanGroup[] = [];
  for (const blocking of [true, false]) {
    const pending = [...groups.values()].filter(g => g.blocking === blocking);
    const targets = new Set(pending.map(g => g.mod).filter(Boolean));
    const needs = new Map(pending.map(g => [g, g.mod ? reachable(g.mod, requires) : new Set<string>()]));
    for (const g of pending) {
      if (g.reason === 'cycle' || !g.mod) continue;
      if (g.affected.some(id => needs.get(g)!.has(id))) g.reason = 'cycle';
      else if (g.affected.some(id => targets.has(id) || selected === id)) g.reason = 'dependency';
    }
    const present = new Set(pending.flatMap(g => g.mod ? [g.mod] : []));
    const depth = (g: PlanGroup) => [...needs.get(g)!].filter(id => present.has(id)).length;
    const levels = new Map(pending.map(g => [g, depth(g)]));
    ordered.push(...pending.sort((a, b) => levels.get(a)! - levels.get(b)! || Number(b.reason === 'dependency') - Number(a.reason === 'dependency')));
  }
  for (const group of ordered) {
    group.reasoning = reasonFor(group, ordered, requires);
    if (group.reasoning.related) group.reviewOnly = true;
  }
  return ordered;
}
