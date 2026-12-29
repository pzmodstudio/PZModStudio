import { describe, expect, it, vi } from 'vitest';
import type { Check } from './didItWork';
import { openStep, progress, receipts, receiptTarget, recordDoctorAction, scopedChecks, ticket } from './doctorFollowThrough';

const scope = { dir: 'Z', id: 'first', name: 'Profile' };

describe('profile follow-up', () => {
  it('never treats a visit or an annotation as a tested solution', () => {
    for (const command of ['doctor_annotation_cmd', 'nav']) {
      recordDoctorAction(scope, command, {}, 'test', 'none');
    }
    expect(receipts(scope)).toEqual([]);
    expect(progress('', false, true)).toBe('suggested');
    expect(progress('', true, false)).toBe('applied');
    expect(progress('', true, true)).toBe('awaiting');
    expect(progress('unsure', true, true)).toBe('inconclusive');
    expect(progress('yes', true, true)).toBe('resolved');
    expect(progress('no', true, true)).toBe('persistent');
    expect(progress('yes', true, true, true)).toBe('undone');
  });

  it('keeps plan and card receipts across reload, undoing only the matching backup', async () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => values.set(k, v), getItem: (k: string) => values.get(k), removeItem: (k: string) => values.delete(k) });
    try {
      recordDoctorAction(scope, 'apply_doctor_plan_cmd', {}, 'Enable', 'backup/1');
      recordDoctorAction(scope, 'doctor_toggle_cmd', {}, 'Disable', 'backup/2');
      recordDoctorAction(scope, 'undo_doctor_change_cmd', { folder: 'backup/2' }, 'Disable', 'backup/3');
      const { saveSuggestion } = await import('./doctorFollowThrough');
      saveSuggestion(scope, ['memory']);
      vi.resetModules();
      const loaded = await import('./doctorFollowThrough');
      expect(loaded.readSuggestion(scope)).toEqual(['memory']);
      expect(loaded.readSuggestion({ ...scope, id: 'second' })).toBeNull();
      loaded.saveSuggestion(scope, null);
      expect(loaded.readSuggestion(scope)).toBeNull();
      const list = loaded.receipts(scope);
      expect(list.map(r => [r.label, r.undone])).toEqual([['Disable', true], ['Enable', false]]);
      expect(loaded.receipts({ ...scope, id: 'second' })).toEqual([]);
      expect(loaded.receipts({ ...scope, dir: 'Y' })).toEqual([]);
      const target = receiptTarget(scope.id, list[0]);
      expect(JSON.stringify(target)).not.toContain('backup/');
      expect(ticket(list[0])).toBe('2');
      expect(scopedChecks([{ target } as Check], scope.id, list)).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('resumes only an unanswered guided change in this profile', () => {
    const step: Check = { id: '1', ask: true, at: 1, recheck: '', answered_at: 0, checked_at: 0, answer: '', played: 0, brain: '',
      target: { kind: 'step', code: 'memory', mod_id: '', extra: { profile: 'a' } } };
    const list = [step, { ...step, at: 3, target: { ...step.target, code: 'profile_change' } }, { ...step, at: 2, answer: 'unsure' as const }];
    expect(openStep(scopedChecks(list, 'a'))).toBe(step);
    expect(openStep(scopedChecks(list, 'b'))).toBeUndefined();
  });
});
