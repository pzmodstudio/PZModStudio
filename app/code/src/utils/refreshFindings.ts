import type { HealthIssue, HealthReport } from '../types';

export const needsFileScan = ({ code }: HealthIssue) =>
  /^(api_missing$|mod_storage_name$|file_conflict|function_|security_|script_definition_|translation_|tiledef_clash$)/.test(code);

export const refreshFindings = (previous: HealthReport, quick: HealthReport): HealthReport | null => {
  if (previous.partial || previous.active_count !== quick.active_count || previous.game_version !== quick.game_version ||
      previous.judged?.build.key !== quick.judged?.build.key) return null;
  const issues = [...quick.issues.filter((issue) => !needsFileScan(issue)), ...previous.issues.filter(needsFileScan)];
  return {
    ...previous, ...quick, issues, incomplete: previous.incomplete, partial: false,
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
  };
};

export type FindingResult = 'same' | 'updated' | 'gone' | 'scan' | 'failed';

export const findingResult = (before: HealthIssue[], after: HealthReport | null): FindingResult => {
  if (!after || after.partial || before.some(needsFileScan)) return 'scan';
  const current = after.issues.filter((i) => before.some((b) => b.code === i.code && b.mod_id === i.mod_id));
  if (!current.length) return 'gone';
  return before.every((b) => current.some((i) => i.message === b.message && i.state === b.state &&
    JSON.stringify(i.fixes) === JSON.stringify(b.fixes))) ? 'same' : 'updated';
};
