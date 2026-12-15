import { describe, expect, it } from 'vitest';
import {
  FONT_FILE_RE,
  KIND_SELECTORS,
  KIND_VAR_KEYS,
  TEXT_KINDS,
  TEXT_PRESETS,
  checkKind,
  cleanSystemFont,
  fontStack,
  kindDefault,
  kindVar,
  parseKindStyles,
  parseTextKindsByLook,
  presetStyles,
  resolveKinds,
  setKindProp,
  sizeLimits,
  validFont,
} from './textKinds';
import { THEME_TEXT, contrastRatio, mix } from './text';
import { defaultAppearance, kindsOfLook, parseAppearance, pickLook, resolveAppearance, withLookKinds } from './appearance';

const env = { reducedTransparency: false };

describe('text kinds as shipped', () => {
  it('write nothing until the player changes something', () => {
    const r = resolveKinds({});
    expect(r.css).toBe('');
    expect(r.fontFiles).toEqual([]);
    expect(Object.keys(r.vars).sort()).toEqual([...KIND_VAR_KEYS].sort());
    expect(Object.values(r.vars).every((v) => v === '')).toBe(true);
    for (const theme of ['classic', 'survival'] as const) {
      const a = resolveAppearance(defaultAppearance(theme), env);
      expect(a.textCss).toBe('');
      for (const k of KIND_VAR_KEYS) expect(a.vars[k]).toBe('');
    }
  });

  it('know today\'s values in Classic and Glass', () => {
    expect(kindDefault('title', 'classic')).toMatchObject({ size: 1, weight: 700, font: 'ui', case: 'none' });
    expect(kindDefault('title', 'glass')).toMatchObject({ font: 'display', case: 'uppercase' });
    expect(kindDefault('heading', 'glass')).toMatchObject({ case: 'uppercase', tracking: 0.1 });
    expect(kindDefault('body', 'classic')).toMatchObject({ size: 0.75, ink: 2 });
    expect(kindDefault('quiet', 'classic')).toMatchObject({ size: 0.6875, ink: 3 });
    expect(kindDefault('mono', 'classic').font).toBe('mono');
    for (const k of TEXT_KINDS)
      for (const f of ['classic', 'glass'] as const) {
        const d = kindDefault(k, f);
        expect(d.size).toBeGreaterThanOrEqual(sizeLimits(k)[0]);
        expect(d.size).toBeLessThanOrEqual(sizeLimits(k)[1]);
        expect(d.on.length).toBeGreaterThan(0);
      }
  });

  it('read as shipped on their usual backgrounds', () => {
    for (const k of TEXT_KINDS) for (const th of ['classic', 'survival'] as const) expect(checkKind(k, {}, th, 'classic').ok, `${k} ${th}`).toBe(true);
  });
});

