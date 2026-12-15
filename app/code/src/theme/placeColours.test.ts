import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';
import { defaultAppearance, resolveAppearance } from './appearance';
import { THEME_TEXT, contrastRatio } from './text';
import type { ActiveTab } from '../types';

const css = (readFileSync as (p: URL, enc: 'utf8') => string)(new URL('./placeColours.css', import.meta.url), 'utf8');
const TABS: ActiveTab[] = ['HOME', 'MOD_LIST', 'HEALTH', 'BROWSE', 'DOWNLOADS', 'SERVERS', 'PROFILES', 'SAVES', 'WHATS_NEW', 'MAPS', 'MERGER', 'MONITOR', 'DEVELOPER', 'SETTINGS'];

const places = [...css.matchAll(/((?:\[data-look-tab(?:="[A-Z_]+")?\](?:,\s*)?)+)\s*\{\s*--pz-place:\s*(#[0-9a-f]{6});\s*--pz-place-ink:\s*(#[0-9a-f]{6});/g)].flatMap((m) =>
  [...m[1].matchAll(/\[data-look-tab(?:="([A-Z_]+)")?\]/g)].map((t) => ({ tab: t[1] ?? '*', light: m[2], ink: m[3] })),
);

const over = (top: string, a: number, under: string) => {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(ch(top, i) * a + ch(under, i) * (1 - a)).toString(16).padStart(2, '0')).join('');
};

const hue = (h: string) => {
  const [r, g, b] = [0, 1, 2].map((i) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16) / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d === 0) return -1;
  const x = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (x * 60 + 360) % 360;
};

const paperFloor = Number(resolveAppearance({ ...defaultAppearance('survival'), paperClear: 100 }, { reducedTransparency: false }).vars['--pz-paper-a']);

describe('section titles in the colour of their place', () => {
  it('every screen has one', () => {
    for (const tab of TABS) expect(places.some((p) => p.tab === tab), tab).toBe(true);
    expect(places.some((p) => p.tab === '*')).toBe(true);
  });

  it('never red: red reads as an error', () => {
    for (const p of places) for (const c of [p.light, p.ink]) {
      const h = hue(c);
      expect(h < 20 || h > 335, `${p.tab} ${c} hue ${h}`).toBe(false);
    }
  });

  it('light on glass and Classic panels at AA', () => {
    for (const p of places) for (const th of Object.values(THEME_TEXT)) {
      expect(contrastRatio(p.light, th.lightPanel), `${p.tab} ${p.light} on ${th.lightPanel}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('dark ink on the clearest paper at AA', () => {
    for (const p of places) for (const paper of ['#e2e8f0', '#efe6cc']) {
      const ground = over(paper, paperFloor, '#000000');
      expect(contrastRatio(p.ink, ground), `${p.tab} ${p.ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
