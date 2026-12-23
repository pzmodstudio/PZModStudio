import { describe, expect, it } from 'vitest';

const CODE = import.meta.glob(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const files = Object.entries(CODE).map(([path, text]) => ({ path: path.replace('/src/', ''), text }));

describe('the wiki window stays where the player put it', () => {
  it('finds the source', () => {
    expect(files.some((f) => f.path === 'wiki/WikiWindow.tsx')).toBe(true);
  });
  it('nothing computes another place for it while a control is lit', () => {
    expect(files.filter((f) => /dodge/i.test(f.text)).map((f) => f.path)).toEqual([]);
    expect(files.some((f) => f.path === 'components/common/helpDodge.ts')).toBe(false);
  });
  it('its place comes from the kept rectangle only', () => {
    const win = files.find((f) => f.path === 'wiki/WikiWindow.tsx')!.text;
    expect(win).toContain('style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h');
  });
  it('the screen changing does not swap the page being read', () => {
    const host = files.find((f) => f.path === 'components/common/HelpPanel.tsx')!.text;
    expect(host).not.toMatch(/useEffect\(\(\) => \{\s*setPage\(PAGE_OF_TAB\[tab\]\)/);
  });
});
