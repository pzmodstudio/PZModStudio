import { describe, expect, it } from 'vitest';

/**
 * The red toast's title is `backend.actions.<action>` in the player's language: every action a
 * screen passes to reportBackendError as a plain string has its line in each locale, so no title
 * falls back to the English words.
 */
const CODE = import.meta.glob(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts', '!/src/**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const LOCALES = import.meta.glob('../locales/*.json', { eager: true, import: 'default' }) as Record<string, { backend: { actions: Record<string, string> } }>;

const actions = new Map<string, string>();
for (const [path, text] of Object.entries(CODE)) {
  const re = /reportBackendError\(\s*(['"`])((?:(?!\1).)*)\1\s*,/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[1] === '`' && m[2].includes('${')) continue;
    actions.set(m[2], path);
  }
  // `cond ? 'A' : 'B'` as the action.
  const tern = /reportBackendError\(\s*[\w.!]+\s*\?\s*'([^']+)'\s*:\s*'([^']+)'\s*,/g;
  while ((m = tern.exec(text))) {
    actions.set(m[1], path);
    actions.set(m[2], path);
  }
}

describe('error toast titles', () => {
  it('finds the calls', () => {
    expect(actions.size).toBeGreaterThan(50);
  });
  for (const [file, locale] of Object.entries(LOCALES)) {
    it(`every action has its title in ${file.replace(/^.*\//, '')}`, () => {
      const missing = [...actions].filter(([a]) => !(a in (locale.backend?.actions ?? {}))).map(([a, p]) => `${a} (${p})`);
      expect(missing).toEqual([]);
    });
  }
});
