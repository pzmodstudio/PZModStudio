import { describe, expect, it } from 'vitest';

// Read as text from disk (a CSS import comes out empty in the tests); the project has no Node types.
const nodeFs = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync: (u: URL, enc: string) => string };
const css = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
const fx = css('menuFx.css');
const radial = css('radial.css');

/** Every rule of `text` whose block sets `prop`, as its selector. */
const selectorsSetting = (text: string, prop: string) =>
  [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) => new RegExp(`(^|[;\\s])${prop}\\s*:`).test(body) && !/:\s*none/.test(body.match(new RegExp(`${prop}\\s*:[^;]*`))?.[0] ?? '')).map(([, sel]) => sel.trim());

describe('the menus stand still under reduced motion', () => {
  it('the list: every animated or moving part is switched off', () => {
    expect(fx).toMatch(/\[data-motion="reduced"\] :is\(\.pz-ctx-menu, \.pz-ctx-row, \.pz-ctx-bar, \.pz-ctx-row-body, \.pz-ctx-chip\) \{\s*animation: none !important;\s*transition: none !important;/);
    expect(fx).toMatch(/\[data-motion="reduced"\] \.pz-ctx-row \.pz-ctx-row-body,\s*\[data-motion="reduced"\] \.pz-ctx-row \.pz-ctx-bar \{\s*transform: none !important;/);
    for (const sel of selectorsSetting(fx, 'animation')) expect(sel).toMatch(/pz-ctx-(menu|row)/);
  });
  it('the ring: everything in it, and no lift or press', () => {
    expect(radial).toMatch(/\[data-motion="reduced"\] \.pz-radial,\s*\[data-motion="reduced"\] \.pz-radial \* \{\s*animation: none !important;\s*transition: none !important;/);
    expect(radial).toMatch(/\[data-motion="reduced"\] \.pz-radial :is\(\.pz-radial-wedge, \.pz-radial-glow, \.pz-radial-icon\)\.is-hi \{\s*translate: none !important;/);
    expect(radial).toMatch(/\[data-motion="reduced"\] \.pz-radial \.is-press \{\s*scale: none !important;/);
    for (const sel of selectorsSetting(radial, 'animation')) expect(sel).toMatch(/pz-radial/);
  });
  it('moves only with transform and opacity (no layout)', () => {
    for (const text of [fx, radial]) {
      for (const [, body] of text.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)) {
        const props = [...body.matchAll(/^\s*([a-z-]+):/gm)].map((m) => m[1]);
        for (const p of props) expect(['opacity', 'transform', 'scale', 'rotate', 'translate']).toContain(p);
      }
    }
  });
});

// ---- contrast of the text on the tinted backgrounds ----
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: number[], b: number[], p: number) => a.map((v, i) => v * p + b[i] * (1 - p));
const lum = (c: number[]) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const tones = (block: string) => Object.fromEntries([...block.matchAll(/--tone-(\w+): (#[0-9a-f]{6})/g)].map((m) => [m[1], hex(m[2])]));

describe('the tones stay readable', () => {
  const classic = tones(fx.slice(0, fx.indexOf('[data-theme="survival"]')));
  const survival = { ...classic, ...tones(fx.slice(fx.indexOf('[data-theme="survival"]'))), fav: hex('#e2b93b') };
  const looks = [
    { name: 'classic', bg: hex('#0f172a'), text: hex('#e2e8f0'), tones: classic },
    { name: 'survival', bg: hex('#241f14'), text: hex('#f3ead2'), tones: survival },
  ];
  it('six tones in each look', () => {
    for (const l of looks) expect(Object.keys(l.tones).sort()).toEqual(['danger', 'fav', 'go', 'good', 'look', 'neutral']);
  });
  for (const l of looks) {
    it(`${l.name}: the label on a hovered row (tone 22%) and the icon on its chip`, () => {
      for (const [name, c] of Object.entries(l.tones)) {
        const row = mix(c, l.bg, 0.22);
        expect(contrast(l.text, row), `${name} row`).toBeGreaterThanOrEqual(4.5);
        const chip = mix(c, l.bg, 0.28);
        expect(contrast(c, chip), `${name} icon`).toBeGreaterThanOrEqual(3);
      }
    });
    it(`${l.name}: the ring's lit wedge (tone 36%) under its light icon, the centre's name (tone 16%)`, () => {
      for (const [name, c] of Object.entries(l.tones)) {
        expect(contrast(l.text, mix(c, l.bg, 0.36)), `${name} wedge`).toBeGreaterThanOrEqual(3);
        expect(contrast(l.text, mix(c, l.bg, 0.16)), `${name} centre`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
