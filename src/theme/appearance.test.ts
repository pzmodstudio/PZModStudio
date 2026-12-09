import { describe, expect, it } from 'vitest';
import { APPEARANCE_KEY, DEFAULT_THEME, MIN_LAYOUT, defaultAppearance, fitZoom, parseAppearance, readAppearance, resolveAppearance } from './appearance';
import { defaultText } from './text';

const memoryStorage = (entries: Record<string, string> = {}): Storage => {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (n: number) => [...map.keys()][n] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
};

const env = { reducedTransparency: false };

describe('which theme a PC starts in', () => {
  it('is Classic for everyone, new installs included', () => {
    expect(DEFAULT_THEME).toBe('classic');
    expect(readAppearance(memoryStorage()).theme).toBe('classic');
    expect(readAppearance(memoryStorage({ pz_ui_mode: 'simple' })).theme).toBe('classic');
    expect(readAppearance(null)).toEqual(defaultAppearance('classic'));
  });

  it('is written down once and a kept choice stays', () => {
    const fresh = memoryStorage();
    readAppearance(fresh);
    expect(JSON.parse(fresh.getItem(APPEARANCE_KEY)!)).toEqual(defaultAppearance('classic'));
    expect(readAppearance(memoryStorage({ [APPEARANCE_KEY]: '{"theme":"survival"}' })).theme).toBe('survival');
  });
});

describe('reading what is kept', () => {
  it('falls back to the defaults on broken or missing values', () => {
    expect(parseAppearance(null, 'survival')).toEqual(defaultAppearance('survival'));
    expect(parseAppearance('{oops', 'classic')).toEqual(defaultAppearance('classic'));
    expect(parseAppearance('[1,2]', 'classic')).toEqual(defaultAppearance('classic'));
    expect(parseAppearance('{"theme":"neon"}', 'classic').theme).toBe('classic');
  });

  it('clamps numbers into their ranges', () => {
    const a = parseAppearance(JSON.stringify({ theme: 'survival', bgBlur: 400, bgDim: -5, glassClear: 'x', paperClear: 101.6, paperAs: 'glass', reduceEffects: true }), 'classic');
    expect(a).toMatchObject({ theme: 'survival', bgBlur: 40, bgDim: 0, glassClear: 40, paperClear: 100, paperAs: 'glass', reduceEffects: true });
  });
});

describe('text in the look', () => {
  it('is kept with the look and old values get the defaults', () => {
    expect(parseAppearance('{"theme":"classic"}', 'classic').text).toEqual(defaultText());
    expect(parseAppearance(JSON.stringify({ text: { size: 130, contrast: 'high' } }), 'classic').text).toMatchObject({ size: 130, contrast: 'high', weight: 'normal' });
  });

  it('high contrast makes panels denser and the background darker', () => {
    const a = { ...defaultAppearance('survival'), glassClear: 100, bgDim: 0 };
    const hi = resolveAppearance({ ...a, text: { ...defaultText(), contrast: 'high' } }, env);
    expect(Number(hi.vars['--pz-glass-a'])).toBeGreaterThanOrEqual(0.82);
    expect(Number(hi.vars['--pz-card-a'])).toBeGreaterThanOrEqual(0.92);
    expect(Number(hi.vars['--pz-bg-dim'])).toBeGreaterThan(Number(resolveAppearance(a, env).vars['--pz-bg-dim']));
    expect(hi.attrs['data-contrast']).toBe('high');
  });

  it('fits a bigger size to the window so pages never get smaller than the smallest window', () => {
    expect(fitZoom(1.4, 1920, 1040)).toBe(1.4);
    expect(fitZoom(1.4, 1280, 1040)).toBe(1.25);
    expect(fitZoom(1.4, 1920, 850)).toBe(1.21);
    expect(fitZoom(1.4, MIN_LAYOUT.width, MIN_LAYOUT.height)).toBe(1);
    expect(fitZoom(1.2, 800, 600)).toBe(1);
    expect(fitZoom(0.9, 800, 600)).toBe(0.9);
    expect(fitZoom(1.3, NaN, 900)).toBe(1.3);
  });

  it('size goes out as the zoom', () => {
    expect(resolveAppearance({ ...defaultAppearance('classic'), text: { ...defaultText(), size: 140 } }, env).zoom).toBe(1.4);
  });
});

describe('what goes on the page', () => {
  it('sets the theme, paper and effects attributes', () => {
    const r = resolveAppearance({ ...defaultAppearance('survival'), paperAs: 'glass', reduceEffects: true }, env);
    expect(r.attrs).toEqual({ 'data-theme': 'survival', 'data-paper': 'glass', 'data-effects': 'reduced', 'data-contrast': 'normal', 'data-text-weight': 'normal' });
    expect(r.vars['--pz-bg-blur']).toBe('0px');
  });

  it('keeps the background dark enough behind clear panels', () => {
    const dense = resolveAppearance({ ...defaultAppearance('survival'), glassClear: 0, bgDim: 0 }, env);
    const clear = resolveAppearance({ ...defaultAppearance('survival'), glassClear: 100, bgDim: 0 }, env);
    expect(Number(dense.vars['--pz-bg-dim'])).toBe(0.2);
    expect(Number(clear.vars['--pz-bg-dim'])).toBeGreaterThanOrEqual(0.35);
    expect(Number(clear.vars['--pz-glass-a'])).toBe(0.3);
    expect(Number(clear.vars['--pz-card-a'])).toBe(0.78);
    const sharp = resolveAppearance({ ...defaultAppearance('survival'), reduceEffects: true, bgDim: 0 }, env);
    expect(Number(sharp.vars['--pz-bg-dim'])).toBeGreaterThan(Number(resolveAppearance({ ...defaultAppearance('survival'), bgDim: 0 }, env).vars['--pz-bg-dim']));
  });

  it('honours a system that asks for less transparency', () => {
    const r = resolveAppearance({ ...defaultAppearance('survival'), glassClear: 100, paperClear: 100 }, { reducedTransparency: true });
    expect(Number(r.vars['--pz-glass-a'])).toBe(0.85);
    expect(Number(r.vars['--pz-paper-a'])).toBe(0.94);
    expect(r.attrs['data-effects']).toBe('reduced');
  });

  it('never goes past full darkness', () => {
    const r = resolveAppearance({ ...defaultAppearance('survival'), bgDim: 90, glassClear: 100, reduceEffects: true }, env);
    expect(Number(r.vars['--pz-bg-dim'])).toBeLessThanOrEqual(0.9);
  });
});
