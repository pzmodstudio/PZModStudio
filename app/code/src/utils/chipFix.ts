import { HealthFix, HealthIssue, IssueState } from '../types';
import { UiMode, fixShownIn } from './uiMode';
import { mayLead, offerable } from './healthFix';

export function chipFix(issue: HealthIssue, state: IssueState, mode: UiMode): HealthFix | undefined {
  if (state !== 'act' && state !== 'recommended') return undefined;
  const first = issue.fixes.find((f) => offerable(f));
  return first && mayLead(issue, first) && fixShownIn(mode, first) ? first : undefined;
}
