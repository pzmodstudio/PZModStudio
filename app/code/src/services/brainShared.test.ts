import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioPathsUI } from '../types';

const overview = vi.fn(async (_paths: StudioPathsUI, active?: string[]) => ({ active }) as never);

vi.mock('./tauri', () => ({ TauriService: { brainOverview: (p: StudioPathsUI, a?: string[]) => overview(p, a) } }));

const paths = { user_zomboid_dir: 'Z' } as StudioPathsUI;

describe('sharedBrainOverview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    overview.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('answers callers that ask together with one reading', async () => {
    const { sharedBrainOverview } = await import('./brainShared');
    const all = await Promise.all([sharedBrainOverview(paths, ['A']), sharedBrainOverview(paths, ['A']), sharedBrainOverview(paths, ['A'])]);
    expect(overview).toHaveBeenCalledTimes(1);
    expect(all[0]).toBe(all[2]);
  });

  it('keeps a different list apart', async () => {
    const { sharedBrainOverview } = await import('./brainShared');
    await sharedBrainOverview(paths, ['A']);
    await sharedBrainOverview(paths, ['A', 'B']);
    await sharedBrainOverview(paths);
    expect(overview).toHaveBeenCalledTimes(3);
  });

  it('reads again after a few seconds', async () => {
    const { sharedBrainOverview, BRAIN_TTL_MS } = await import('./brainShared');
    await sharedBrainOverview(paths);
    vi.advanceTimersByTime(BRAIN_TTL_MS - 1);
    await sharedBrainOverview(paths);
    expect(overview).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2);
    await sharedBrainOverview(paths);
    expect(overview).toHaveBeenCalledTimes(2);
  });

  it('reads again at once after anything was written', async () => {
    const { sharedBrainOverview } = await import('./brainShared');
    const { noteChange } = await import('./changes');
    await sharedBrainOverview(paths);
    noteChange('mods');
    await sharedBrainOverview(paths);
    expect(overview).toHaveBeenCalledTimes(2);
  });
});