describe('a changed kind on the page', () => {
  it('becomes variables and one rule on its role classes', () => {
    const r = resolveKinds({ body: { size: 0.875, weight: 500, tracking: 0.01, leading: 1.6, case: 'none' } });
    expect(r.vars[kindVar('body', 'size')]).toBe('0.875rem');
    expect(r.vars[kindVar('body', 'weight')]).toBe('500');
    expect(r.vars[kindVar('body', 'tracking')]).toBe('0.01em');
    expect(r.vars[kindVar('body', 'leading')]).toBe('1.6');
    expect(r.vars[kindVar('quiet', 'size')]).toBe('');
    expect(r.css).toContain(':is(.pz-body) {');
    expect(r.css).toContain('font-size: calc(var(--pz-text-body-size) * var(--pz-screen-fs, 1)) !important;');
    expect(r.css).toContain('text-transform: var(--pz-text-body-case) !important;');
    expect(r.css).not.toContain('.pz-quiet');
    expect(kindVar('dialogTitle', 'color')).toBe('--pz-text-dialog-title-color');
  });

  it('folds opacity into a colour, or fades the element\'s own colour', () => {
    const c = resolveKinds({ quiet: { color: '#aabbcc', opacity: 80 } });
    expect(c.vars[kindVar('quiet', 'color')]).toBe('color-mix(in srgb, #aabbcc 80%, transparent)');
    expect(c.vars[kindVar('quiet', 'opacity')]).toBe('');
    const o = resolveKinds({ quiet: { opacity: 70 } });
    expect(o.vars[kindVar('quiet', 'opacity')]).toBe('70%');
    expect(o.css).toContain('-webkit-text-fill-color: color-mix(in srgb, currentColor var(--pz-text-quiet-opacity), transparent) !important;');
  });

  it('puts a later kind after an earlier one (a chip in monospace is a chip)', () => {
    const r = resolveKinds({ chip: { size: 0.7 }, mono: { size: 0.8 } });
    expect(r.css.indexOf('.font-mono')).toBeLessThan(r.css.indexOf('.pz-chip'));
  });

  it('loads a font file of the media folder with @font-face once its data URL is there', () => {
    const name = '0123456789abcdef.woff2';
    const without = resolveKinds({ title: { font: `file:${name}` } });
    expect(without.fontFiles).toEqual([name]);
    expect(without.css).not.toContain('@font-face');
    const withUrl = resolveKinds({ title: { font: `file:${name}` } }, { [name]: 'data:font/woff2;base64,AAAA' });
    expect(withUrl.css).toContain('@font-face { font-family: "pzf-0123456789abcdef"; src: url("data:font/woff2;base64,AAAA") format("woff2");');
    expect(withUrl.vars[kindVar('title', 'font')]).toBe('"pzf-0123456789abcdef", var(--pz-font-ui)');
  });
});

describe('fonts', () => {
  it('takes the built-in stacks, a named font of the PC and a kept file', () => {
    expect(fontStack('display')).toBe('var(--pz-font-display)');
    expect(fontStack('system:Atkinson Hyperlegible')).toBe('"Atkinson Hyperlegible", var(--pz-font-ui)');
    expect(validFont('ui') && validFont('mono') && validFont('system:Comic Neue') && validFont('file:0123456789abcdef-2.ttf')).toBe(true);
  });

  it('refuses names that could break out of CSS and files that are not the media folder\'s', () => {
    expect(cleanSystemFont('  Evil"; } body { x: y  ')).toBe('Evil body x y');
    expect(cleanSystemFont('Noto Sans 日本語')).toBe('Noto Sans 日本語');
    expect(validFont('system:a"b')).toBe(false);
    expect(validFont('system:')).toBe(false);
    expect(validFont('file:../x.woff2')).toBe(false);
    expect(validFont('file:0123456789abcdef.woff')).toBe(false);
    expect(validFont('Arial')).toBe(false);
    expect(FONT_FILE_RE.test('0123456789abcdef.otf')).toBe(true);
    expect(FONT_FILE_RE.test('0123456789ABCDEF.otf')).toBe(false);
  });
});

