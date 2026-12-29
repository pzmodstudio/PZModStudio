import { describe, it, expect } from 'vitest';
import { planFor } from './doctorPlan';
import type { BrainOverview, HealthIssue, HealthReport, ModInfo } from '../../types';

const mod = (mod_id: string, ...dependencies: string[]) => ({ mod_id, dependencies, enabled: true } as ModInfo);
const mods = [mod('Addon', 'Middle'), mod('Middle', 'Base'), mod('Base'), mod('Other')];
const issue = (mod_id: string, state: HealthIssue['state'] = 'act'): HealthIssue => ({
  mod_id, state, severity: 'error', message: mod_id, code: 'missing_dependency', related: [], fixes: [],
});
const report = (...issues: HealthIssue[]) => ({ issues } as HealthReport);
const r = report(issue('Addon'), issue('Base'), issue('Other', 'recommended'));

describe('multi-step review', () => {
  it('puts prerequisites first, including transitive dependencies, and scopes the plan', () => {
    const plan = planFor(r, mods, null, 'Addon')!;
    expect(plan.map(g => g.mod)).toEqual(['Base', 'Addon']);
    expect(plan[0].reason).toBe('dependency');
    expect(plan[0].affected).toEqual(['Middle', 'Addon']);
    expect(planFor(r, mods, null, 'Other')!.map(g => g.mod)).toEqual(['Other']);
  });
  it('orders blockers before optional work and recalculates from scratch', () => {
    expect(planFor(report(issue('Base', 'recommended'), issue('Addon')), mods)![0].mod).toBe('Addon');
    expect(planFor(report(issue('Base', 'handled'), issue('Addon')), mods)![0].mod).toBe('Addon');
    expect(planFor(report(issue('Addon', 'info')), mods)).toEqual([]);
    expect(planFor({ ...r, partial: true }, mods)).toBeNull();
    expect(planFor({ ...r, incomplete: ['api_lint'] }, mods)).toBeNull();
    expect(planFor(null, mods)).toBeNull();
  });
  it('stops at a cycle and excludes the mod itself from impact', () => {
    const plan = planFor(r, [mod('Addon', 'Base'), mod('Base', 'Addon')])!;
    expect(plan[0].reason).toBe('cycle');
    expect(plan[0].affected).not.toContain(plan[0].mod);
  });
  it('groups related reports without treating dismissal as repair', () => {
    const hit = issue('Addon', 'recommended');
    hit.fixes.push({ action: 'dismiss_known_issue', mod_id: 'Addon', title: 'error' });
    const plan = planFor(report(hit, hit), mods)!;
    expect(plan).toHaveLength(1);
    expect(plan[0].issues).toHaveLength(2);
    expect(plan[0].reviewOnly).toBe(true);
  });
  it('flags an earlier failed fix for this mod and rule only', () => {
    const memory = { fixes: [{ fix: { mod_id: 'Base', code: 'missing_dependency' }, verdict: 'not_worked' }] } as unknown as BrainOverview;
    expect(planFor(r, mods, memory)!.map(g => g.previous)).toEqual([true, false, false]);
  });
});
