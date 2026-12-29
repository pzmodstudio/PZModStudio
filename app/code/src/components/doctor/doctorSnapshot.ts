import type { HealthIssue, HealthReport, ModInfo } from '../../types';
import { STATE_ORDER, issueStateOf } from '../../utils/issueState';
import { YOUR_CALL_CODES } from '../../utils/fixAll';
import { offeredFixes } from '../health/healthFixes';

export const doctorConflict = (issue: HealthIssue) =>
  /^(file_conflict|script_definition|translation|definition)/.test(issue.code) || YOUR_CALL_CODES.has(issue.code);

export function doctorSnapshot(mods: ModInfo[], report: HealthReport) {
  const ordered = [...report.issues].sort((a,b) => STATE_ORDER.indexOf(issueStateOf(a)) - STATE_ORDER.indexOf(issueStateOf(b)));
  const data = {
    incomplete: !!report.incomplete?.length,
    mods: mods.map(m => ({
      id: m.mod_id, name: m.name, enabled: m.enabled, missing: !!m.not_installed,
      requires: m.dependencies ?? [], incompatible: m.incompatible ?? [],
    })),
    findings: ordered.map(i => ({
      code: i.code, state: issueStateOf(i), certainty: i.class?.certainty ?? 'unknown',
      owner: i.mod_id, related: i.related ?? [], conflict: doctorConflict(i),
      options: issueStateOf(i) === 'handled' ? [] : offeredFixes(i, mods, { kind: 'profile' }).fixes.map(f => f.action),
    })),
  };
  return { data, ordered };
}

export const toolWord: Record<string, number> = {
  get_game_status: 30, brain_overview: 31, profile_mods: 36, profile_dependencies: 37, doctor_conflicts: 38, doctor_findings: 39,
};
