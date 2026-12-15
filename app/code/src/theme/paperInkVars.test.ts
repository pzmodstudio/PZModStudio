import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';
import { oklchToHex, parseOklch } from './kits';
import { MIN_CONTRAST, contrastRatio } from './text';
import { resolveKinds } from './textKinds';

const read = (rel: string) => (readFileSync as (p: URL, enc: 'utf8') => string)(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const hex = (c: string) => {
  const rgb = c.match(/^rgb\((\d+) (\d+) (\d+)\)$/);
  if (rgb) return '#' + rgb.slice(1).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
  return c.startsWith('oklch') ? oklchToHex(parseOklch(c)!) : c;
};
const inks = (css: string, name: string) => [...css.matchAll(new RegExp(`${name}:\\s*([^;}]+)`, 'g'))].map((m) => m[1].trim()).filter((v) => v !== 'initial');

const SURVIVAL_PAPERS = ['#ebe1c5', '#f6f0dc', oklchToHex(parseOklch('oklch(0.76 0.048 76)')!)];
const FACED = /--sv-face:(#[0-9a-f]{6});--pz-paper-ink:(#[0-9a-f]{6});--pz-paper-ink-soft:(#[0-9a-f]{6})/g;
const HUB_PAPERS = ['#efe6cc', '#d6c08a'];

describe('quiet text on paper reads at AA', () => {
  it('the player colours of text kinds give way to the paper ink', () => {
    const css = resolveKinds({ quiet: { color: '#cbd5e1' }, body: { color: '#e2e8f0' }, button: { color: '#f1f5f9' }, tooltip: { color: '#f1f5f9' }, menu: { color: '#f1f5f9' } }).css;
    expect(css).toContain('color: var(--pz-paper-ink-soft, var(--pz-paper-ink, var(--pz-text-quiet-color))) !important;');
    expect(css).toContain('color: var(--pz-paper-ink, var(--pz-text-body-color)) !important;');
    expect(css).toContain('color: var(--pz-text-button-color) !important;');
    expect(css).toContain('color: var(--pz-paper-ink, var(--pz-text-tooltip-color)) !important;');
    expect(css).toContain('color: var(--pz-paper-ink, var(--pz-text-menu-color)) !important;');
  });

  it('Survival draws its paper with an ink set for it', () => {
    const kit = read('../../public/kits/survival/kit.css');
    expect(kit).toMatch(/:is\(\.pz-side,\.pz-menu,[^)]*\.pz-tooltip\)\{--pz-paper-ink:/);
    expect(kit).toMatch(/\[data-part="note"\]\.hub-step,[^{]*\{--pz-paper-ink:/);
    const tipInk = kit.match(/\.pz-tooltip\)\{--pz-paper-ink:([^;]+);/)![1];
    for (const paper of SURVIVAL_PAPERS) expect(contrastRatio(hex(tipInk), paper), `tooltip ${tipInk} on ${paper}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
    const soft = inks(kit.replace(FACED, ''), '--pz-paper-ink-soft');
    expect(soft.length).toBeGreaterThan(2);
    for (const ink of soft) for (const paper of SURVIVAL_PAPERS) expect(contrastRatio(hex(ink), paper), `${ink} on ${paper}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it("Survival's Hub objects (steel, plate, lockers, planks, chalkboard, slips) give an ink that reads on their face", () => {
    const kit = read('../../public/kits/survival/kit.css');
    const faces = [...kit.matchAll(FACED)];
    expect(faces.length).toBeGreaterThanOrEqual(8);
    for (const [, face, ink, soft] of faces) {
      expect(contrastRatio(ink, face), `${ink} on ${face}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(contrastRatio(soft, face), `${soft} on ${face}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
    for (const sel of ['[data-card="collection"]', '[data-card="accounts"]', '[data-card="profiles"]', '[data-card="servers"]', '[data-card="week"]', '[data-card="favorites"]', '[data-look-tab="HOME"] .hub-board']) expect(kit).toContain(sel);
  });

  it("the Hub's light faces give their own ink", () => {
    const hub = read('../components/hub/hub.css');
    const soft = inks(hub, '--pz-paper-ink-soft');
    expect(soft).toHaveLength(1);
    for (const paper of HUB_PAPERS) expect(contrastRatio(soft[0], paper)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it('the high-contrast quiet rule and the label tint take the paper ink first', () => {
    const type = read('./type.css');
    expect(type).toContain('color: var(--pz-paper-ink-soft, currentColor) !important;');
    expect(type).toContain('color: var(--pz-paper-ink-soft, color-mix(');
  });
});
