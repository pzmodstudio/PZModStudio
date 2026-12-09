import { describe, expect, it } from 'vitest';
import type { ActiveTab } from '../types';
import { HUB, StartChoice, StartContext, readStart, saveStart, startStep } from './startScreen';

const ctx = (over: Partial<StartContext> = {}): StartContext => ({
  mode: 'advanced', developer: false, activeId: 'a', profileIds: ['a', 'b'], gameRunning: false, ...over,
});
const mod = (module: ActiveTab, profile = 'active'): StartChoice => ({ kind: 'module', module, profile });

describe('start screen: reading the setting', () => {
  it('is the Hub by default and for anything unreadable', () => {
    expect(readStart(null)).toEqual(HUB);
    expect(readStart('nonsense')).toEqual(HUB);
    expect(readStart(JSON.stringify({ kind: 'module', module: 'HOME', profile: 'active' }))).toEqual(HUB);
    expect(readStart(JSON.stringify({ kind: 'module', module: 'SAVES', profile: '' }))).toEqual(HUB);
  });

  it('keeps a module of a profile', () => {
    const c: StartChoice = { kind: 'module', module: 'SAVES', profile: 'b', profileName: 'Bee' };
    expect(readStart(JSON.stringify(c))).toEqual(c);
  });

  it('migrates the old setting to what it opened, with the active profile', () => {
    expect(readStart(null, 'SHOW_HUB')).toEqual(HUB);
    expect(readStart(null, 'SHOW_STARTUP_SCREEN')).toEqual(mod('PROFILES'));
    expect(readStart(null, 'OPEN_LAST_PROFILE')).toEqual(mod('MOD_LIST'));
    // the new setting wins once written
    expect(readStart(JSON.stringify(HUB), 'OPEN_LAST_PROFILE')).toEqual(HUB);
  });

  it('saving drops the old setting', () => {
    const store = new Map<string, string>([['pz_startup_behavior', 'OPEN_LAST_PROFILE']]);
    const storage = { setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } as unknown as Storage;
    saveStart(mod('SAVES'), storage);
    expect(store.has('pz_startup_behavior')).toBe(false);
    expect(readStart(store.get('pz_start_at'))).toEqual(mod('SAVES'));
  });
});

describe('start screen: the decision', () => {
  it('opens the Hub when that is the choice, with or without a profile', () => {
    expect(startStep(HUB, ctx())).toEqual({ tab: 'HOME' });
    expect(startStep(HUB, ctx({ activeId: null }))).toEqual({ tab: 'HOME' });
  });

  it('the active profile: opens the module, or the Hub saying none is active', () => {
    expect(startStep(mod('MOD_LIST'), ctx())).toEqual({ tab: 'MOD_LIST' });
    expect(startStep(mod('MOD_LIST'), ctx({ activeId: null }))).toEqual({ tab: 'HOME', reason: 'noActive' });
  });

  it('a named profile already on: opens the module without switching', () => {
    expect(startStep(mod('SAVES', 'a'), ctx())).toEqual({ tab: 'SAVES' });
    expect(startStep(mod('SAVES', 'a'), ctx({ gameRunning: true }))).toEqual({ tab: 'SAVES' });
  });

  it('a named profile not on: switches it on, unless the game runs or it is gone', () => {
    expect(startStep(mod('SAVES', 'b'), ctx())).toEqual({ tab: 'SAVES', activate: 'b' });
    expect(startStep(mod('SAVES', 'b'), ctx({ activeId: null }))).toEqual({ tab: 'SAVES', activate: 'b' });
    expect(startStep(mod('SAVES', 'b'), ctx({ gameRunning: true }))).toEqual({ tab: 'HOME', reason: 'gameRunning' });
    expect(startStep(mod('SAVES', 'z'), ctx())).toEqual({ tab: 'HOME', reason: 'profileGone' });
  });

  it('a module this view does not show: the Hub, and nothing switched', () => {
    expect(startStep(mod('MERGER', 'b'), ctx({ mode: 'simple' }))).toEqual({ tab: 'HOME', reason: 'hidden' });
    expect(startStep(mod('DEVELOPER'), ctx())).toEqual({ tab: 'HOME', reason: 'hidden' });
    expect(startStep(mod('DEVELOPER'), ctx({ developer: true }))).toEqual({ tab: 'DEVELOPER' });
    expect(startStep(mod('MOD_LIST'), ctx({ mode: 'simple' }))).toEqual({ tab: 'MOD_LIST' });
  });
});
