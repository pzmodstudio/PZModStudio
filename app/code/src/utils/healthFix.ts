import { HealthFix, HealthIssue, ModInfo, STUDIO_LINK_MOD_ID } from '../types';
import { AGENT_MOD_ID } from './studioMods';
import { applyPlan, planToggle } from './planner';

const ALLOW_FIRST = /^(denied|unapproved)/;
const NEVER_OFF = new Set<string>([STUDIO_LINK_MOD_ID, AGENT_MOD_ID]);

export const offerable = (fix: HealthFix): boolean => fix.action !== 'disable_mod' || !NEVER_OFF.has(fix.mod_id);

export const mayLead = (issue: HealthIssue, fix: HealthFix): boolean =>
  fix.action !== 'disable_mod' || !(issue.own_mod || (issue.code === 'zb_excluded' && ALLOW_FIRST.test(issue.params?.variant ?? '')));

export const switchOffOffered = (card: { severity: string }, mod: ModInfo | undefined, mods: ModInfo[]): boolean =>
  card.severity !== 'WARNING' && !!mod && disableWithUsers(mods, mod.mod_id)?.users.length === 0;

export interface OffWithUsers {
  next: ModInfo[];
  users: string[];
}

export function disableWithUsers(mods: ModInfo[], modId: string): OffWithUsers | null {
  const target = mods.find((m) => m.mod_id === modId);
  if (!target || !target.enabled || NEVER_OFF.has(modId)) return null;
  const plan = planToggle(mods, modId);
  if (!plan || plan.turnOff.some((s) => NEVER_OFF.has(s.mod_id))) return null;
  return { next: applyPlan(mods, plan, true), users: plan.turnOff.map((s) => s.name) };
}

const isStudioDraftPackage = (m: ModInfo) =>
  m.mod_id.startsWith('Z_PZModStudio_') && m.mod_id !== 'Z_PZModStudio_Bridge' && m.is_packaged === false;

/**
 * Applies one of the health check's fixes to a copy of the list -- switch a mod on or off, move
 * it before another, take an entry out -- and returns the new list, or null when the fix does
 * not apply (already in place, mod not there, a draft package that cannot be switched on).
 * Fixes that act on disk or open a page are not list fixes and come back null too.
 */
export function applyFix(mods: ModInfo[], fix: HealthFix): ModInfo[] | null {
  switch (fix.action) {
    case 'enable_mod':
    case 'disable_mod': {
      const enable = fix.action === 'enable_mod';
      const target = mods.find((m) => m.mod_id === fix.mod_id);
      if (!target || target.enabled === enable || (enable && isStudioDraftPackage(target))) return null;
      return mods.map((m) => (m.mod_id === fix.mod_id ? { ...m, enabled: enable } : m));
    }
    case 'remove_from_list': {
      const next = mods.filter((m) => m.mod_id !== fix.entry);
      return next.length === mods.length ? null : next;
    }
    case 'replace_in_list': {
      // The new id takes the old entry's place, switched on; where it sat before goes.
      const target = mods.find((m) => m.mod_id === fix.mod_id);
      if (!target || !mods.some((m) => m.mod_id === fix.entry)) return null;
      return mods.filter((m) => m.mod_id !== fix.mod_id).map((m) => (m.mod_id === fix.entry ? { ...target, enabled: true } : m));
    }
    case 'move_before': {
      const from = mods.findIndex((m) => m.mod_id === fix.mod_id);
      const anchor = mods.findIndex((m) => m.mod_id === fix.before);
      if (from < 0 || anchor < 0 || from < anchor) return null;
      const next = [...mods];
      const [moved] = next.splice(from, 1);
      next.splice(anchor, 0, moved);
      return next;
    }
    default:
      return null;
  }
}
