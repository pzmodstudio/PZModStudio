import { describe, expect, it } from 'vitest';
import { launcherRequest, launcherReview, launchError, type LauncherReport } from './launcherReview';

const checked: LauncherReport = {
  path: 'D:/Game/start.exe', sha256: 'a'.repeat(64), signature: 'valid', publisher: null, defender: 'skipped',
  jars: 1, dlls: 0, flags: [], partial: false, fingerprint: 'b'.repeat(64), changed: false, trusted: true,
};

describe('external launch review', () => {
  it('requires fresh confirmation even when recognised, binds the file and omits game arguments', () => {
    expect(launcherRequest(checked, checked.path, false, true, false, null)).toBeNull();
    expect(launcherRequest(checked, 'other.exe', true, true, false, null)).toBeNull();
    expect(launcherRequest(null, checked.path, true, true, false, null)).toBeNull();
    expect(launcherRequest(checked, checked.path, true, false, false, 'profile')).toEqual({
      path: checked.path, fingerprint: checked.fingerprint, remember: false, guardianScope: 'profile',
    });
  });
  it('never carries prior trust over to changed or partial files', () => {
    expect(launcherReview({ ...checked, changed: true }, false).recognised).toBe(false);
    const partial = { ...checked, partial: true };
    expect(launcherReview(partial, false).recognised).toBe(false);
    expect(launcherRequest(partial, checked.path, true, true, false, null)?.remember).toBe(false);
  });
  it('requires a clear result when requested and blocks failed signatures or a reported threat', () => {
    expect(launcherReview(checked, true).allowed).toBe(false);
    expect(launcherReview({ ...checked, defender: 'clear' }, true).allowed).toBe(true);
    expect(launcherReview({ ...checked, defender: 'detected' }, true).allowed).toBe(false);
    expect(launcherReview({ ...checked, defender: 'unknown' }, true).allowed).toBe(false);
    expect(launcherReview({ ...checked, signature: 'invalid' }, false).allowed).toBe(false);
    expect(launcherReview({ ...checked, fingerprint: '' }, false).allowed).toBe(false);
    expect(launchError('internal path')).toBe('unknown');
  });
});
