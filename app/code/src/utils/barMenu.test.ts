import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync as readFs } from 'node:fs';
import { BarMenuActions, BarMenuState, barMenu, modeMenu } from './barMenu';
import { layoutRadial } from '../components/common/radialRules';

const t = (k: string) => k;
const base: BarMenuState = { position: 'bottom', autoHide: false, fixed: false, canTurnOff: true, favorites: null, screens: [] };
const actions = (): BarMenuActions => ({ toBar: vi.fn(), setFavorites: vi.fn(), setPosition: vi.fn(), setAutoHide: vi.fn(), turnOff: vi.fn(), openSettings: vi.fn() });

describe('the bar\'s own menu', () => {
  it('offers only what belongs to the bar, never the column\'s views', () => {
    const items = barMenu(t, base, actions());
    expect(items.map((i) => i.label)).toEqual(['taskbar.menu.toTop', 'taskbar.menu.autoHide', 'taskbar.menu.settings', 'taskbar.menu.off']);
    expect(items.some((i) => /^nav\.(views|custom\.reset)/.test(i.label))).toBe(false);
    expect(items.every((i) => !i.disabled)).toBe(true);
  });

  it('each item does what it says', () => {
    const a = actions();
    const items = barMenu(t, { ...base, position: 'top', autoHide: true, favorites: true }, a);
    const pick = (label: string) => items.find((i) => i.label === label)!.onSelect();
    pick('taskbar.menu.toBottom');
    expect(a.setPosition).toHaveBeenCalledWith('bottom');
    pick('taskbar.menu.keepShown');
    expect(a.setAutoHide).toHaveBeenCalledWith(false);
    pick('taskbar.menu.hideFavorites');
    expect(a.setFavorites).toHaveBeenCalledWith(false);
    pick('taskbar.menu.off');
    expect(a.turnOff).toHaveBeenCalled();
  });

  it('a layout that fixes the bar: no hiding or switching off offered', () => {
    const labels = barMenu(t, { ...base, fixed: true, canTurnOff: false }, actions()).map((i) => i.label);
    expect(labels).not.toContain('taskbar.menu.autoHide');
    expect(labels).not.toContain('taskbar.menu.off');
    expect(labels).toContain('taskbar.menu.settings');
  });

  it('screens of the column come to the bar: one named, several in their own ring', () => {
    const a = actions();
    const one = barMenu(t, { ...base, screens: [{ id: 'MAPS', label: 'Maps' }] }, a);
    expect(one[0].label).toBe('nav.custom.toBar: Maps');
    one[0].onSelect();
    expect(a.toBar).toHaveBeenCalledWith('MAPS');
    const two = barMenu(t, { ...base, screens: [{ id: 'MAPS', label: 'Maps' }, { id: 'SAVES', label: 'Saves' }] }, a);
    expect(two[0].children?.map((c) => c.label)).toEqual(['Maps', 'Saves']);
    // Everything on one ring.
    expect(layoutRadial(barMenu(t, { ...base, favorites: false, screens: [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }] }, a)).more).toEqual([]);
  });
});

describe('the view switch and Dev in the "⋯" menu (no column)', () => {
  const acts = () => ({ setMode: vi.fn(), setDev: vi.fn() });

  it('Complete: the view switch with Dev next to it', () => {
    const a = acts();
    const items = modeMenu(t, { mode: 'advanced', dev: false }, a);
    expect(items.map((i) => i.label)).toEqual(['nav.viewSwitch', 'nav.dev.off']);
    expect(items[1].title).toBe('nav.dev.tip');
    items[1].onSelect();
    expect(a.setDev).toHaveBeenCalledWith(true);
    items[0].onSelect();
    expect(a.setMode).toHaveBeenCalledWith('simple');
    expect(modeMenu(t, { mode: 'advanced', dev: true }, a)[1].label).toBe('nav.dev.on');
  });

  it('Simple: no Dev (the choice is kept for Complete)', () => {
    const a = acts();
    const items = modeMenu(t, { mode: 'simple', dev: true }, a);
    expect(items.map((i) => i.label)).toEqual(['nav.viewSwitch']);
    items[0].onSelect();
    expect(a.setMode).toHaveBeenCalledWith('advanced');
  });

  it('the bar-only "⋯" button is where quick search lights Dev', () => {
    const readFileSync = readFs as (p: URL, e: 'utf8') => string;
    const mods = readFileSync(new URL('../components/layout/taskbar/TaskbarModules.tsx', import.meta.url), 'utf8');
    expect(mods).toContain("data-help={onSettings ? 'shell.dev' : undefined}");
    const side = readFileSync(new URL('../components/layout/StudioSidebar.tsx', import.meta.url), 'utf8');
    expect(side).toMatch(/shape === 'none' \? modeMenu\(/);
  });
});
