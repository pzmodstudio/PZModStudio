import { describe, expect, it } from 'vitest';
import { SIDEBAR_DEFAULT, SIDEBAR_ICONS, SIDEBAR_MAX, SIDEBAR_MIN, dragSidebar, parseSidebarState, shownSidebarWidth, sidebarMax } from './sidebarWidth';

describe('parseSidebarState', () => {
  it('reads what was kept', () => {
    expect(parseSidebarState('true', '300')).toEqual({ collapsed: true, width: 300 });
    expect(parseSidebarState('false', '250.5')).toEqual({ collapsed: false, width: 250.5 });
  });
  it('falls back to open at the default for nothing kept or junk', () => {
    expect(parseSidebarState(null, null)).toEqual({ collapsed: false, width: null });
    expect(parseSidebarState('yes', 'wide')).toEqual({ collapsed: false, width: null });
  });
  it('clamps a kept width', () => {
    expect(parseSidebarState(null, '20').width).toBe(SIDEBAR_MIN);
    expect(parseSidebarState(null, '9000').width).toBe(SIDEBAR_MAX);
  });
});

describe('sidebarMax', () => {
  it('is a third of the window within the limits', () => {
    expect(sidebarMax(900)).toBe(300);
    expect(sidebarMax(3000)).toBe(SIDEBAR_MAX);
    expect(sidebarMax(400)).toBe(SIDEBAR_MIN);
    expect(sidebarMax(0)).toBe(SIDEBAR_MAX);
  });
});

describe('dragSidebar', () => {
  const open = { collapsed: false, width: 250 };
  it('folds when dragged to the edge, keeping the open width', () => {
    expect(dragSidebar(60, 360, open)).toEqual({ collapsed: true, width: 250 });
  });
  it('opens a folded column dragged out, clamped', () => {
    expect(dragSidebar(150, 360, { collapsed: true, width: 250 })).toEqual({ collapsed: false, width: SIDEBAR_MIN });
    expect(dragSidebar(500, 300, open)).toEqual({ collapsed: false, width: 300 });
    expect(dragSidebar(270.4, 360, open)).toEqual({ collapsed: false, width: 270 });
  });
  it('ignores a drag that is not a number', () => {
    expect(dragSidebar(NaN, 360, open)).toBe(open);
  });
});

describe('shownSidebarWidth', () => {
  it('shows the icons when folded or the window is narrow', () => {
    expect(shownSidebarWidth({ collapsed: true, width: 300 }, 1600)).toBe(SIDEBAR_ICONS);
    expect(shownSidebarWidth({ collapsed: false, width: 300 }, 700)).toBe(SIDEBAR_ICONS);
  });
  it('shows the kept width, or the default, within the window limit', () => {
    expect(shownSidebarWidth({ collapsed: false, width: null }, 1600)).toBe(SIDEBAR_DEFAULT);
    expect(shownSidebarWidth({ collapsed: false, width: 340 }, 1600)).toBe(340);
    expect(shownSidebarWidth({ collapsed: false, width: 340 }, 900)).toBe(300);
  });
});
