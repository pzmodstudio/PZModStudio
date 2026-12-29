import type { HealthFix, HealthIssue, ModInfo } from '../../types';
import { applyFix } from '../../utils/healthFix';
import { safeFixPlan } from '../../utils/fixAll';
import { offeredFixes } from '../health/healthFixes';
import type { PlanGroup } from './doctorPlan';
import { evidenceOf } from './causalPlan';

type Step = Extract<HealthFix, { action: 'enable_mod' | 'move_before' }>;
const active = (mods: ModInfo[]) => mods.filter(m => m.enabled).map(m => m.mod_id);
const allowed = new Set(['dependency_not_enabled', 'load_after_order', 'load_before_order']);

export function previewSteps(groups: PlanGroup[], mods: ModInfo[], automatic: boolean) {
  const fixes: Step[] = [];
  const issues: HealthIssue[] = [];
  let next = mods;
  for (const group of groups) {
    if (group.reviewOnly || group.previous || group.reason === 'cycle') break;
    const batch: Step[] = [];
    let draft = next;
    const valid = group.issues.every(issue => {
      if (!allowed.has(issue.code) || !issue.class?.auto_fix || evidenceOf(issue) !== 'rule') return false;
      const offered = offeredFixes(issue, mods, { kind: 'profile' }).applicable;
      const fix = safeFixPlan([issue]).fixes[0];
      if (offered.length !== 1 || offered[0] !== fix || (fix.action !== 'enable_mod' && fix.action !== 'move_before')) return false;
      const target = mods.find(m => m.mod_id === fix.mod_id);
      if (!target || target.not_installed || target.loadable_on_installed_build === false || /^(Z_PZModStudio_|ZombieBuddy$|Z_ClaudeAgent$|PZModStudio_Profiler$)/.test(target.mod_id)) return false;
      if (fix.action === 'move_before' && (!target.enabled || !mods.some(m => m.mod_id === fix.before && m.enabled))) return false;
      if ([...fixes, ...batch].some(f => f.action === fix.action && f.mod_id === fix.mod_id && (f.action === 'enable_mod' || (fix.action === 'move_before' && f.before === fix.before)))) return true;
      const changed = applyFix(draft, fix);
      if (!changed) return false;
      draft = changed;
      batch.push(fix);
      return true;
    });
    if (!valid || [...fixes, ...batch].some(f => applyFix(draft, f) !== null)) break;
    fixes.push(...batch);
    issues.push(...group.issues);
    next = draft;
    if (!automatic) break;
  }
  return { fixes, issues, current: active(mods), expected: active(next) };
}
