import { describe, expect, it, vi } from 'vitest';
import type { ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { ModItemEnv, getModItemIndex, publishModItemEnv } from './modItemEnv';

const paths = { user_zomboid_dir: 'Z' } as unknown as StudioPathsUI;
const mods = [{ mod_id: 'A' }] as unknown as ModInfo[];
const env = (over: Partial<ModItemEnv> = {}): ModItemEnv => ({ paths, mods, healthIssues: null, onToggleMod: () => {}, onShowInModList: () => {}, ...over });

describe('the mod lists’ shared data', () => {
  it('keeps the same snapshot when only the callbacks are new (an app render)', () => {
    publishModItemEnv(env());
    const first = getModItemIndex();
    const show = vi.fn();
    publishModItemEnv(env({ onShowInModList: show }));
    expect(getModItemIndex()).toBe(first);
    // The latest callback is the one read.
    getModItemIndex()!.env.onShowInModList('A');
    expect(show).toHaveBeenCalledWith('A');
  });

  it('gives a new snapshot when the data itself changes', () => {
    publishModItemEnv(env());
    const first = getModItemIndex();
    publishModItemEnv(env({ mods: [{ mod_id: 'B' }] as unknown as ModInfo[] }));
    expect(getModItemIndex()).not.toBe(first);
    expect(getModItemIndex()!.byId.has('B')).toBe(true);
  });
});
