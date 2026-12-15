import { describe, expect, it } from 'vitest';

/**
 * Every menu of the app goes through ContextMenuProvider, so the Radial setting reaches all of
 * them: no screen draws its own list menu or listens for the right button by itself.
 */
const CODE = import.meta.glob(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts', '!/src/**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const PROVIDER = new Set(['components/common/ContextMenu.tsx', 'components/common/RadialMenu.tsx']);

const files = Object.entries(CODE).map(([p, text]) => ({ path: p.replace(/^\/src\//, ''), text }));

const outside = (re: RegExp) => files.filter((f) => !PROVIDER.has(f.path) && re.test(f.text)).map((f) => f.path);

describe('context menus go through the provider', () => {
  it('finds the source', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.some((f) => f.path === 'components/common/ContextMenu.tsx')).toBe(true);
  });
  it('no list menu is drawn outside it', () => {
    // As JSX (role="menu"), not as a CSS selector ([role="menu"]).
    expect(outside(/[^[]role=["']menu(item)?["']/)).toEqual([]);
  });
  it('no one else listens for the right button', () => {
    expect(outside(/addEventListener\(\s*['"]contextmenu['"]/)).toEqual([]);
    expect(outside(/\bbutton\s*===\s*2\b/)).toEqual([]);
  });
  // Offering items to the menu that opens around it (offerSubjectItems / offerMenuItems) counts.
  it('every onContextMenu handler opens the shared menu (or only blocks the browser one)', () => {
    const bad: string[] = [];
    for (const f of files) {
      if (PROVIDER.has(f.path)) continue;
      const re = /onContextMenu=\{/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(f.text))) {
        const body = f.text.slice(m.index, m.index + 400);
        const ok = /show(Context)?Menu\(|offer(Subject|Menu)Items\(|[A-Za-z]*[mM]enu(\??\.)?\(|onMenu|onContextMenu\?\.\(|preventDefault\(\)\s*\}/.test(body);
        if (!ok) bad.push(`${f.path}: ${body.slice(0, 80)}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('every menu button opens the shared menu', () => {
    const bad = files.filter((f) => !PROVIDER.has(f.path) && /aria-haspopup="menu"/.test(f.text) && !/useContextMenu\(\)/.test(f.text)).map((f) => f.path);
    expect(bad).toEqual([]);
  });
});
