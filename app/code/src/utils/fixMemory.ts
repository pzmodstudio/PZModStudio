import { TauriService } from '../services/tauri';
import type { HealthFix, HealthIssue, StudioPathsUI } from '../types';

/**
 * The brain's memory of fixes (`PZModStudio_BrainFixes.json`): each fix Diagnostics applied, so
 * the sessions after it tell whether the mod's error stopped. A fix is noted only once it really
 * happened: after the player said yes to its question and the backend answered without an error.
 * A cancelled or failed fix is never judged later as one that "did not work".
 */
export interface FixNote {
  modId: string;
  action: string;
  /** The finding's code it was applied for. */
  code: string;
  /** The learned error it was for, when it was one. */
  key: string | null;
}

/** Fixes that only open something (a page, the Merger) or change nothing about the mod. */
const NOT_A_FIX = new Set<string>(['open_in_merger', 'open_workshop_page', 'subscribe_workshop', 'keep_version', 'dismiss_known_issue']);

/** The note for a fix pressed on a finding, or null when there is nothing to remember. */
export function fixNoteOf(fix: HealthFix, issue?: HealthIssue | null): FixNote | null {
  if (!issue || NOT_A_FIX.has(fix.action)) return null;
  const modId = ('mod_id' in fix && typeof fix.mod_id === 'string' ? fix.mod_id : null) ?? issue.mod_id ?? null;
  if (!modId) return null;
  // A learned error's key rides on its "no longer happens" fix.
  const learned = issue.code === 'learned_issue' ? issue.fixes.find((f) => f.action === 'dismiss_known_issue') : undefined;
  const key = learned && 'title' in learned && typeof learned.title === 'string' ? learned.title : null;
  return { modId, action: fix.action, code: issue.code, key };
}

export type FixRecorder = (paths: StudioPathsUI, modId: string, action: string, code: string, key?: string | null) => Promise<void>;

const defaultRecorder: FixRecorder = (paths, modId, action, code, key) => TauriService.brainNoteFix(paths, modId, action, code, key);

/** Notes fixes that were applied (the same fix noted twice within minutes is one, the backend says). */
export function rememberFixes(paths: StudioPathsUI, notes: (FixNote | null | undefined)[], record: FixRecorder = defaultRecorder): void {
  const seen = new Set<string>();
  for (const n of notes) {
    if (!n) continue;
    const id = `${n.modId}|${n.action}|${n.code}`;
    if (seen.has(id)) continue;
    seen.add(id);
    void record(paths, n.modId, n.action, n.code, n.key).catch(() => {
      // only a memory: the fix itself went on
    });
  }
}

export interface FixRun {
  /** Called once the fix really starts (its question answered yes): the row may say "Done, checking...". */
  started?: () => void;
  /** Called when it was cancelled or failed: the row gets its button back. */
  notApplied?: () => void;
}

/**
 * Runs one fix and remembers it only when it was applied. `run` gets `started` to call after its
 * question (if any) was answered yes, and resolves to true when the fix was applied, false when it
 * was cancelled or changed nothing; a throw counts as failed.
 */
export async function runAndRemember(
  paths: StudioPathsUI,
  notes: (FixNote | null | undefined)[],
  run: (started: () => void) => boolean | Promise<boolean>,
  hooks: FixRun = {},
  record: FixRecorder = defaultRecorder
): Promise<boolean> {
  let applied = false;
  try {
    applied = await run(() => hooks.started?.());
  } catch {
    applied = false;
  }
  if (applied) rememberFixes(paths, notes, record);
  else hooks.notApplied?.();
  return applied;
}
