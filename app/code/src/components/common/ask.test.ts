import { describe, expect, it } from 'vitest';

/**
 * The browser's own confirm / alert / prompt show "tauri.localhost says", ignore the theme, the
 * text size and "fewer effects", cannot mark what has no way back and cannot be copied from.
 * Every question and message goes through components/common/ask.tsx (ask, askText, tell, inform)
 * or, for a success, reportNotice.
 */
const CODE = import.meta.glob(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts', '!/src/**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const OWN = new Set(['components/common/ask.tsx']);

/** Comments and string contents out, so a word in a sentence is not a call. */
const codeOnly = (text: string) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''");

const NATIVE = /(^|[^.\w$])(?:window\.|globalThis\.)?(confirm|alert|prompt)\s*\(/;

describe('no native browser dialogs', () => {
  const files = Object.entries(CODE).map(([p, text]) => ({ path: p.replace(/^\/src\//, ''), text }));

  it('finds the source', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.some((f) => OWN.has(f.path))).toBe(true);
  });

  it('nothing calls confirm(), alert() or prompt()', () => {
    const found: string[] = [];
    for (const f of files) {
      if (OWN.has(f.path)) continue;
      codeOnly(f.text)
        .split('\n')
        .forEach((line, i) => {
          if (NATIVE.test(line)) found.push(`${f.path}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(found).toEqual([]);
  });

  it('the check itself sees a call', () => {
    expect(NATIVE.test('if (!window.confirm(x)) return;')).toBe(true);
    expect(NATIVE.test('  alert(msg);')).toBe(true);
    expect(NATIVE.test('const v = prompt("a")')).toBe(true);
    expect(NATIVE.test('onConfirm(x); t.confirm(y); askConfirm()')).toBe(false);
  });
});
