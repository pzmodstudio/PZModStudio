import { describe, expect, it } from 'vitest';
// @ts-expect-error
import { readFileSync, readdirSync } from 'node:fs';

type Fs = {
  readFileSync: (p: URL, enc: 'utf8') => string;
  readdirSync: (p: URL, o: { withFileTypes: true }) => { name: string; isDirectory(): boolean }[];
};
const fs: Fs = { readFileSync, readdirSync } as Fs;

const srcRoot = new URL('../', import.meta.url);
const SOURCE = /\.tsx?$/;
const TEST = /\.test\.tsx?$/;
const SLIPS: [string, RegExp][] = [
  ['&& without a space', /[^\s&]&&|&&[^\s&=]/],
  ['= without a space after', / =[({]/],
  ['object key without a space', /^\s+[A-Za-z_]\w*:[A-Za-z_]\w* (===|!==|\?|&&|\|\|)/],
];

const walk = (dir: URL, prefix: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return walk(new URL(`${e.name}/`, dir), `${prefix}${e.name}/`);
    if (!SOURCE.test(e.name) || TEST.test(e.name)) return [];
    return fs
      .readFileSync(new URL(e.name, dir), 'utf8')
      .split('\n')
      .flatMap((line, n) => SLIPS.filter(([, re]) => re.test(line)).map(([what]) => `${prefix}${e.name}:${n + 1}: ${what}`));
  });

describe('the spacing slips a trimmed edit leaves', () => {
  it('no source line has one', () => {
    expect(walk(srcRoot, '')).toEqual([]);
  });
});
