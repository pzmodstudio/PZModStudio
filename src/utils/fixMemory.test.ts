import { describe, expect, it, vi } from 'vitest';
import type { HealthFix, HealthIssue, StudioPathsUI } from '../types';
import { fixNoteOf, rememberFixes, runAndRemember } from './fixMemory';

const paths = { user_zomboid_dir: 'Z' } as unknown as StudioPathsUI;
const issue = (code: string, fixes: HealthFix[] = []): HealthIssue => ({ code, mod_id: 'A', fixes, related: [] }) as unknown as HealthIssue;
const disable: HealthFix = { action: 'disable_mod', mod_id: 'A' };
const note = fixNoteOf(disable, issue('learned_issue', [disable, { action: 'dismiss_known_issue', mod_id: 'A', title: 'k1' }]));

describe('fix memory', () => {
  it('notes the mod, the action, the finding and a learned error key', () => {
    expect(note).toEqual({ modId: 'A', action: 'disable_mod', code: 'learned_issue', key: 'k1' });
    expect(fixNoteOf({ action: 'open_workshop_page', workshop_id: '1' } as HealthFix, issue('x'))).toBeNull();
    expect(fixNoteOf({ action: 'dismiss_known_issue', mod_id: 'A', title: 't' }, issue('x'))).toBeNull();
    expect(fixNoteOf(disable, null)).toBeNull();
  });

  it('a cancelled fix is not remembered and gives the row back', async () => {
    const record = vi.fn(async () => {});
    const started = vi.fn();
    const notApplied = vi.fn();
    const applied = await runAndRemember(paths, [note], () => false, { started, notApplied }, record);
    expect(applied).toBe(false);
    expect(record).not.toHaveBeenCalled();
    expect(started).not.toHaveBeenCalled();
    expect(notApplied).toHaveBeenCalledOnce();
  });

  it('a fix that failed is not remembered', async () => {
    const record = vi.fn(async () => {});
    const notApplied = vi.fn();
    const applied = await runAndRemember(
      paths,
      [note],
      async (started) => {
        started();
        throw new Error('held by another program');
      },
      { notApplied },
      record
    );
    expect(applied).toBe(false);
    expect(record).not.toHaveBeenCalled();
    expect(notApplied).toHaveBeenCalledOnce();
  });

  it('a fix that was applied is remembered once', async () => {
    const record = vi.fn(async () => {});
    const started = vi.fn();
    const applied = await runAndRemember(
      paths,
      [note, note],
      async (go) => {
        go();
        return true;
      },
      { started },
      record
    );
    expect(applied).toBe(true);
    expect(started).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledWith(paths, 'A', 'disable_mod', 'learned_issue', 'k1');
  });

  it('several fixes applied at once are each remembered, nothing without a mod', () => {
    const record = vi.fn(async () => {});
    rememberFixes(paths, [note, null, { modId: 'B', action: 'enable_mod', code: 'missing_dependency', key: null }], record);
    expect(record).toHaveBeenCalledTimes(2);
  });

  it('a recorder that fails is quiet', async () => {
    const record = vi.fn(async () => {
      throw new Error('no');
    });
    await expect(runAndRemember(paths, [note], () => true, {}, record)).resolves.toBe(true);
  });
});
