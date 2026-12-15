import { describe, expect, it } from 'vitest';
import { MIN_CONTRAST, TEXT_COLORS, TEXT_VAR_KEYS, THEME_TEXT, TextTheme, contrastRatio, defaultText, mix, parseText, resolveText } from './text';

const THEMES: TextTheme[] = ['classic', 'survival'];

describe('reading text settings', () => {
  it('falls back to the defaults on anything broken', () => {
    expect(parseText(undefined)).toEqual(defaultText());
    expect(parseText('big')).toEqual(defaultText());
    expect(parseText([1])).toEqual(defaultText());
    expect(parseText({ weight: 'heavy', contrast: 'max', color: 'pink', size: 'x' })).toEqual(defaultText());
  });

  it('clamps numbers into their ranges', () => {
    expect(parseText({ size: 300, opacity: 10, line: 99.6 })).toMatchObject({ size: 150, opacity: 60, line: 100 });
    expect(parseText({ size: 20, opacity: 101, line: 500 })).toMatchObject({ size: 90, opacity: 100, line: 160 });
    expect(parseText({ size: 112.4, weight: 'bold', contrast: 'high', color: 'soft' })).toMatchObject({ size: 112, weight: 'bold', contrast: 'high', color: 'soft' });
  });
});

describe('contrast maths', () => {
  it('matches WCAG 2', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#123456', '#123456')).toBe(1);
  });

  it('mixes colours', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mix('#102030', '#102030', 0.3)).toBe('#102030');
  });
});

describe('the readability guard', () => {
  it('leaves the colours alone by default and only scales the text a step up', () => {
    for (const th of THEMES) {
      const r = resolveText(th, defaultText());
      expect(Object.keys(r.vars).sort()).toEqual([...TEXT_VAR_KEYS].sort());
      expect(r.vars['--pz-fs']).toBe('1.1');
      expect(Object.entries(r.vars).every(([k, v]) => k === '--pz-fs' || v === '')).toBe(true);
      expect(r.clamped).toBe(false);
    }
  });

  it('keeps body text at 4.5:1 or more whatever is picked', () => {
    for (const th of THEMES)
      for (const color of TEXT_COLORS)
        for (const contrast of ['normal', 'high'] as const)
          for (let opacity = 60; opacity <= 100; opacity += 5) {
            const r = resolveText(th, { ...defaultText(), color, contrast, opacity });
            expect(contrastRatio(r.body, r.panel)).toBeGreaterThanOrEqual(MIN_CONTRAST);
            expect(r.opacity).toBeGreaterThanOrEqual(opacity);
            expect(r.clamped).toBe(r.opacity !== opacity);
          }
  });

  it('raises a too-low opacity and says so', () => {
    const r = resolveText('classic', { ...defaultText(), color: 'soft', opacity: 60 });
    expect(r.clamped).toBe(true);
    expect(r.opacity).toBeGreaterThan(60);
    expect(contrastRatio(r.body, THEME_TEXT.classic.lightPanel)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    const below = resolveText('classic', { ...defaultText(), color: 'soft', opacity: r.opacity - 1 });
    expect(below.opacity).toBe(r.opacity);
  });

  it('high contrast is brighter than normal', () => {
    for (const th of THEMES) {
      const n = resolveText(th, defaultText());
      const h = resolveText(th, { ...defaultText(), contrast: 'high' });
      expect(h.ratio).toBeGreaterThan(n.ratio);
      expect(h.vars['--color-slate-300']).not.toBe('');
    }
  });

  it('sets weight, spacing and scale', () => {
    const r = resolveText('survival', { ...defaultText(), weight: 'bold', line: 130, size: 125 });
    expect(r.vars['--pz-text-weight']).toBe('600');
    expect(r.vars['--pz-line-f']).toBe('1.3');
    expect(r.vars['--pz-fs']).toBe('1.25');
    expect(r.attrs).toEqual({ 'data-contrast': 'normal', 'data-text-weight': 'bold' });
  });
});
