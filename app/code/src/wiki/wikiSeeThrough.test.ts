import { describe, expect, it } from 'vitest';
import { coversTarget } from './wikiSeeThrough';

const win = { x: 500, y: 100, w: 400, h: 500 };
const nodeFs = 'node:fs';
const { readFileSync } = (await import(nodeFs)) as { readFileSync: (u: URL, enc: string) => string };
const css = readFileSync(new URL('./wikiWindow.css', import.meta.url), 'utf8');

describe('the wiki window over a lit control', () => {
  it('is see-through only while a lit control is under it', () => {
    expect(coversTarget(win, { x: 600, y: 200, w: 50, h: 20 })).toBe(true);
    expect(coversTarget(win, { x: 480, y: 200, w: 40, h: 20 })).toBe(true);
    expect(coversTarget(win, { x: 100, y: 200, w: 50, h: 20 })).toBe(false);
    expect(coversTarget(win, { x: 900, y: 200, w: 50, h: 20 })).toBe(false);
    expect(coversTarget(win, null)).toBe(false);
  });
  it('is solid while it is being moved', () => {
    expect(coversTarget(win, { x: 600, y: 200, w: 50, h: 20 }, true)).toBe(false);
  });
  it('keeps the target visible even with the pointer over the wiki', () => {
    expect(css).toMatch(/\.pz-wiki-win\[data-seethrough\]\s*\{\s*opacity: 0\.45;/);
  });
});