describe('keeping the kinds', () => {
  it('drops broken values and clamps numbers', () => {
    expect(parseKindStyles('x')).toEqual({});
    expect(parseKindStyles({ nope: { size: 1 }, body: { size: 9, weight: 1234, color: 'red', opacity: 5, tracking: 1, leading: 0.1, case: 'small-caps', font: 'Arial' } })).toEqual({
      body: { size: 2.5, weight: 900, opacity: 30, tracking: 0.3, leading: 0.9 },
    });
    expect(parseKindStyles({ title: { size: 2.8, color: '#ABCDEF' } })).toEqual({ title: { size: 2.8, color: '#abcdef' } });
    expect(parseKindStyles({ body: {} })).toEqual({});
  });

  it('keeps them per look, for known looks only', () => {
    const raw = { classic: { body: { size: 0.8 } }, survival: { title: { case: 'none' } }, 'kit-lab': { chip: { weight: 400 } }, '../x': { body: { size: 1 } }, glass: {} };
    expect(Object.keys(parseTextKindsByLook(raw)).sort()).toEqual(['classic', 'kit-lab', 'survival']);
  });

  it('survives a round trip with the look and follows the look on screen', () => {
    let a = withLookKinds(defaultAppearance('classic'), { body: { size: 0.875 } });
    a = withLookKinds(pickLook(a, 'survival'), { title: { case: 'none' } });
    const back = parseAppearance(JSON.stringify(a), 'classic');
    expect(back.textKinds).toEqual({ classic: { body: { size: 0.875 } }, survival: { title: { case: 'none' } } });
    expect(kindsOfLook(back)).toEqual({ title: { case: 'none' } });
    expect(kindsOfLook(pickLook(back, 'classic'))).toEqual({ body: { size: 0.875 } });
    expect(kindsOfLook(pickLook(back, 'kit-lab'))).toEqual({});
    expect(resolveAppearance(pickLook(back, 'classic'), env).textCss).toContain('.pz-body');
    expect(withLookKinds(back, {}).textKinds).toEqual({ classic: { body: { size: 0.875 } } });
    expect(parseAppearance('{"theme":"classic"}', 'classic').textKinds).toEqual({});
  });

  it('sets and takes back one field', () => {
    let s = setKindProp({}, 'quiet', 'size', 0.8);
    s = setKindProp(s, 'quiet', 'color', '#ffffff');
    expect(s).toEqual({ quiet: { size: 0.8, color: '#ffffff' } });
    s = setKindProp(s, 'quiet', 'size', undefined);
    s = setKindProp(s, 'quiet', 'color', undefined);
    expect(s).toEqual({});
  });
});

describe('the legibility guard', () => {
  it('measures the colour against each usual background, opacity included', () => {
    const c = checkKind('body', { color: '#ffffff', opacity: 100 }, 'classic', 'classic');
    expect(c.min).toBe(4.5);
    expect(c.worst).toBeCloseTo(Math.floor(contrastRatio('#ffffff', THEME_TEXT.classic.lightPanel) * 10) / 10, 5);
  });

  it('warns below 4.5:1 and offers the nearest opacity and colour that pass, never blocking', () => {
    const c = checkKind('quiet', { opacity: 40 }, 'classic', 'classic');
    expect(c.ok).toBe(false);
    expect(c.fixOpacity).toBeGreaterThan(40);
    expect(checkKind('quiet', { opacity: c.fixOpacity }, 'classic', 'classic').ok).toBe(true);
    expect(checkKind('quiet', { opacity: c.fixOpacity! - 1 }, 'classic', 'classic').ok).toBe(false);
    const dark = checkKind('body', { color: '#334155' }, 'classic', 'classic');
    expect(dark.ok).toBe(false);
    expect(dark.fixOpacity).toBeUndefined();
    expect(checkKind('body', { color: dark.fixColor }, 'classic', 'classic').ok).toBe(true);
    // The nearest: one step less of the same mix would not pass.
    const lighter = (t: number) => mix('#334155', '#ffffff', t);
    expect(dark.fixColor).toBe(lighter(Number([...Array(100).keys()].map((i) => (i + 1) / 100).find((t) => checkKind('body', { color: lighter(t) }, 'classic', 'classic').ok))));
  });

  it('asks 3:1 of titles and big text', () => {
    expect(checkKind('title', {}, 'classic', 'classic').min).toBe(3);
    expect(checkKind('body', { size: 1.5 }, 'classic', 'classic').min).toBe(3);
    expect(checkKind('body', { size: 1.2, weight: 700 }, 'classic', 'classic').min).toBe(3);
    expect(checkKind('body', { size: 1.2, weight: 400 }, 'classic', 'classic').min).toBe(4.5);
    // A grey that reads as a title (3:1) but not as body text (4.5:1).
    const grey = [...Array(200).keys()].map((i) => mix('#1e293b', '#ffffff', i / 200)).find((c) => contrastRatio(c, THEME_TEXT.classic.lightPanel) >= 3.2)!;
    expect(checkKind('title', { color: grey }, 'classic', 'classic').ok).toBe(true);
    expect(checkKind('body', { color: grey }, 'classic', 'classic').ok).toBe(false);
  });

  it('measures a button against its own and the primary background', () => {
    expect(checkKind('button', {}, 'classic', 'classic').pairs.length).toBe(1);
    expect(checkKind('button', { color: '#ffffff' }, 'classic', 'classic').pairs.length).toBe(2);
    expect(checkKind('button', { color: '#f8fafc' }, 'classic', 'classic').ok).toBe(false);
  });
});

