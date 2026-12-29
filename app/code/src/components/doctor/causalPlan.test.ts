import { describe, expect, it } from 'vitest';
import type { HealthIssue, HealthReport, ModInfo } from '../../types';
import { evidenceOf } from './causalPlan';
import { causalWords } from './causalWords';
import { planFor } from './doctorPlan';
import { previewSteps } from './planExecution';

const mods = ['Addon', 'Mid', 'Base', 'Lib'].map((mod_id, i) => ({
  mod_id, dependencies: [['Mid', 'Lib'], ['Base'], [], []][i], enabled: i !== 3,
} as ModInfo));
const optional: HealthIssue = {
  code: 'dependency_not_enabled', severity: 'warning', message: 'Lib', mod_id: 'Addon', related: ['Lib'],
  class: { state: 'recommended', certainty: 'rule', auto_fix: true, scope: 'combo' },
  fixes: [{ action: 'enable_mod', mod_id: 'Lib' }],
};
const missing: HealthIssue = {
  code: 'missing_dependency', severity: 'error', message: 'Missing', mod_id: 'Base', related: [], fixes: [],
  class: { state: 'act', certainty: 'rule', auto_fix: false, scope: 'mod' },
};
const plan = (...issues: HealthIssue[]) => planFor({ issues } as HealthReport, mods)!;

describe('reasoning about a review step', () => {
  it('traces a blocker across active dependencies and recomputes after a check', () => {
    const group = plan(optional, missing)[1];
    expect(group.reasoning).toEqual({ test: 'prerequisite', chain: ['Addon', 'Mid', 'Base'], related: missing });
    expect(previewSteps([group], mods, true).fixes).toEqual([]);
    const fresh = plan(optional);
    expect(fresh[0].reasoning?.test).toBe('implicit');
    expect(previewSteps(fresh, mods, true).fixes).toEqual(optional.fixes);
  });
  it('does not connect unrelated errors or make a diagnosis from a report alone', () => {
    const group = plan(optional, { ...missing, mod_id: 'Other' })[1];
    expect(group.reasoning?.related).toBeUndefined();
    expect(evidenceOf({ ...optional, class: undefined })).toBe('unknown');
    for (const certainty of ['seen', 'suspicion', 'verified'] as const) {
      const list = plan({ ...optional, class: { ...optional.class!, certainty } });
      expect(previewSteps(list, mods, true).fixes).toEqual([]);
    }
  });
  it('keeps a competing blocker visible and prevents blind changes', () => {
    const blocked = { ...missing, mod_id: 'Addon' };
    const group = plan(optional, blocked)[1];
    expect(group.reasoning?.related).toBe(blocked);
    expect(group.reviewOnly).toBe(true);
  });
  it('offers distinct localized checks without missing translations', () => {
    const strings = ['en', 'es-AR', 'fr', 'de', 'pt-BR', 'zh-CN', 'ru'].map(causalWords);
    for (const k of Object.keys(strings[0]) as (keyof typeof strings[0])[]) {
      expect(new Set(strings.map(s => s[k])).size).toBe(7);
      expect(strings.every(s => s[k].trim())).toBe(true);
    }
  });
});
