import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';

const read = (name: string) => (readFileSync as (p: URL, enc: 'utf8') => string)(new URL(name, import.meta.url), 'utf8');
const semantic = read('./semantic.css');
const tokens = read('./tokens.css');

const NAMES = ['surface', 'surface-2', 'line', 'ink', 'ink-quiet', 'accent', 'good', 'warn', 'bad', 'info'];
const mapped = Object.fromEntries([...semantic.matchAll(/--color-([\w-]+):\s*var\((--[\w-]+)\)/g)].map((m) => [m[1], m[2]]));

const SLATE: Record<string, number> = {
  'surface-deep': 950, 'surface-base': 900, 'surface-up': 800, 'surface-hi': 700, 'surface-top': 600,
  'line-faint': 900, 'line-soft': 800, 'line-strong': 700, 'line-hi': 600, 'line-top': 500,
  'ink-1': 100, 'ink-2': 200, 'ink-3': 300, 'ink-4': 400, 'ink-5': 500, 'ink-6': 600, 'ink-7': 700,
};
const STATUS: Record<string, string> = { good: 'emerald', warn: 'amber', bad: 'red', info: 'sky' };
const SHADES = [50, 100, 200, 300, 500, 600, 700, 800, 900, 950];

describe('semantic colours', () => {
  it('declares every name, read inline so a kit override reaches the class', () => {
    const expected = [
      ...NAMES,
      ...Object.keys(SLATE),
      ...Object.keys(STATUS).flatMap((s) => SHADES.map((n) => `${s}-${n}`)),
    ];
    expect(Object.keys(mapped).sort()).toEqual([...expected].sort());
    expect(semantic).toContain('@theme inline');
  });

  it.each(NAMES)('%s reads a variable Classic defines, so Glass and kits inherit it', (name) => {
    const v = mapped[name];
    const classic = tokens.slice(tokens.indexOf(':root,'), tokens.indexOf('[data-theme="survival"] {'));
    const palette = v.startsWith('--color-');
    expect(palette || classic.includes(`${v}:`)).toBe(true);
  });

  it.each(Object.entries(SLATE))('%s is the same shade as slate-%i, so the computed colour never changes', (name, shade) => {
    expect(mapped[name]).toBe(`--color-slate-${shade}`);
  });

  it.each(Object.entries(STATUS))('%s-N is the same shade of %s as its palette name', (status, palette) => {
    for (const n of SHADES) expect(mapped[`${status}-${n}`]).toBe(`--color-${palette}-${n}`);
    expect(mapped[status]).toBe(`--color-${palette}-400`);
  });

  it('is imported by index.css', () => {
    expect(read('../index.css')).toContain('./theme/semantic.css');
  });
});
