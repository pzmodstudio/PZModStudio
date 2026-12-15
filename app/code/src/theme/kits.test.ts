import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';
import manifestRaw from '../../public/kits/manifest.json';
import { activeKit, defaultAppearance, lookIdOf, parseAppearance, pickLook } from './appearance';
import {
  KIT_MIN_CONTRAST,
  KIT_TEXT_CHECK,
  KNOWN_KITS,
  TAB_KIT_ICON,
  kitIconId,
  kitLookId,
  kitOfLookId,
  kitOption,
  kitPalette,
  kitVars,
  kitsSupported,
  oklchToHex,
  parseKitManifest,
  parseOklch,
} from './kits';
import { contrastRatio } from './text';

/** Every synced kit file, by its path under public/kits ("survival/kit.css"). */
const FILES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../../public/kits/*/*', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).map(([k, v]) => [k.replace('../../public/kits/', ''), v]),
);
const has = (key: string, f: string) => typeof FILES[`${key}/${f}`] === 'string';
/** A synced file's text, read from disk (Vitest empties CSS imports, ?raw included). */
const file = (key: string, f: string): string => (readFileSync as (p: URL, enc: 'utf8') => string)(new URL(`../../public/kits/${key}/${f}`, import.meta.url), 'utf8');
const manifest = parseKitManifest(manifestRaw);

