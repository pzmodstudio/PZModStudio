import { describe, expect, it } from 'vitest';
import type { HealthIssue } from '../types';
import { playBlockers, stopsPlay } from './playGate';

const issue = (code: string, extra: Partial<HealthIssue> = {}): HealthIssue => ({
  severity: 'error',
  state: 'act',
  code,
  mod_id: 'M',
  message: '',
  fixes: [],
  related: [],
  ...extra,
});

describe('playGate', () => {
  it('stops Play for what is true and serious', () => {
    expect(stopsPlay(issue('require_cycle'))).toBe(true);
    expect(stopsPlay(issue('missing_dependency'))).toBe(true);
    expect(stopsPlay(issue('zb_excluded'))).toBe(true);
    expect(stopsPlay(issue('java_link_broken', { severity: 'warning', state: 'recommended', params: { variant: 'failed' } }))).toBe(true);
  });

  it('never stops Play for merges, suspicions or nothing to do', () => {
    expect(stopsPlay(issue('file_conflict', { severity: 'warning', state: 'recommended' }))).toBe(false);
    expect(stopsPlay(issue('java_link_broken', { severity: 'warning', state: 'recommended' }))).toBe(false);
    expect(stopsPlay(issue('zb_excluded', { severity: 'warning', state: 'recommended' }))).toBe(false);
    expect(stopsPlay(issue('require_cycle', { class: { state: 'act', scope: 'mod', certainty: 'suspicion', auto_fix: false } }))).toBe(false);
    expect(stopsPlay(issue('missing_dependency', { state: 'info', severity: 'info' }))).toBe(false);
    expect(playBlockers([issue('require_cycle'), issue('file_conflict')]).map((i) => i.code)).toEqual(['require_cycle']);
  });
});
