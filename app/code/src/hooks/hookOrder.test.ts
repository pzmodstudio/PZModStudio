import { describe, expect, it } from 'vitest';
// @ts-expect-error
import { readFileSync, readdirSync } from 'node:fs';

type Fs = {
  readFileSync: (p: URL, enc: 'utf8') => string;
  readdirSync: (p: URL, o: { withFileTypes: true }) => { name: string; isDirectory(): boolean }[];
};
const fs: Fs = { readFileSync, readdirSync } as Fs;

const COMPONENT = /^(export )?(default )?(function (use)?[A-Z]\w*|const (use)?[A-Z]\w*\s*(:.*?)?=\s*(<[^>]*>\s*)?(\(|\w+\s*=>|memo|forwardRef|React\.memo|React\.forwardRef))/;
const BODY_END = /^\}\)?;?\s*$/;
const HOOK = /^ {2}((const|let) [\w{}[\], ]+=\s*)?(React\.)?use[A-Z]\w*\s*[<(]/;
const BLOCK = /^ {2}(if \(|\} else|switch|try|\} catch|for |while )/;

const hooksAfterReturn = (source: string): { returnLine: number; hookLine: number }[] => {
  const lines = source.split('\n');
  const found: { returnLine: number; hookLine: number }[] = [];
  let start = -1;
  let ret = -1;
  lines.forEach((l, i) => {
    if (COMPONENT.test(l)) {
      start = i;
      ret = -1;
      return;
    }
    if (BODY_END.test(l)) {
      start = -1;
      ret = -1;
      return;
    }
    if (start < 0) return;
    const ownBlock = () => {
      for (let j = i - 1; j > start; j--) if (/^ {2}\S/.test(lines[j])) return BLOCK.test(lines[j]);
      return false;
    };
    const conditional = /^ {2}if \(.*\)\s*return\b/.test(l) || (/^ {4}return\b/.test(l) && ownBlock());
    if (ret < 0 && conditional) ret = i;
    if (ret >= 0 && HOOK.test(l)) {
      found.push({ returnLine: ret + 1, hookLine: i + 1 });
      ret = -1;
    }
  });
  return found;
};

const srcRoot = new URL('../', import.meta.url);
const walk = (dir: URL, prefix: string): [string, string][] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e): [string, string][] => {
    if (e.isDirectory()) return walk(new URL(`${e.name}/`, dir), `${prefix}${e.name}/`);
    if (!/\.tsx?$/.test(e.name) || /\.test\.tsx?$/.test(e.name)) return [];
    return [[`${prefix}${e.name}`, fs.readFileSync(new URL(e.name, dir), 'utf8')]];
  });

describe('a component calls every hook before any conditional return', () => {
  it('catches a hook after an early return, in both shapes', () => {
    const sameLine = ['export function A({ on }: { on: boolean }) {', '  const [a] = useState(0);', '  if (!on) return null;', '  const b = useMemo(() => a, [a]);', '  return b;', '}'].join('\n');
    const block = ['export const B: React.FC = ({ n }) => {', '  if (n === 0) {', '    return null;', '  }', '  useEffect(() => undefined, []);', '  return null;', '};'].join('\n');
    expect(hooksAfterReturn(sameLine)).toEqual([{ returnLine: 3, hookLine: 4 }]);
    expect(hooksAfterReturn(block)).toEqual([{ returnLine: 3, hookLine: 5 }]);
  });

  it('reads custom hooks, typed props with arrows in them and React.useX', () => {
    const hook = ['export const useThing = <T,>(on: boolean) => {', '  if (!on) return null;', '  const v = useMemo(() => 1, []);', '  return v;', '};'].join('\n');
    const typed = ['const D: React.FC<{ onClose: () => void }> = ({ onClose }) => {', '  if (!onClose) return null;', '  const [a] = React.useState(0);', '  return a;', '};'].join('\n');
    const plain = ['function useOther(on: boolean) {', '  if (!on) {', '    return 0;', '  }', '  useEffect(() => undefined);', '  return 1;', '}'].join('\n');
    expect(hooksAfterReturn(hook)).toEqual([{ returnLine: 2, hookLine: 3 }]);
    expect(hooksAfterReturn(typed)).toEqual([{ returnLine: 2, hookLine: 3 }]);
    expect(hooksAfterReturn(plain)).toEqual([{ returnLine: 3, hookLine: 5 }]);
  });

  it('lets returns inside callbacks and returns after the last hook pass', () => {
    const fine = ['export function C({ on }: { on: boolean }) {', '  const f = useCallback(() => {', '    if (!on) return 1;', '    return 2;', '  }, [on]);', '  const [s] = useState(f);', '  if (!on) return null;', '  return s;', '}'].join('\n');
    expect(hooksAfterReturn(fine)).toEqual([]);
  });

  it('no component in src does it', () => {
    const bad = walk(srcRoot, '').flatMap(([file, text]) => hooksAfterReturn(text).map((f) => `${file}: return at ${f.returnLine}, hook at ${f.hookLine}`));
    expect(bad).toEqual([]);
  });
});