describe('the synced kits (public/kits)', () => {
  it('lists every kit the app knows, with its files on disk', () => {
    expect(manifest.themes.map((t) => t.key)).toEqual([...KNOWN_KITS]);
    expect(manifest.forge.commit).toMatch(/^[0-9a-f]{7,40}$/);
    for (const t of manifest.themes) {
      for (const f of ['tokens.css', 'kit.css', 'icons.svg', 'frame-recipe.json']) expect(has(t.key, f), `${t.key}/${f}`).toBe(true);
      expect(t.frameBorder && has(t.key, t.frameBorder)).toBe(true);
      expect(t.nineSlice?.var).toMatch(/^--frame-/);
      expect(t.recolour && Object.keys(t.recolour.options).length).toBeGreaterThan(1);
    }
  });

  it('scopes the kit CSS to data-kit, never the app own data-theme', () => {
    for (const t of manifest.themes) {
      for (const f of ['tokens.css', 'kit.css']) {
        const css = file(t.key, f);
        expect(css).not.toMatch(/\[data-theme=/);
      }
      expect(file(t.key, 'tokens.css')).toContain(`[data-kit="${t.key}"]`);
    }
  });

  it('has an icon name for every module of the column and the bar (What\'s new is news)', () => {
    const items = (readFileSync as (p: URL, enc: 'utf8') => string)(new URL('../components/layout/useModuleItems.ts', import.meta.url), 'utf8');
    const ids = [...items.matchAll(/row\('([A-Z_]+)'/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThanOrEqual(13);
    for (const id of [...ids, 'SETTINGS']) expect(TAB_KIT_ICON[id], id).toMatch(/^[a-z][a-z0-9-]*$/);
    expect(TAB_KIT_ICON.WHATS_NEW).toBe('news');
  });

  it('draws an icon for every screen of the side column', () => {
    for (const t of manifest.themes) {
      const svg = file(t.key, 'icons.svg');
      for (const name of Object.values(TAB_KIT_ICON)) {
        expect(t.icons).toContain(name);
        expect(svg).toContain(`id="${t.key}-icon-${name}"`);
      }
      expect(svg).not.toMatch(/<script/i);
    }
  });
});

describe('reading the manifest', () => {
  it('gives an empty list for anything that is not one', () => {
    for (const raw of [null, 'x', 3, [], { themes: 'no' }]) expect(parseKitManifest(raw).themes).toEqual([]);
  });

  it('leaves out kits the app does not know and unsafe names', () => {
    const m = parseKitManifest({
      themes: [
        { key: 'pilot', accent: '--wood' },
        { key: 'lab', accent: 'color:red', recolour: null },
        { key: 'occult', accent: '--violet', recolour: { attr: 'x"y', default: 'a', options: { a: { tokens: {} } } }, frameBorder: '../evil.js' },
      ],
    });
    expect(m.themes.map((t) => t.key)).toEqual(['occult']);
    expect(m.themes[0].recolour).toBeNull();
    expect(m.themes[0].frameBorder).toBeNull();
  });

  it('falls back to the kit default option', () => {
    const t = manifest.themes.find((x) => x.key === 'survival')!;
    expect(kitOption(t, 'walnut')).toBe('walnut');
    expect(kitOption(t, 'plastic')).toBe('oak');
    expect(kitOption(t, undefined)).toBe('oak');
  });
});

describe('choosing a kit look', () => {
  const base = defaultAppearance('classic');

  it('puts the kit over Survival glass, and Classic or Survival take it off', () => {
    const kit = pickLook(base, kitLookId('lab'));
    expect(kit).toMatchObject({ theme: 'survival', kit: 'lab' });
    expect(lookIdOf(kit)).toBe('kit-lab');
    expect(activeKit(kit)).toBe('lab');
    expect(pickLook(kit, 'classic')).toMatchObject({ theme: 'classic', kit: '' });
    expect(lookIdOf(pickLook(kit, 'survival'))).toBe('survival');
    expect(pickLook(kit, 'kit-nothing')).toBe(kit);
  });

  it('never clashes with the app own survival theme', () => {
    expect(kitLookId('survival')).toBe('kit-survival');
    expect(kitOfLookId('survival')).toBeNull();
    expect(kitOfLookId('kit-survival')).toBe('survival');
  });

  it('is kept with the other look settings, options per kit', () => {
    const chosen = { ...pickLook(base, 'kit-country'), kitOptions: { country: 'blue', survival: 'pine' } };
    const back = parseAppearance(JSON.stringify(chosen), 'classic');
    expect(back.kit).toBe('country');
    expect(back.kitOptions).toEqual({ country: 'blue', survival: 'pine' });
  });

  it('forgets a kit or option it does not know, and starts with none', () => {
    expect(defaultAppearance('survival').kit).toBe('');
    const back = parseAppearance(JSON.stringify({ theme: 'survival', kit: 'pilot', kitOptions: { lab: 'u"v', nope: 'x', military: 7 } }), 'classic');
    expect(back.kit).toBe('');
    expect(back.kitOptions).toEqual({});
    expect(parseAppearance(JSON.stringify({ theme: 'survival' }), 'classic').kit).toBe('');
  });

  it('only draws a kit over Survival glass', () => {
    expect(activeKit({ ...base, theme: 'classic', kit: 'occult' })).toBe('');
  });
});

describe('falling back when a kit cannot be drawn', () => {
  const full = { supports: () => true, registerProperty: () => undefined };
  it('needs relative OKLCH colours, @property and container queries', () => {
    expect(kitsSupported(full)).toBe(true);
    expect(kitsSupported(undefined)).toBe(false);
    expect(kitsSupported({ supports: () => true })).toBe(false);
    expect(kitsSupported({ ...full, supports: (_p: string, v?: string) => !String(v).includes('from') })).toBe(false);
    expect(
      kitsSupported({
        ...full,
        supports: () => {
          throw new Error('old engine');
        },
      }),
    ).toBe(false);
  });

  it('keeps the Lucide icon when the kit draws none of that name', () => {
    const t = manifest.themes[0];
    expect(kitIconId(t, 'hub')).toBe(`${t.key}-icon-hub`);
    expect(kitIconId(t, 'unicorn')).toBeNull();
    expect(kitIconId(null, 'hub')).toBeNull();
    expect(kitIconId(t, undefined)).toBeNull();
  });
});

describe('kit colours', () => {
  it('converts OKLCH like CSS does', () => {
    expect(oklchToHex([1, 0, 0])).toBe('#ffffff');
    expect(oklchToHex([0, 0, 0])).toBe('#000000');
    expect(oklchToHex(parseOklch('oklch(.6279 .2577 29.23)')!)).toBe('#ff0000');
    expect(parseOklch('oklch(45.2% 0.077 54deg)')).toEqual([0.452, 0.077, 54]);
    expect(parseOklch('#fff')).toBeNull();
  });

  it('keeps the app text, headings and button labels readable (AA) on every kit and option', () => {
    for (const t of manifest.themes) {
      for (const opt of Object.keys(t.recolour!.options)) {
        const p = kitPalette(t, opt);
        const at = `${t.key}/${opt}`;
        for (const bg of [p.surface, p.surface2, p.deep]) {
          expect(contrastRatio(KIT_TEXT_CHECK.body, bg), `${at} body`).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
          expect(contrastRatio(KIT_TEXT_CHECK.quiet, bg), `${at} quiet`).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
          expect(contrastRatio(p.head, bg), `${at} heading`).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
        }
        for (const bg of [p.btnTop, p.btnBot]) expect(contrastRatio(p.btnText, bg), `${at} button`).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
      }
    }
  });

  it('follows the recolour option', () => {
    const t = manifest.themes.find((x) => x.key === 'survival')!;
    expect(kitPalette(t, 'walnut').btnBot).not.toBe(kitPalette(t, 'pine').btnBot);
    const v = kitVars(t, 'oak');
    expect(v['--kit-texture']).toBe('var(--bk-sv-canvas)');
    expect(v['--kit-frame-slice']).toBe('24');
    // A light kit keeps a dark backdrop under the app's light text.
    expect(kitVars(manifest.themes.find((x) => x.key === 'country')!, 'red')['--kit-backdrop']).not.toContain('--page-bg');
  });
});

/** #rrggbb mixed like CSS color-mix(in srgb, a p%, b). */
const mixHex = (a: string, p: number, b: string) => {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(ch(a, i) * p + ch(b, i) * (1 - p)).toString(16).padStart(2, '0')).join('');
};

describe('the lit switches read on every look (theme/lit.css)', () => {
  const lit = (readFileSync as (p: URL, enc: 'utf8') => string)(new URL('./lit.css', import.meta.url), 'utf8');
  const block = (sel: string) => {
    const body = lit.slice(lit.indexOf(sel + ' {')).match(/\{([^}]*)\}/)?.[1] ?? '';
    const v = (n: string) => body.match(new RegExp(`--pz-lit-${n}: ([^;]+);`))?.[1].trim() ?? '';
    return { ground: v('ground'), edge: v('edge'), text: v('text') };
  };

  it('Classic, both Glass tones: off edges 3:1, off text 4.5:1 on the ground', () => {
    const looks = [block('html'), block('html[data-theme="survival"][data-glass-tone="warm"]')];
    for (const l of looks) {
      expect(l.ground).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrastRatio(l.edge, l.ground), `edge ${l.edge} on ${l.ground}`).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(l.text, l.ground), `text ${l.text} on ${l.ground}`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio('#f8fafc', mixHex('#fbbf24', 0.2, l.ground))).toBeGreaterThanOrEqual(7);
    }
  });

  it('under every kit and recolour: the same, from the kit\'s own deep and head', () => {
    const k = block('html[data-kit-ready]');
    expect(k.ground).toBe('var(--kit-deep)');
    const pct = (v: string) => Number(v.match(/var\(--kit-head\) (\d+)%/)?.[1]) / 100;
    for (const t of manifest.themes) {
      for (const opt of t.recolour ? Object.keys(t.recolour.options) : [null]) {
        const p = kitPalette(t, opt);
        const edge = mixHex(p.head, pct(k.edge), p.deep);
        const text = mixHex(p.head, pct(k.text), p.deep);
        expect(contrastRatio(edge, p.deep), `${t.key}/${opt} edge`).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(text, p.deep), `${t.key}/${opt} text`).toBeGreaterThanOrEqual(4.5);
        // The edge also reads on the column's kit surface around the switch.
        expect(contrastRatio(edge, p.surface), `${t.key}/${opt} edge on surface`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('the switches use those colours, nothing fixed', () => {
    expect(lit).not.toMatch(/rgb\(100 116 139/);
    expect(lit).toContain('box-shadow: inset 0 0 0 1px var(--pz-lit-edge);');
    expect(lit).toContain('color: var(--pz-lit-text);');
  });
});
