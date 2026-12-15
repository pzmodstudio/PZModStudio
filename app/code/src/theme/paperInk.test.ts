import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';
import manifestRaw from '../../public/kits/manifest.json';
import { defaultAppearance, resolveAppearance } from './appearance';
import { KIT_MIN_CONTRAST, kitPalette, oklchToHex, parseKitManifest, parseOklch } from './kits';
import { THEME_TEXT, contrastRatio } from './text';

/**
 * Words on paper and on the top bar's labels read at AA (4.5:1):
 * - Glass: the dark ink on the clearest paper the settings allow, over the darkest page.
 * - A kit: paper becomes the kit's surface with the app's light text, the top bar's chips a plate
 *   of the kit's deep surface; every kit and recolour option, every colour those words use.
 */

const read = (rel: string) => (readFileSync as (p: URL, enc: 'utf8') => string)(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const tokens = read('./tokens.css');
const kitsCss = read('./kits.css');
const tailwind = read('../../node_modules/tailwindcss/theme.css');
const manifest = parseKitManifest(manifestRaw);
/** The app's light text (slate 100-400) a kit keeps. */
const THEME_TEXT_RAMP = THEME_TEXT.classic.ramp.slice(0, 4);

/** The declarations of the first rule whose selector starts with `selector`. */
const block = (css: string, selector: string): Record<string, string> => {
  const at = css.indexOf(selector);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
};

/** #rrggbb over #rrggbb at `a` (CSS alpha compositing). */
const over = (top: string, a: number, under: string) => {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(ch(top, i) * a + ch(under, i) * (1 - a)).toString(16).padStart(2, '0')).join('');
};

/** A Tailwind colour as #rrggbb (its theme writes OKLCH). */
const tw = (name: string) => {
  const m = tailwind.match(new RegExp(`--color-${name}:\\s*([^;]+);`));
  expect(m, name).not.toBeNull();
  return oklchToHex(parseOklch(m![1])!);
};

/** What the active profile card, the notes and the guides write on paper. */
const ON_PAPER = ['slate-100', 'slate-200', 'slate-300', 'slate-400', 'slate-500', 'emerald-200', 'emerald-300', 'emerald-400', 'amber-200', 'amber-300', 'amber-400', 'red-200', 'red-300', 'red-400', 'sky-200', 'sky-300'];
/** What the top bar's chips write (profile, build, conflicts, diagnostics, search, version). */
const ON_CHIPS = ['slate-100', 'slate-200', 'slate-300', 'slate-400', 'emerald-200', 'emerald-300', 'emerald-400', 'amber-200', 'amber-400', 'red-200', 'sky-200', 'cyan-300'];

const paperFloor = Number(resolveAppearance({ ...defaultAppearance('survival'), paperClear: 100 }, { reducedTransparency: false }).vars['--pz-paper-a']);

describe('Glass paper: dark ink on light paper', () => {
  const looks = [
    { name: 'classic', paper: '#e2e8f0', ink: block(tokens, '[data-theme="survival"] .pz-ink,') },
    { name: 'warm', paper: '#efe6cc', ink: block(tokens, '[data-theme="survival"][data-glass-tone="warm"] .pz-ink,') },
  ];

  it('keeps the paper dense enough whatever the "more see-through" slider says', () => {
    expect(paperFloor).toBeGreaterThanOrEqual(0.85);
  });

  for (const look of looks) {
    it(`${look.name}: every ink on the clearest paper over a black page reads at 4.5:1`, () => {
      const ground = over(look.paper, paperFloor, '#000000');
      for (const c of ON_PAPER) {
        const ink = look.ink[`--color-${c}`];
        if (!ink) continue;
        expect(contrastRatio(ink, ground), `${look.name} ${c} ${ink} on ${ground}`).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
      }
      expect(contrastRatio(look.ink['--pz-text'], ground)).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
    });
  }

  it('the Hub light faces: their ink on their paper', () => {
    const hub = read('../components/hub/hub.css');
    const ink = block(hub, '.hub-ink {');
    for (const c of ['slate-100', 'slate-200', 'slate-300', 'slate-400', 'emerald-300', 'emerald-400', 'amber-300', 'amber-400', 'red-300']) {
      expect(contrastRatio(ink[`--color-${c}`], '#efe6cc'), c).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
    }
  });
});

describe('under a kit', () => {
  it('paper takes back every ink colour Glass gives it, so the app light text shows', () => {
    const reset = block(kitsCss, 'html[data-kit-ready][data-kit] :is(.pz-surface-paper, .pz-note):is(.pz-surface-paper, .pz-note)');
    const inks = [
      block(tokens, '[data-theme="survival"] .pz-ink,'),
      block(tokens, '[data-contrast="high"][data-theme="survival"] .pz-ink,'),
      block(read('./components.css'), '[data-theme="survival"][data-paper="paper"] .pz-surface-paper {\n  --color-violet'),
    ];
    for (const ink of inks) for (const name of Object.keys(ink)) if (name !== '--pz-heading-color') expect(reset[name], name).toBe('inherit');
    expect(reset['--pz-heading-color']).toBe('var(--kit-head)');
  });

  it('the top bar chips take back the profile chip ink (.pz-ink)', () => {
    const plate = block(kitsCss, 'html[data-kit-ready][data-kit] .pz-top :is(.pz-top-chip, .pz-chip, .pz-badge, .pz-prof):is(');
    for (const c of ON_CHIPS) expect(plate[`--color-${c}`], c).toBe('inherit');
    expect(plate['--color-slate-500']).toBe('var(--color-slate-400)');
  });

  it('every kit and option: the light text on its surfaces (paper) and its deep plate (chips) reads at 4.5:1', () => {
    for (const t of manifest.themes) {
      for (const opt of Object.keys(t.recolour!.options)) {
        const p = kitPalette(t, opt);
        const at = `${t.key}/${opt}`;
        for (const bg of [p.surface, p.surface2, p.deep]) {
          for (const c of THEME_TEXT_RAMP) expect(contrastRatio(c, bg), `${at} ramp ${c} on ${bg}`).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
          for (const c of ON_PAPER.filter((x) => !x.startsWith('slate'))) expect(contrastRatio(tw(c), bg), `${at} paper ${c} on ${bg}`).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
          expect(contrastRatio(p.head, bg), `${at} heading`).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
        }
        for (const c of ON_CHIPS) expect(contrastRatio(tw(c), p.deep), `${at} chip ${c} on ${p.deep}`).toBeGreaterThanOrEqual(KIT_MIN_CONTRAST);
      }
    }
  });
});
