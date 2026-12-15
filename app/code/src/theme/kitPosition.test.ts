import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';

/**
 * A kit never takes a box out of its place (theme/kits.css). A kit's kit.css gives its framed roles
 * position:relative as an anchor for its art; unlayered, it beat the Studio's sticky (Tailwind, layered),
 * so Browse's sticky filter bar (top = the header's height) became a relative box pushed down by that much,
 * over the result count and the page numbers. The Studio's sticky / fixed / absolute must outweigh every
 * kit rule that sets a position.
 */

const read = (url: URL): string => (readFileSync as (p: URL, enc: 'utf8') => string)(url, 'utf8');
const KITS_CSS = read(new URL('./kits.css', import.meta.url));
const KIT_CSS: Record<string, string> = Object.fromEntries(
  Object.keys(import.meta.glob('../../public/kits/*/kit.css', { query: '?raw', import: 'default', eager: true }))
    .map((k) => [k.replace('../../public/kits/', ''), read(new URL(k, import.meta.url))]),
);

type Spec = [number, number, number];
const add = (a: Spec, b: Spec): Spec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cmp = (a: Spec, b: Spec) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** Splits on the commas at the top level of a selector list. */
const splitList = (s: string): string[] => {
  const out: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === ',' && depth === 0) {
      out.push(s.slice(from, i));
      from = i + 1;
    }
  }
  out.push(s.slice(from));
  return out.map((x) => x.trim()).filter(Boolean);
};

/** CSS specificity of one complex selector (Selectors 4: :is/:not/:has take their most specific argument, :where none). */
const specificity = (selector: string): Spec => {
  let s = selector;
  let total: Spec = [0, 0, 0];
  // functional pseudo-classes, innermost first
  for (;;) {
    const m = /:(is|not|has|where|matches|nth-child|nth-last-child|nth-of-type|nth-last-of-type|lang|dir)\(/.exec(s);
    if (!m) break;
    const open = m.index + m[0].length;
    let depth = 1, i = open;
    for (; i < s.length && depth; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
    }
    const inner = s.slice(open, i - 1);
    if (['is', 'not', 'has', 'matches'].includes(m[1])) {
      const best = splitList(inner).map(specificity).sort(cmp).pop() ?? [0, 0, 0];
      total = add(total, best as Spec);
    } else if (m[1] !== 'where') total = add(total, [0, 1, 0]);
    s = s.slice(0, m.index) + ' ' + s.slice(i);
  }
  s = s.replace(/\[[^\]]*\]/g, () => { total = add(total, [0, 1, 0]); return ' '; });
  s = s.replace(/::[\w-]+/g, () => { total = add(total, [0, 0, 1]); return ' '; });
  s = s.replace(/#[\w-]+/g, () => { total = add(total, [1, 0, 0]); return ' '; });
  s = s.replace(/\.[\w-]+/g, () => { total = add(total, [0, 1, 0]); return ' '; });
  s = s.replace(/:[\w-]+/g, () => { total = add(total, [0, 1, 0]); return ' '; });
  for (const t of s.split(/[\s>+~]+/)) if (/^[a-zA-Z][\w-]*$/.test(t)) total = add(total, [0, 0, 1]);
  return total;
};

/** Every flat `selector { declarations }` of a stylesheet (comments and data URIs out first). */
const rules = (css: string) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)/g, 'url()').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));

const GUARDS = ['sticky', 'fixed', 'absolute'] as const;
const guardRule = (pos: string) => rules(KITS_CSS).find((r) => new RegExp(`position:\\s*${pos}\\s*;?`).test(r.body) && r.sel.includes(`.${pos}.`));

describe('specificity (the helper this guard leans on)', () => {
  it('counts like the browser', () => {
    expect(specificity('html[data-kit-ready][data-kit="survival"] .pz-bar')).toEqual([0, 3, 1]);
    expect(specificity('html[data-kit-ready][data-kit="survival"] :is(.pz-btn,.pz-btn-primary,.pz-btn-danger)')).toEqual([0, 3, 1]);
    expect(specificity('html[a] :is(.x,.y > .z:only-child) > span')).toEqual([0, 4, 2]);
    expect(specificity(':where(.a,.b) .c')).toEqual([0, 1, 0]);
    expect(specificity('.a:not(.b,#c)::after')).toEqual([1, 1, 1]);
    expect(specificity('html[data-kit-ready][data-kit="survival"] :is(.pz-empty,.pz-panel > .pz-quiet:only-child) > span')).toEqual([0, 5, 2]);
    expect(specificity('html[data-kit-ready][data-kit] .sticky.sticky.sticky.sticky')).toEqual([0, 6, 1]);
  });
});

describe('theme/kits.css: a kit never takes a box out of its place', () => {
  it('keeps the Studio own sticky, fixed and absolute under any kit', () => {
    for (const pos of GUARDS) expect(guardRule(pos), pos).toBeTruthy();
  });

  it('outweighs every position a synced kit sets on an element', () => {
    const kits = Object.entries(KIT_CSS);
    expect(kits.length).toBeGreaterThan(0);
    for (const pos of GUARDS) {
      const guard = specificity(guardRule(pos)!.sel);
      for (const [kit, css] of kits) {
        for (const r of rules(css)) {
          if (!/(^|;)\s*position\s*:/.test(r.body)) continue;
          expect(r.body, `${kit}: ${r.sel}`).not.toMatch(/position\s*:[^;]*!important/);
          for (const sel of splitList(r.sel)) {
            if (/::?(before|after|placeholder|marker|selection|-webkit-[\w-]+)\s*$/.test(sel)) continue; // a pseudo-element is the kit's own art
            expect(cmp(specificity(sel), guard) < 0, `${kit}: "${sel}" outweighs the Studio's ${pos}`).toBe(true);
          }
        }
      }
    }
  });

  it('Survival never positions the page bar (it sticks in Browse and Developer)', () => {
    const css = KIT_CSS['survival/kit.css'];
    expect(css).toBeTruthy();
    for (const r of rules(css)) {
      if (splitList(r.sel).some((s) => /\.pz-bar\s*$/.test(s))) expect(r.body, r.sel).not.toMatch(/(^|;)\s*position\s*:/);
    }
  });

  it('draws a page bar frame over its padding, not beside it', () => {
    const bar = rules(KITS_CSS).find((r) => r.sel.endsWith('.pz-bar.pz-bar-s'));
    expect(bar?.body).toMatch(/--pz-bar-frame-x/);
    expect(bar?.body).toMatch(/padding-left:\s*max\(/);
    for (const pad of ['py-2', 'py-3', 'pt-3', 'p-3\\.5']) expect(KITS_CSS, pad).toContain(`.pz-bar.pz-bar-s.${pad}`);
  });
});
