import { afterEach, describe, expect, it, vi } from 'vitest';
import { columnLayoutNow, isInBar, subscribeColumnLayout, tileSizeShowsFor } from './columnLayout';
import { getSidebarState, saveSidebarState } from '../hooks/useSidebarWidth';
import { getSidebarModules, saveSidebarModules } from '../hooks/useSidebarModules';
import { getWorkLayouts, saveWorkLayouts } from './layoutStore';
import { DEFAULT_SIDEBAR_MODULES, setView } from '../utils/sidebarModules';
import { DEFAULT_WORK_LAYOUTS, chooseLayout } from '../utils/workLayouts';
import { moveToBar } from '../utils/moduleSplit';

afterEach(() => {
  saveSidebarState({ collapsed: false, width: null });
  saveSidebarModules(DEFAULT_SIDEBAR_MODULES);
  saveWorkLayouts(DEFAULT_WORK_LAYOUTS);
});

describe('the column as the screen shows it', () => {
  it('is the icons rail when folded and the chosen view once widened', () => {
    saveSidebarModules(setView(getSidebarModules(), 'grid', 3));
    saveSidebarState({ ...getSidebarState(), collapsed: true });
    expect(columnLayoutNow().view).toBe('icons');
    expect(columnLayoutNow().compact).toBe(true);
    saveSidebarState({ collapsed: false, width: 260 });
    const c = columnLayoutNow();
    expect(c.view).toBe('grid');
    expect(c.cols).toBe(3);
    expect(c.width).toBe(260);
  });

  it('is the icons rail in a narrow window whatever the view', () => {
    saveSidebarModules(setView(getSidebarModules(), 'banner'));
    expect(columnLayoutNow(600).view).toBe('icons');
    expect(columnLayoutNow(1400).view).toBe('banner');
  });

  it('puts every module in the bar when the layout has no column', () => {
    saveWorkLayouts(chooseLayout(getWorkLayouts(), 'bar', null));
    const c = columnLayoutNow();
    expect(c.column).toBe(false);
    expect(isInBar(c, 'WHATS_NEW')).toBe(true);
  });

  it('knows a module moved to the bar', () => {
    saveSidebarModules(moveToBar(getSidebarModules(), 'column', 'WHATS_NEW'));
    const c = columnLayoutNow();
    expect(c.bar).toBe(true);
    expect(c.inBar).toContain('WHATS_NEW');
    expect(isInBar(c, 'WHATS_NEW')).toBe(true);
    expect(tileSizeShowsFor(c, 'WHATS_NEW')).toBe(false);
    expect(isInBar(c, 'HOME')).toBe(false);
  });
});

describe('the look panel follows the column while it is open', () => {
  it('offers the tile size once the folded column is widened, without being opened again', () => {
    saveSidebarModules(setView(getSidebarModules(), 'grid', 2));
    saveSidebarState({ ...getSidebarState(), collapsed: true });
    const changed = vi.fn();
    const off = subscribeColumnLayout(changed);
    // Open: the column is the icons rail, so the panel only says where the size shows.
    expect(tileSizeShowsFor(columnLayoutNow(), 'WHATS_NEW')).toBe(false);
    // The player drags the column wider: the panel hears it and now offers the size.
    saveSidebarState({ collapsed: false, width: 240 });
    expect(changed).toHaveBeenCalled();
    expect(tileSizeShowsFor(columnLayoutNow(), 'WHATS_NEW')).toBe(true);
    // Back to List from the column's menu: the size is only said again.
    changed.mockClear();
    saveSidebarModules(setView(getSidebarModules(), 'list'));
    expect(changed).toHaveBeenCalled();
    expect(tileSizeShowsFor(columnLayoutNow(), 'WHATS_NEW')).toBe(false);
    off();
  });

  it('stops offering it when the module moves to the bar or the layout drops the column', () => {
    saveSidebarModules(setView(getSidebarModules(), 'banner'));
    expect(tileSizeShowsFor(columnLayoutNow(), 'WHATS_NEW')).toBe(true);
    const changed = vi.fn();
    const off = subscribeColumnLayout(changed);
    saveWorkLayouts(chooseLayout(getWorkLayouts(), 'bar', null));
    expect(changed).toHaveBeenCalled();
    expect(tileSizeShowsFor(columnLayoutNow(), 'WHATS_NEW')).toBe(false);
    off();
  });

  it('hears nothing more once closed', () => {
    const changed = vi.fn();
    subscribeColumnLayout(changed)();
    saveSidebarState({ collapsed: true, width: null });
    expect(changed).not.toHaveBeenCalled();
  });
});
