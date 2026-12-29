import { describe, expect, it } from 'vitest';
import { APPEARANCE_KEY, DEFAULT_THEME, activeGlassTone, customizeLayers, layersEnabled, defaultAppearance, parseAppearance, pickGlassTone, pickLook, readAppearance, resolveAppearance, textThemeOf } from './appearance';
import { defaultText } from './text';
import en from '../locales/en.json';
import es from '../locales/es.json';
import de from '../locales/de.json';
import fr from '../locales/fr.json';
import ptBR from '../locales/pt-BR.json';
import ru from '../locales/ru.json';
import zhCN from '../locales/zh-CN.json';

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

  it('text is a step bigger by default; a look kept at the old 100 % takes it once, a size chosen later stays', () => {
    expect(defaultText().size).toBe(110);
    expect(parseAppearance(JSON.stringify({ text: { size: 100 } }), 'classic').text.size).toBe(110);
    expect(parseAppearance(JSON.stringify({ text: { size: 95 } }), 'classic').text.size).toBe(95);
    expect(parseAppearance(JSON.stringify({ text: { size: 100 }, defaultsV: 2 }), 'classic').text.size).toBe(100);
    expect(parseAppearance(JSON.stringify(defaultAppearance('classic')), 'classic')).toEqual(defaultAppearance('classic'));
  });

  it('high contrast makes panels denser and the background darker', () => {
    const a = { ...defaultAppearance('survival'), glassClear: 100, bgDim: 0 };
    const hi = resolveAppearance({ ...a, text: { ...defaultText(), contrast: 'high' } }, env);
    expect(Number(hi.vars['--pz-glass-a'])).toBeGreaterThanOrEqual(0.82);
    expect(Number(hi.vars['--pz-card-a'])).toBeGreaterThanOrEqual(0.92);
    expect(Number(hi.vars['--pz-bg-dim'])).toBeGreaterThan(Number(resolveAppearance(a, env).vars['--pz-bg-dim']));
    expect(hi.attrs['data-contrast']).toBe('high');
  });

  it('size goes out as the font scale, never the window zoom', () => {
    expect(resolveAppearance({ ...defaultAppearance('classic'), text: { ...defaultText(), size: 150 } }, env).vars['--pz-fs']).toBe('1.5');
  });
});

describe('what goes on the page', () => {
  it('sets the theme, paper and effects attributes', () => {
    const r = resolveAppearance({ ...defaultAppearance('survival'), paperAs: 'glass', reduceEffects: true }, env);
    expect(r.attrs).toEqual({ 'data-theme': 'survival', 'data-glass-tone': 'classic', 'data-paper': 'glass', 'data-effects': 'reduced', 'data-contrast': 'normal', 'data-text-weight': 'normal' });
    expect(r.vars['--pz-bg-blur']).toBe('0px');
  });

  it('keeps the background dark enough behind clear panels', () => {
    const dense = resolveAppearance({ ...defaultAppearance('survival'), glassClear: 0, bgDim: 0 }, env);
    const clear = resolveAppearance({ ...defaultAppearance('survival'), glassClear: 100, bgDim: 0 }, env);
    expect(Number(dense.vars['--pz-bg-dim'])).toBe(0.2);
    expect(Number(clear.vars['--pz-bg-dim'])).toBeGreaterThanOrEqual(0.3);
    expect(Number(clear.vars['--pz-glass-a'])).toBe(0.5);
    expect(Number(clear.vars['--pz-card-a'])).toBe(0.88);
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

describe("Glass's colours", () => {
  it("are Classic's by default, for new looks and for looks kept before the choice existed", () => {
    expect(defaultAppearance('survival').glassTone).toBe('classic');
    const old = parseAppearance(JSON.stringify({ theme: 'survival', bgBlur: 12 }), 'classic');
    expect(old.glassTone).toBe('classic');
    expect(resolveAppearance(old, env).attrs['data-glass-tone']).toBe('classic');
    expect(textThemeOf(old)).toBe('classic');
    expect(parseAppearance(JSON.stringify({ theme: 'survival', glassTone: 'neon' }), 'classic').glassTone).toBe('classic');
  });

  it('keeps the warm choice and draws it only on Glass without a kit', () => {
    const fresh = memoryStorage();
    const warm = pickGlassTone(readAppearance(fresh), 'warm');
    expect(warm).toMatchObject({ theme: 'survival', glassTone: 'warm', kit: '' });
    fresh.setItem(APPEARANCE_KEY, JSON.stringify(warm));
    const back = readAppearance(fresh);
    expect(back.glassTone).toBe('warm');
    expect(resolveAppearance(back, env).attrs['data-glass-tone']).toBe('warm');
    expect(textThemeOf(back)).toBe('survival');
    // Classic and a kit ignore it, and it is still there when Glass comes back.
    const classic = pickLook(back, 'classic');
    expect(activeGlassTone(classic)).toBe('classic');
    expect(activeGlassTone(pickLook(back, 'kit-lab'))).toBe('classic');
    expect(textThemeOf(pickLook(back, 'kit-lab'))).toBe('classic');
    expect(activeGlassTone(pickLook(classic, 'survival'))).toBe('warm');
  });

  it('picking a colour takes a kit off and shows Glass', () => {
    const kit = pickLook(defaultAppearance('classic'), 'kit-country');
    expect(pickGlassTone(kit, 'classic')).toMatchObject({ theme: 'survival', kit: '', glassTone: 'classic' });
  });
});

describe('the name Glass', () => {
  // Look names are translated, as Classic is; the id stays 'survival'.
  const names: [string, { appearance: Record<string, unknown> }, string][] = [
    ['en', en, 'Glass'],
    ['es', es, 'Vidrio'],
    ['de', de, 'Glas'],
    ['fr', fr, 'Verre'],
    ['pt-BR', ptBR, 'Vidro'],
    ['ru', ru, 'Стекло'],
    ['zh-CN', zhCN, '玻璃'],
  ];
  it.each(names)('%s names the look and its two colour choices', (_, loc, name) => {
    const a = loc.appearance;
    expect(a.theme_survival).toBe(name);
    expect(String(a.onlySurvival)).toContain(name);
    for (const k of ['glassTone', 'glassTone_classic', 'glassTone_warm']) expect(typeof a[k] === 'string' && (a[k] as string).length > 0, k).toBe(true);
    expect(JSON.stringify(a)).not.toMatch(/Survival glass|Vidrio de supervivencia|Überlebensglas|Verre de survie|Vidro de sobrevivência|Стекл[оа] выживания|生存玻璃/);
  });
});

it('customizes Classic layers without selecting Glass or changing the untouched Classic shell', () => {
  const classic = defaultAppearance('classic');
  expect(layersEnabled(classic)).toBe(false);
  const active = customizeLayers(classic, { bgImage: true, bgBlur: 22, glassClear: 80, paperClear: 10 });
  expect(layersEnabled(active)).toBe(true);
  expect(active.theme).toBe('classic');
  expect(parseAppearance(JSON.stringify(active),'classic')).toEqual(active);
  const css = resolveAppearance(active,env);
  expect(css.vars['--pz-bg-blur']).toBe('22px');
  expect(css.vars['--pz-glass-a']).toBe('0.57');
  expect(css.vars['--pz-paper-a']).toBe('0.95');
  const glass = customizeLayers(pickLook(classic, 'survival'), { bgImage: true });
  expect(layersEnabled(glass)).toBe(true);
  expect(layersEnabled(parseAppearance(JSON.stringify(pickLook(glass, 'classic')), 'classic'))).toBe(false);
});
