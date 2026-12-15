import type { HealthFix, HealthIssue } from '../types';
import type { FeedbackTarget } from '../services/doctorMemory';
import type { Check, Recheck } from '../services/didItWork';
import { certaintyOf } from './certainty';
import { issueStateOf } from './issueState';

export const RECENT_MS = 6 * 3600 * 1000;

export const undoOf = (fix: HealthFix): HealthFix | null =>
  fix.action === 'enable_mod' ? { action: 'disable_mod', mod_id: fix.mod_id }
    : fix.action === 'disable_mod' ? { action: 'enable_mod', mod_id: fix.mod_id }
    : null;

export const fixUndo = (c: Check): HealthFix | null => {
  const action = c.target.extra?.undo;
  const mod = c.target.extra?.undo_mod;
  return mod && (action === 'enable_mod' || action === 'disable_mod') ? { action, mod_id: mod } : null;
};

export const appCannotTell = (issue: HealthIssue): boolean => certaintyOf(issue) === 'seen';

export const fixTarget = (issue: HealthIssue, fix: HealthFix, issueKey: string, at: number): FeedbackTarget => {
  const undo = undoOf(fix);
  const modId = ('mod_id' in fix && typeof fix.mod_id === 'string' ? fix.mod_id : '') || issue.mod_id || '';
  return {
    kind: 'fix',
    code: issue.code,
    mod_id: modId,
    key: issue.params?.key ?? null,
    extra: {
      action: fix.action,
      fix_at: String(at),
      issue_key: issueKey,
      state: issueStateOf(issue),
      ...(issue.mod_id ? { about: issue.mod_id } : {}),
      ...(undo && 'mod_id' in undo ? { undo: undo.action, undo_mod: undo.mod_id } : {}),
    },
  };
};

export const settleChecks = (checks: Check[], present: Set<string>, keys?: Set<string>): { id: string; result: Exclude<Recheck, '' | 'checking'> }[] =>
  checks
    .filter((c) => c.target.kind === 'fix' && c.recheck === 'checking' && c.target.extra?.issue_key && (!keys || keys.has(c.target.extra.issue_key)))
    .map((c) => ({ id: c.id, result: present.has(c.target.extra!.issue_key) ? 'still' : 'fixed' }));

export const staleChecking = (checks: Check[], checkedAtMs: number | null): Check[] =>
  checkedAtMs ? checks.filter((c) => c.target.kind === 'fix' && c.recheck === 'checking' && c.at * 1000 + 5000 < checkedAtMs) : [];

export const bannerState = (checks: Check[], sinceSecs: number): 'checking' | 'fixed' | 'still' | null => {
  const mine = checks.filter((c) => c.target.kind === 'fix' && c.at >= sinceSecs && c.target.extra?.issue_key);
  if (mine.length === 0) return null;
  if (mine.some((c) => c.recheck === 'checking' || c.recheck === '')) return 'checking';
  return mine.some((c) => c.recheck === 'still') ? 'still' : 'fixed';
};

export const recentlyFixed = (checks: Check[], nowMs: number): Check[] =>
  checks.filter((c) => c.target.kind === 'fix' && c.recheck === 'fixed' && c.checked_at > 0 && nowMs - c.checked_at * 1000 <= RECENT_MS && !c.answer);

export const stillThere = (checks: Check[], issueKey: string): Check | null =>
  checks.filter((c) => c.target.kind === 'fix' && c.recheck === 'still' && c.target.extra?.issue_key === issueKey).sort((a, b) => b.at - a.at)[0] ?? null;

export const clock = (secs: number): string => new Date(secs * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
