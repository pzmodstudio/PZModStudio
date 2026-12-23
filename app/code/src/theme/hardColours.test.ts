import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const HARD = new RegExp(`(?<![\\w-])(?:bg|text|border|ring|from|to)-(?:${PALETTE})-(?:50|[1-9]00|950)(?![\\w-])`, 'g');
const countHardColours = (source: string): number => (source.match(HARD) ?? []).length;

type Fs = {
  readFileSync: (p: URL, enc: 'utf8') => string;
  readdirSync: (p: URL, o: { withFileTypes: true }) => { name: string; isDirectory(): boolean }[];
  writeFileSync: (p: URL, data: string) => void;
};
const fs: Fs = { readFileSync, readdirSync, writeFileSync } as Fs;

const srcRoot = new URL('../', import.meta.url);
const baselineUrl = new URL('./hardColours.baseline.json', import.meta.url);
const SOURCE = /\.(tsx?|css)$/;
const TEST = /\.test\.tsx?$/;

const walk = (dir: URL, prefix: string): Record<string, number> =>
  fs.readdirSync(dir, { withFileTypes: true }).reduce<Record<string, number>>((acc, e) => {
    if (e.isDirectory()) return { ...acc, ...walk(new URL(`${e.name}/`, dir), `${prefix}${e.name}/`) };
    if (!SOURCE.test(e.name) || TEST.test(e.name)) return acc;
    const n = countHardColours(fs.readFileSync(new URL(e.name, dir), 'utf8'));
    return n > 0 ? { ...acc, [`${prefix}${e.name}`]: n } : acc;
  }, {});

const baseline: Record<string, number> = JSON.parse(fs.readFileSync(baselineUrl, 'utf8'));
const seeding = Object.keys(baseline).length === 0;
// @ts-expect-error node's process, in a test that runs on node
const lowering = process.env.COLOURS_BASELINE === '1';

describe('hard Tailwind colours only go down', () => {
  const now = walk(srcRoot, '');

  it.skipIf(!lowering)('lowers the baseline to the current counts', () => {
    const next = Object.fromEntries(
      Object.entries(now)
        .filter(([f, n]) => n <= (baseline[f] ?? (seeding ? Infinity : 0)))
        .sort(([a], [b]) => a.localeCompare(b)),
    );
    fs.writeFileSync(baselineUrl, JSON.stringify(next, null, 2) + '\n');
  });

  it.skipIf(lowering)('no file has more hard colours than its baseline', () => {
    const raised = Object.entries(now)
      .filter(([f, n]) => n > (baseline[f] ?? 0))
      .map(([f, n]) => `${f}: ${baseline[f] ?? 0} -> ${n}`);
    expect(raised, 'use semantic colours (bg-surface, text-ink, border-line...) in new code').toEqual([]);
  });

  it.skipIf(lowering)('the baseline is not stale (run npm run colours:baseline after lowering)', () => {
    const stale = Object.entries(baseline)
      .filter(([f, n]) => (now[f] ?? 0) < n)
      .map(([f, n]) => `${f}: ${n} -> ${now[f] ?? 0}`);
    expect(stale).toEqual([]);
  });
});
