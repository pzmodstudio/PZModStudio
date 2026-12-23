import { describe, expect, it } from 'vitest';
import { DEFAULT_HELP_WINDOW, HELP_MARGIN, HELP_MIN, clampHelpRect, defaultHelpRect, parseHelpWindow, readHelpWindow, saveHelpWindow } from './helpWindowState';

const vp = { w: 1600, h: 900 };

describe('parseHelpWindow', () => {
  it('reads a kept state', () => {
    const s = { minimised: true, rect: { x: 10, y: 20, w: 400, h: 500 } };
    expect(parseHelpWindow(JSON.stringify(s))).toEqual(s);
  });
  it('reads a state kept by the old version, with its mode, and ignores the mode', () => {
    const rect = { x: 10, y: 20, w: 400, h: 500 };
    expect(parseHelpWindow(JSON.stringify({ mode: 'floating', minimised: true, rect }))).toEqual({ minimised: true, rect });
    expect(parseHelpWindow(JSON.stringify({ mode: 'docked', minimised: false, rect: null }))).toEqual({ minimised: false, rect: null });
    expect(parseHelpWindow(JSON.stringify({ mode: 'docked' }))).toEqual(DEFAULT_HELP_WINDOW);
  });
  it('falls back to the default for nothing, junk or a wrong type', () => {
    expect(parseHelpWindow(null)).toEqual(DEFAULT_HELP_WINDOW);
    expect(parseHelpWindow('{oops')).toEqual(DEFAULT_HELP_WINDOW);
    expect(parseHelpWindow('42')).toEqual(DEFAULT_HELP_WINDOW);
    expect(parseHelpWindow(JSON.stringify({ mode: 'sideways', minimised: 'yes' }))).toEqual(DEFAULT_HELP_WINDOW);
  });
  it('drops a rect with a missing or non-numeric side', () => {
    expect(parseHelpWindow(JSON.stringify({ rect: { x: 1, y: 2, w: 'big', h: 4 } })).rect).toBeNull();
    expect(parseHelpWindow(JSON.stringify({ rect: { x: 1, y: 2, w: 3 } })).rect).toBeNull();
  });
});

describe('readHelpWindow / saveHelpWindow', () => {
  it('round-trips through storage', () => {
    const data: Record<string, string> = {};
    const storage = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => (data[k] = v) } as unknown as Storage;
    const s = { minimised: false, rect: { x: 5, y: 6, w: 400, h: 300 } };
    saveHelpWindow(s, storage);
    expect(readHelpWindow(storage)).toEqual(s);
    expect(readHelpWindow(null)).toEqual(DEFAULT_HELP_WINDOW);
  });
});

describe('clampHelpRect', () => {
  it('keeps a window that fits as it is', () => {
    expect(clampHelpRect({ x: 100, y: 100, w: 400, h: 500 }, vp)).toEqual({ x: 100, y: 100, w: 400, h: 500 });
  });
  it('enforces the minimum and maximum size', () => {
    expect(clampHelpRect({ x: 100, y: 100, w: 50, h: 50 }, vp)).toMatchObject({ w: HELP_MIN.w, h: HELP_MIN.h });
    expect(clampHelpRect({ x: 0, y: 0, w: 5000, h: 5000 }, vp)).toMatchObject({ w: 900, h: vp.h - HELP_MARGIN * 2 });
  });
  it('pulls a window back inside the app', () => {
    expect(clampHelpRect({ x: 1500, y: 800, w: 400, h: 300 }, vp)).toEqual({ x: vp.w - 400 - HELP_MARGIN, y: vp.h - 300 - HELP_MARGIN, w: 400, h: 300 });
    expect(clampHelpRect({ x: -200, y: -50, w: 400, h: 300 }, vp)).toMatchObject({ x: HELP_MARGIN, y: HELP_MARGIN });
  });
  it('re-clamps when the app shrinks', () => {
    const r = clampHelpRect({ x: 1100, y: 300, w: 450, h: 550 }, { w: 1000, h: 600 });
    expect(r).toEqual({ x: 1000 - 450 - HELP_MARGIN, y: 600 - 550 - HELP_MARGIN, w: 450, h: 550 });
    expect(clampHelpRect(r, { w: 700, h: 400 })).toEqual({ x: 700 - 450 - HELP_MARGIN, y: HELP_MARGIN, w: 450, h: 400 - HELP_MARGIN * 2 });
  });
  it('lets the minimum win in a tiny app', () => {
    expect(clampHelpRect({ x: 10, y: 10, w: 400, h: 400 }, { w: 200, h: 150 })).toMatchObject({ x: HELP_MARGIN, y: HELP_MARGIN, w: HELP_MIN.w, h: HELP_MIN.h });
  });
});

describe('defaultHelpRect', () => {
  it('starts on the right, inside the app', () => {
    const r = defaultHelpRect(vp);
    expect(r.x + r.w).toBeLessThanOrEqual(vp.w - HELP_MARGIN);
    expect(r.x).toBeGreaterThan(vp.w / 2);
    expect(r.y + r.h).toBeLessThanOrEqual(vp.h - HELP_MARGIN);
  });
});
