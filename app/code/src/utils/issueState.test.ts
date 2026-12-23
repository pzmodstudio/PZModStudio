import { describe, expect, it } from 'vitest';
import { dismissShown, scopeOfIssue } from './issueState';
import type { HealthFix } from '../types';

describe('whose problem a finding is', () => {
  it("takes the backend's scope, and says the player's own mod as theirs", () => {
    const cls = { state: 'act' as const, scope: 'mod' as const, certainty: 'rule' as const, auto_fix: false };
    expect(scopeOfIssue({ code: 'brand_new_code', class: cls })).toBe('mod');
    expect(scopeOfIssue({ code: 'brand_new_code', own_mod: true, class: cls })).toBe('own');
    // A group of rows not all the player's own: "the mod", though one row's class said "own".
    expect(scopeOfIssue({ code: 'brand_new_code', own_mod: false, class: { ...cls, scope: 'own' } })).toBe('mod');
    expect(scopeOfIssue({ code: 'brand_new_code', class: { ...cls, scope: null } })).toBeNull();
  });
  it('works it out from the code for older data', () => {
    expect(scopeOfIssue({ code: 'missing_dependency' })).toBe('combo');
    expect(scopeOfIssue({ code: 'require_cycle', own_mod: true })).toBe('own');
  });
});

describe('a known issue\'s "no longer happens" in a group', () => {
  const dismiss = { action: 'dismiss_known_issue', id: 'k1' } as unknown as HealthFix;
  it('is drawn on a row that wants something done, never on one only worth knowing', () => {
    expect(dismissShown('recommended', [dismiss])).toBe(dismiss);
    expect(dismissShown('info', [dismiss])).toBeUndefined();
    expect(dismissShown('handled', [dismiss])).toBeUndefined();
  });
});
