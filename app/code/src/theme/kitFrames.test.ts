import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';
import { FRAMED_ROLES, frameExtra, framedOuter, frameVar } from './kitFrames';

/**
 * A kit's frame never eats the content: the roles a kit frames grow by the frame (kitFrames.ts
 * measures it, theme/kits.css adds it), and the small controls of the column and the top bar keep
 * the Studio's own box, so nothing that fits in Glass is cut under a kit.
 */

const src = (rel: string): string => (readFileSync as (p: URL, enc: 'utf8') => string)(new URL(`../${rel}`, import.meta.url), 'utf8');
const KITS_CSS = src('theme/kits.css');
const compensation = KITS_CSS.slice(KITS_CSS.indexOf('A frame never eats the content'));

/** Every synced kit.css (the kits are synced from Forge, not committed: none here means nothing to check). */
const KIT_CSS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../../public/kits/*/*', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)
    .filter(([k]) => k.endsWith('/kit.css'))
    .map(([k]) => [k, (readFileSync as (p: URL, enc: 'utf8') => string)(new URL(k, import.meta.url), 'utf8')]),
);

const edges = (t: number, r: number, b: number, l: number) => ({ t, r, b, l });

describe('frameExtra', () => {
  it('is what the kit takes beyond the Studio own border and padding, per axis', () => {
    // Forge's Survival panel: a 16px board where the Studio has a 1px line.
    expect(frameExtra(edges(16, 16, 16, 16), edges(1, 1, 1, 1))).toEqual({ x: 30, y: 30 });
    // Its clipboard dialog: 22px at the top, 15px elsewhere.
    expect(frameExtra(edges(22, 15, 15, 15), edges(1, 1, 1, 1))).toEqual({ x: 28, y: 35 });
  });
  it('never gives back a side the kit made thinner (a box never shrinks under a kit)', () => {
    expect(frameExtra(edges(0, 0, 0, 0), edges(1, 13, 1, 12))).toEqual({ x: 0, y: 0 });
    expect(frameExtra(edges(1, 20, 1, 12), edges(1, 13, 1, 12))).toEqual({ x: 7, y: 0 });
  });
  it('treats what cannot be read as no frame', () => {
    expect(frameExtra(edges(Number.NaN, 4, Number.NaN, 4), edges(0, 0, 0, 0))).toEqual({ x: 8, y: 0 });
  });
});

describe('framedOuter', () => {
  it('keeps the inside the player chose at every column width and adds the frame round it', () => {
    for (let w = 48; w <= 320; w += 8) {
      for (const extra of [0, 2, 12, 30]) expect(framedOuter(w, extra) - extra).toBe(w);
    }
  });
  it('never comes out under the inside', () => {
    expect(framedOuter(200, -5)).toBe(200);
  });
});

describe('the framed roles measured', () => {
  it('cover the column, the top bar, page bars, panels, cards and dialogs', () => {
    for (const role of ['side', 'top', 'bar', 'panel', 'card', 'dialog']) expect(Object.keys(FRAMED_ROLES)).toContain(role);
  });
  it('name the variables kits.css reads', () => {
    expect(frameVar('side', 'x')).toBe('--pz-side-frame-x');
    expect(compensation).toContain('var(--pz-side-frame-x, 0px)');
    expect(compensation).toContain('var(--pz-top-frame-y, 0px)');
    for (const role of ['panel', 'card', 'dialog', 'bar']) expect(compensation).toContain(`var(--pz-${role}-frame-x, 0px)`);
  });
});

describe('theme/kits.css: a frame never eats the content', () => {
  it('grows the module column by the frame, from the width the player dragged', () => {
    expect(compensation).toMatch(/\.pz-side\[style\]\s*\{\s*width:\s*calc\(var\(--pz-side-w\) \+ var\(--pz-side-frame-x, 0px\)\) !important;/);
    const sidebar = src('components/layout/StudioSidebar.tsx');
    expect(sidebar).toContain("'--pz-side-w': `${width}px`");
    // The drag still reads and saves the chosen width, not the framed one.
    expect(sidebar).toContain('getSize={() => width}');
  });
  it('grows the top bar by the frame', () => {
    expect(compensation).toMatch(/\.pz-top\.h-14\s*\{\s*height:\s*calc\(var\(--spacing, 0\.25rem\) \* 14 \+ var\(--pz-top-frame-y, 0px\)\);/);
  });
  it('grows a dialog, panel or card with a max width by the frame, with a size even if Tailwind left the variable out', () => {
    for (const size of ['sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl']) {
      expect(compensation).toMatch(new RegExp(`:is\\(\\.pz-dialog, \\.pz-panel, \\.pz-card, \\.pz-bar\\)\\.max-w-${size} \\{ max-width: calc\\(var\\(--container-${size}, [0-9.]+rem\\) \\+ var\\(--pz-frame-x\\)\\); \\}`));
    }
  });
  it('gives the column and top bar controls their own box back, outweighing the kit', () => {
    expect(compensation).toMatch(/html\[data-kit-ready\]\[data-kit\] :is\(\.pz-side, \.pz-top\) :is\(\.pz-btn, \.pz-seg, \.pz-tab, \.pz-chip, \.pz-badge\) \{\s*padding: revert-layer;\s*border-width: revert-layer;/);
    expect(compensation).toMatch(/html\[data-kit-ready\]\[data-kit\] \.pz-btn\.pz-btn-icon \{\s*padding: revert-layer;/);
    expect(compensation).toMatch(/html\[data-kit-ready\]\[data-kit\] \.pz-tile\.pz-tile\.pz-tile \{\s*border-width: revert-layer;/);
  });
  it('is measured when a kit is drawn and cleared when it goes', () => {
    const loader = src('theme/kitLoader.ts');
    expect(loader).toMatch(/setAttribute\('data-kit-ready', key\);[\s\S]{0,200}watchKitFrames\(root\)/);
    expect(loader).toMatch(/const clearRoot = [\s\S]{0,200}unwatchKitFrames\(root\)/);
  });
});

describe('the synced kits frame only roles the Studio makes room for', () => {
  // Roles that size to their content (menus, notices, labels) or fill a place (banners, quiet boxes,
  // tiles, headings) take a frame outside their words by themselves; the rest are measured.
  const SIZED_BY_CONTENT = ['menu', 'toast', 'tooltip', 'banner', 'card-flat', 'tile', 'heading-text', 'tag', 'badge', 'chip', 'input', 'select', 'seg', 'tab', 'btn', 'btn-icon', 'btn-primary', 'btn-danger', 'btn-quiet', 'nav-item', 'toggle', 'row', 'group-head', 'scroll'];
  for (const [path, css] of Object.entries(KIT_CSS)) {
    it(`${path}: every role it gives a border of 6px or more is measured or sizes itself`, () => {
      const rules = css.match(/\.pz-([a-z-]+)[^{}]*\{[^{}]*\bborder(?:-width)?:\s*(\d+)px/g) ?? [];
      for (const rule of rules) {
        const m = rule.match(/\.pz-([a-z-]+)[^{}]*\{[^{}]*\bborder(?:-width)?:\s*(\d+)px/);
        if (!m || Number(m[2]) < 6) continue;
        const role = m[1];
        expect(Object.keys(FRAMED_ROLES).includes(role) || SIZED_BY_CONTENT.includes(role), `${role} (${m[2]}px)`).toBe(true);
      }
    });
  }
});
