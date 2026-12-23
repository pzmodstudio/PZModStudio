import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { MIN_CONTRAST, contrastRatio } from './text';

type Fs = { read: (p: URL | string, enc: 'utf8') => string; list: (p: URL | string) => string[]; isDir: (p: URL | string) => boolean };
const fs: Fs = {
  read: readFileSync as Fs['read'],
  list: readdirSync as Fs['list'],
  isDir: (p) => (statSync as (p: URL | string) => { isDirectory: () => boolean })(p).isDirectory(),
};
const read = (rel: string) => fs.read(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const tsxFiles = (dir: URL): URL[] =>
  fs.list(dir).flatMap((name) => {
    const url = new URL(name, dir);
    if (fs.isDir(url)) return tsxFiles(new URL(`${name}/`, dir));
    return name.endsWith('.tsx') ? [url] : [];
  });

const KIT = read('../../public/kits/survival/kit.css');
const rule = (needle: string) => {
  const at = KIT.indexOf(needle);
  expect(at, needle).toBeGreaterThan(-1);
  return KIT.slice(at, KIT.indexOf('}', at));
};

describe('buttons keep their role, so every look draws their words', () => {
  it('a pill or go button in the markup is also a .pz-btn', () => {
    const loose: string[] = [];
    for (const file of tsxFiles(new URL('../components/', import.meta.url))) {
      const text = fs.read(file, 'utf8');
      for (const m of text.matchAll(/['"`]([^'"`\n]*\bpz-(?:pill|go)-s\b[^'"`\n]*)['"`]/g))
        if (!/\bpz-btn\b/.test(m[1]) && !/ActionButton/.test(text.slice(Math.max(0, m.index! - 200), m.index))) loose.push(`${file.pathname.split('/components/')[1]}: ${m[1].slice(0, 60)}`);
    }
    expect(loose).toEqual([]);
  });

  it("Survival's keys, signal buttons and red buttons declare the ink their words take", () => {
    const faces = [...KIT.matchAll(/--sv-face:(#[0-9a-f]{6});--pz-paper-ink:(#[0-9a-f]{6});--pz-paper-ink-soft:(#[0-9a-f]{6})/g)].map((m) => m.slice(1));
    for (const face of ['#d5ccb1', '#cf651a', '#a8382a']) {
      const hit = faces.find(([f]) => f === face);
      expect(hit, face).toBeTruthy();
      expect(contrastRatio(hit![1], face)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(contrastRatio(hit![2], face)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });

  it("Survival's paper menus, clipboards and slips turn the Studio's light slate text into ink", () => {
    const paper = rule(':is(.pz-menu,.pz-dialog,.pz-toast){--color-slate-50:');
    for (const shade of [100, 200, 300, 400, 500]) expect(paper).toMatch(new RegExp(`--color-slate-${shade}:rgb\\((\\d+) (\\d+) (\\d+)\\)`));
    const ink = (shade: number) => {
      const [, r, g, b] = paper.match(new RegExp(`--color-slate-${shade}:rgb\\((\\d+) (\\d+) (\\d+)\\)`))!;
      return '#' + [r, g, b].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
    };
    for (const shade of [200, 400]) expect(contrastRatio(ink(shade), '#cec7b5')).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(contrastRatio('#6b5d4c', '#cec7b5')).toBeGreaterThanOrEqual(3);
  });

  it('a quiet button on paper takes the paper ink', () => {
    expect(KIT).toContain(':is(.pz-dialog,.pz-menu,.pz-toast) .pz-btn-quiet{color:');
  });

  it("Classic's and Glass's main buttons hold white words at AA", () => {
    const tokens = read('./tokens.css');
    expect(tokens).toContain('--pz-btn-primary-bg: var(--color-emerald-700);');
    expect(contrastRatio('#ffffff', '#007a55')).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(contrastRatio('#ffffff', '#08805e')).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(contrastRatio('#ffffff', '#047857')).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it('dim slate text on dark glass is lifted to AA', () => {
    const type = read('./type.css');
    expect(type).toContain(':where(html) :is(.text-slate-500, .text-ink-5):where(:not(.hub-ink *, .pz-btn *, html[data-theme="survival"][data-paper="paper"]:not([data-kit-ready]) .pz-surface-paper *))');
    expect(contrastRatio('#8698b0', '#172543')).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });
});
