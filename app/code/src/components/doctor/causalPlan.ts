import type { HealthIssue } from '../../types';
import type { PlanGroup } from './doctorPlan';

export function evidenceOf(issue: HealthIssue) {
  const source = issue.class?.certainty;
  switch (source) {
    case 'seen': case 'verified': case 'rule': case 'suspicion': return source;
    default: return 'unknown';
  }
}

function testFor(code: string): 'implicit' | 'order' | 'java' | 'missing' | 'stale' | 'runtime' | 'compare' {
  switch (code) {
    case 'dependency_not_enabled': return 'implicit';
    case 'load_before_order': case 'load_after_order': return 'order';
    case 'zb_excluded': return 'java';
    case 'missing_mod': case 'missing_dependency': case 'dependency_unavailable': return 'missing';
    case 'workshop_copy_stale': case 'compatible_copy_stale': case 'package_file_stale': return 'stale';
    case 'api_missing': case 'mod_storage_name': case 'function_overridden': case 'java_patch_overlap': return 'runtime';
    default: return 'compare';
  }
}

export function reasonFor(group: PlanGroup, groups: PlanGroup[], requires: Map<string, Set<string>>) {
  const test = testFor(group.issues[0].code);
  const path = new Map<string, string[]>();
  if (group.mod) path.set(group.mod, [group.mod]);
  for (const [id, chain] of path) {
    if (chain.length > 1) {
      const prerequisite = groups.find(other => other.mod === id && other.blocking);
      if (prerequisite) return { test: 'prerequisite' as const, chain, related: prerequisite.issues[0] };
    }
    for (const dep of requires.get(id) ?? []) if (!path.has(dep)) path.set(dep, [...chain, dep]);
  }
  const related = group.mod && groups.find(other => other !== group && other.mod === group.mod &&
    other.issues[0].code !== group.issues[0].code && other.blocking);
  return { test, chain: [], related: related ? related.issues[0] : undefined };
}