describe('presets', () => {
  it('"As shipped" is the look\'s own', () => {
    expect(presetStyles('shipped', 'classic', 'classic')).toEqual({});
  });

  it('"More legible" makes body and quiet text bigger and brighter, without caps on headings', () => {
    for (const fam of ['classic', 'glass'] as const)
      for (const th of ['classic', 'survival'] as const) {
        const p = presetStyles('legible', th, fam);
        expect(p.body!.size!).toBeGreaterThan(kindDefault('body', fam).size);
        expect(p.quiet!.size!).toBeGreaterThan(kindDefault('quiet', fam).size);
        expect(p.heading).toMatchObject({ case: 'none', tracking: 0 });
        expect(p.title).toMatchObject({ case: 'none', tracking: 0 });
        expect(checkKind('quiet', p.quiet!, th, fam).worst).toBeGreaterThan(checkKind('quiet', {}, th, fam).worst);
        for (const k of TEXT_KINDS) if (p[k]) expect(checkKind(k, p[k]!, th, fam).ok, k).toBe(true);
      }
  });

  it('"Compact" makes text smaller and lines tighter, within the limits', () => {
    const p = presetStyles('compact', 'classic', 'classic');
    expect(p.body!.size!).toBeLessThan(kindDefault('body', 'classic').size);
    expect(p.body!.leading!).toBeLessThan(kindDefault('body', 'classic').leading);
    for (const k of TEXT_KINDS) if (p[k]?.size) expect(p[k]!.size!).toBeGreaterThanOrEqual(sizeLimits(k)[0]);
    expect(TEXT_PRESETS).toEqual(['legible', 'compact', 'shipped']);
  });
});

describe('panel titles (the plain h2/h3 of panels, cards and empty screens)', () => {
  it('are a kind of their own, drawn on .pz-section-title', () => {
    expect(TEXT_KINDS).toContain('sectionTitle');
    expect(KIND_SELECTORS.sectionTitle).toBe('.pz-section-title');
    expect(kindVar('sectionTitle', 'size')).toBe('--pz-text-section-title-size');
    expect(KIND_VAR_KEYS).toContain('--pz-text-section-title-color');
  });

  it('write no CSS as shipped, in any look', () => {
    expect(resolveKinds({}).css).not.toContain('pz-section-title');
    for (const theme of ['classic', 'survival'] as const) expect(resolveAppearance(defaultAppearance(theme), env).textCss).toBe('');
  });

  it("know today's look: text-sm, bold, the brightest ink, in Classic and Glass alike", () => {
    for (const f of ['classic', 'glass'] as const) expect(kindDefault('sectionTitle', f)).toMatchObject({ size: 0.875, weight: 700, font: 'ui', ink: 0, case: 'none', tracking: 0 });
  });

  it('change only panel titles when the player changes them, and win over a monospace one', () => {
    const r = resolveKinds({ sectionTitle: { size: 1, case: 'uppercase' }, mono: { size: 0.7 } });
    expect(r.css).toContain(':is(.pz-section-title) { font-size: calc(var(--pz-text-section-title-size) * var(--pz-screen-fs, 1)) !important;');
    expect(r.css.indexOf('.pz-section-title')).toBeGreaterThan(r.css.indexOf('.pz-mono'));
    expect(r.vars[kindVar('heading', 'size')]).toBe('');
  });

  it('follow the presets', () => {
    expect(presetStyles('legible', 'classic', 'classic').sectionTitle?.size).toBeGreaterThan(0.875);
    expect(presetStyles('compact', 'classic', 'classic').sectionTitle?.size).toBeLessThan(0.875);
    expect(presetStyles('shipped', 'classic', 'classic').sectionTitle).toBeUndefined();
  });
});
