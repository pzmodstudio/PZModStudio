import { describe, it, expect } from 'vitest';
import type { HealthIssue, HealthReport, ModInfo } from '../../types';
import { planFor } from './doctorPlan';
import { previewSteps } from './planExecution';

const mods = ['A', 'B', 'C', 'D'].map(mod_id => ({ mod_id, enabled: mod_id !== 'C' } as ModInfo));
const enable: HealthIssue = {
  mod_id: 'A', state: 'recommended', severity: 'warning', code: 'dependency_not_enabled', related: ['C'], message: 'C',
  class: { state: 'recommended', auto_fix: true, certainty: 'rule', scope: 'mod' },
  fixes: [{ action: 'enable_mod', mod_id: 'C' }],
};
const move: HealthIssue = { ...enable, mod_id: 'D', code: 'load_after_order', fixes: [{ action: 'move_before', mod_id: 'D', before: 'A' }] };
const plan = (...issues: HealthIssue[]) => planFor({ issues } as HealthReport, mods)!;

describe('doctor execution', () => {
  it('previews a group or the eligible prefix without changing the profile', () => {
    const list = plan(enable, move);
    expect(previewSteps(list, mods, false).expected).toEqual(['A', 'B', 'C', 'D']);
    expect(previewSteps(list, mods, true).expected).toEqual(['D', 'A', 'B', 'C']);
    expect(mods[2].enabled).toBe(false);
    expect(previewSteps(plan(enable, enable), mods, true).fixes).toHaveLength(1);
  });
  it('never crosses a manual step, past failure, cycle or uncertain finding', () => {
    const middle = plan({ ...enable, code: 'learned_issue', fixes: [] })[0];
    const [a,b] = plan(enable, move);
    expect(previewSteps([a, middle, b], mods, true).fixes).toEqual(enable.fixes);
    for (const first of [{ ...a, previous: true }, { ...a, reason: 'cycle' as const }, ...plan({ ...enable, class: { ...enable.class!, certainty: 'suspicion' } }), ...plan({ ...enable, class: undefined })]) {
      expect(previewSteps([first, b], mods, true).fixes).toEqual([]);
    }
  });
  it('rejects missing targets, packages and ambiguous alternatives', () => {
    for (const mod_id of ['Z_PZModStudio_Test', 'Absent']) {
      expect(previewSteps(plan({ ...enable, fixes: [{ action: 'enable_mod', mod_id }] }), [...mods, { mod_id: 'Z_PZModStudio_Test', enabled: false } as ModInfo], true).fixes).toEqual([]);
    }
    expect(previewSteps(plan({ ...enable, fixes: [...enable.fixes, ...move.fixes] }), mods, true).fixes).toEqual([]);
  });
});
