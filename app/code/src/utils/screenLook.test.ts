import { describe, expect, it } from 'vitest';
import { MIN_CONTRAST, contrastRatio, mix } from '../theme/text';
import { minDim, parseScreenLook, readableColor, resolveScreenLook } from './screenLook';
import { parseSidebarModules, setLook } from './sidebarModules';

const BODY = '#cbd5e1';

describe('module screen looks, kept with the module looks', () => {
  it('round-trips in the modules column storage', () => {
    const s = setLook(parseSidebarModules(null), 'MOD_LIST', { color: 'teal', screen: { bg: 'image', image: 'MOD_LIST.jpg', imageAt: 5, blur: 10, dim: 60, panels: 80 } });
    const back = parseSidebarModules(JSON.stringify(s));
    expect(back.looks.MOD_LIST).toEqual({ color: 'teal', screen: { bg: 'image', image: 'MOD_LIST.jpg', imageAt: 5, blur: 10, dim: 60, panels: 80 } });
  });

  it('drops what is broken: other modules pictures, unknown backgrounds, wild numbers', () => {
    expect(parseScreenLook({ bg: 'image', image: 'HOME.png' }, 'MOD_LIST')).toBeUndefined();
    expect(parseScreenLook({ bg: 'color', color: 'red' }, 'MOD_LIST')).toBeUndefined();
    expect(parseScreenLook({ panels: 5, dim: 400 }, 'MOD_LIST')).toEqual({ panels: 30, dim: 90 });
  });

  it('back to default: a module without a screen look shows as the app', () => {
    const r = resolveScreenLook(undefined, 'classic', BODY, false);
    expect(r.layer).toBeNull();
    expect(r.vars).toEqual({});
  });
});

describe('module screen readability guard', () => {
  it('a light colour is darkened until text reads, and says so', () => {
    const r = resolveScreenLook({ bg: 'color', color: '#e0e0e0' }, 'classic', BODY, false);
    expect(r.colorDarkened).toBe(true);
    expect(contrastRatio(BODY, r.color!)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(readableColor('#0b1220', BODY)).toBe('#0b1220');
  });

  it('a picture gets at least the darkness white needs under the text', () => {
    const floor = minDim(BODY);
    expect(contrastRatio(BODY, mix('#ffffff', '#000000', floor / 100))).toBeGreaterThanOrEqual(MIN_CONTRAST);
    const r = resolveScreenLook({ bg: 'image', image: 'MOD_LIST.png', dim: 0 }, 'survival', BODY, false);
    expect(r.dimRaised).toBe(true);
    expect(r.dim).toBe(floor);
  });

  it('see-through panels are raised until text on them reads', () => {
    const r = resolveScreenLook({ bg: 'color', color: '#1a1a1a', panels: 30 }, 'classic', BODY, false);
    expect(r.vars['--color-slate-900']).toMatch(/^rgb\(15 23 42 \/ /);
    const low = resolveScreenLook({ panels: 30 }, 'classic', BODY, false);
    expect(low.panels).toBeGreaterThanOrEqual(30);
    expect(resolveScreenLook({ panels: 30 }, 'classic', BODY, true).panels).toBeGreaterThanOrEqual(60);
  });

  it('blur is off when effects are reduced', () => {
    const r = resolveScreenLook({ bg: 'image', image: 'HOME.png', blur: 20 }, 'classic', BODY, true);
    expect(r.layer && 'image' in r.layer ? r.layer.blur : -1).toBe(0);
  });

  it('keeps a screen text size in range and scales the app size by it', () => {
    expect(parseScreenLook({ text: 400 }, 'MOD_LIST')).toEqual({ text: 150 });
    expect(parseScreenLook({ text: 100 }, 'MOD_LIST')).toBeUndefined();
    expect(resolveScreenLook({ text: 120 }, 'survival', BODY, false, 125).text).toEqual({ '--pz-fs': '1.5', '--pz-screen-fs': '1.2' });
    expect(resolveScreenLook({ text: 120 }, 'survival', BODY, false).vars).toEqual({});
  });
});
