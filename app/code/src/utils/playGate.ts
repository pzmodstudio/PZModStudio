import type { HealthIssue } from '../types';
import { issueStateOf } from './issueState';

const STOPS_THE_GAME = new Set(['require_cycle', 'missing_dependency', 'dependency_unavailable']);

export const stopsPlay = (i: HealthIssue): boolean => {
  if (i.class?.certainty === 'suspicion' || issueStateOf(i) === 'handled' || issueStateOf(i) === 'info') return false;
  if (STOPS_THE_GAME.has(i.code)) return true;
  if (i.code === 'zb_excluded') return i.severity === 'error';
  if (i.code === 'java_link_broken') return i.params?.variant === 'failed';
  return false;
};

export const playBlockers = (issues: HealthIssue[]): HealthIssue[] => issues.filter(stopsPlay);
