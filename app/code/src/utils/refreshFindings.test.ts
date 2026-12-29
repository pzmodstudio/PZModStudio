import { describe, expect, it } from 'vitest';
import type { HealthIssue, HealthReport } from '../types';
import { findingResult, refreshFindings } from './refreshFindings';

const finding = (code: string, message = code): HealthIssue => ({
  code, message, mod_id: 'Example', related: [], severity: 'warning', fixes: [],
});
const report = (issues: HealthIssue[]): HealthReport => ({
  active_count: 2, game_version: '42.23', errors: 0, warnings: issues.length, issues,
});

describe('Doctor recommendation review', () => {
  it('refreshes the active rules and preserves the results that require a full scan', () => {
    const files = ['script_definition_stale', 'file_conflict', 'security_java', 'api_missing', 'translation_stale', 'function_overridden'].map((code) => finding(code));
    const stale = finding('workshop_copy_stale');
    const java = { ...finding('java_link_broken'), severity: 'info' as const };
    const before = { ...report([stale, ...files]), incomplete: ['api_lint'] };
    const updated = refreshFindings(before, report([java, finding('security_java', 'different server')]));
    expect(updated?.issues).toEqual([java, ...files]);
    expect(updated?.warnings).toBe(files.length);
    expect(updated?.incomplete).toEqual(['api_lint']);
    expect(findingResult([stale], updated)).toBe('gone');
    expect(findingResult(files, updated)).toBe('scan');
    expect(findingResult([java], updated)).toBe('same');
    expect(findingResult([finding('java_link_broken', 'different')], updated)).toBe('updated');
  });
  it('does not treat missing information or a changed target as resolution', () => {
    const previous = report([finding('missing_mod')]);
    expect(refreshFindings(previous, { ...report([]), game_version: '42.22' })).toBeNull();
    expect(refreshFindings(previous, { ...report([]), active_count: 1 })).toBeNull();
    expect(refreshFindings({ ...previous, partial: true }, report([]))).toBeNull();
    expect(findingResult(previous.issues, null)).toBe('scan');
  });
});
