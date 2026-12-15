import { MIN_CONTRAST, THEME_TEXT, TextTheme, contrastRatio, mix } from './text';

/**
 * Each kind of text the app shows (page titles, body, quiet text, buttons...) as the player wants
 * it: size, weight, font, colour, opacity, letter spacing, line height and case. Nothing set means
 * the look's own (Classic, Glass or a kit): no rule is written for a value the player left alone,
 * so the app looks exactly as shipped until something is changed.
 *
 * A changed value becomes a CSS custom property on <html> (`--pz-text-<kind>-<prop>`) and one rule
 * reading it on the kind's role classes (`.pz-page-title`, `.pz-body`, `.pz-quiet`...), unlayered
 * and `!important`, so it wins over the Tailwind utilities on the element and over a kit's own.
 */
export const TEXT_KINDS = ['title', 'heading', 'sectionTitle', 'subtitle', 'body', 'quiet', 'label', 'button', 'chip', 'mono', 'number', 'menu', 'tooltip', 'dialogTitle'] as const;
export type TextKind = (typeof TEXT_KINDS)[number];
export const isTextKind = (k: unknown): k is TextKind => TEXT_KINDS.includes(k as TextKind);

/** The role classes each kind is drawn on (theme/roles.css lists them). */
export const KIND_SELECTORS: Record<TextKind, string> = {
  title: '.pz-page-title',
  heading: '.pz-heading',
  sectionTitle: '.pz-section-title',
  subtitle: '.pz-subtitle',
  body: '.pz-body',
  quiet: '.pz-quiet',
  label: '.pz-label',
  button: '.pz-btn',
  chip: '.pz-chip, .pz-tag, .pz-badge',
  mono: '.pz-mono, .font-mono, code, kbd, pre',
  number: '.pz-number',
  menu: '.pz-menu-item',
  tooltip: '.pz-tooltip',
  dialogTitle: '.pz-dialog-title',
};

/** Rule order: a later kind wins where one element is two (a chip in monospace is a chip). */
const CSS_ORDER: TextKind[] = ['mono', 'number', 'body', 'quiet', 'subtitle', 'label', 'heading', 'sectionTitle', 'title', 'chip', 'button', 'menu', 'tooltip', 'dialogTitle'];

export const TEXT_CASES = ['none', 'uppercase', 'lowercase', 'capitalize'] as const;
export type TextCase = (typeof TEXT_CASES)[number];

/** One kind as the player set it; a field left out is the look's own. */
export interface KindStyle {
  /** rem. */
  size?: number;
  /** 100-900. */
  weight?: number;
  /** 'ui' | 'display' | 'mono' | 'system:<name>' | 'file:<media file>'. */
  font?: string;
  /** #rrggbb. */
  color?: string;
  /** Percent, 30-100. */
  opacity?: number;
  /** em. */
  tracking?: number;
  /** Unitless line height. */
  leading?: number;
  case?: TextCase;
}
export type KindProp = keyof KindStyle;
export const KIND_PROPS: KindProp[] = ['size', 'weight', 'font', 'color', 'opacity', 'tracking', 'leading', 'case'];
export type KindStyles = Partial<Record<TextKind, KindStyle>>;

export const KIND_LIMITS = {
  size: [0.5, 2.5],
  bigSize: [0.625, 3],
  weight: [100, 900],
  opacity: [30, 100],
  tracking: [-0.05, 0.3],
  leading: [0.9, 2.4],
} as const;
export const sizeLimits = (k: TextKind): readonly [number, number] => (k === 'title' || k === 'number' ? KIND_LIMITS.bigSize : KIND_LIMITS.size);

// ---- reading what was kept ----

const roundTo = (n: number, step: number) => Math.round(n / step) * step;
const fix = (n: number, digits: number) => Number(n.toFixed(digits));
const numIn = (n: unknown, [min, max]: readonly [number, number]): number | undefined =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;

export const BUILTIN_FONTS = ['ui', 'display', 'mono'] as const;
/** A font file kept in the media folder's `fonts` (media.rs names it by content). */
export const FONT_FILE_RE = /^[0-9a-f]{16}(-\d{1,4})?\.(woff2|ttf|otf)$/;
/** A font installed on the PC, by name: letters, digits, spaces and a few marks, no CSS syntax. */
export const cleanSystemFont = (name: string): string =>
  name
    .replace(/[^\p{L}\p{N} ._\-']/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);

export const validFont = (f: unknown): f is string => {
  if (typeof f !== 'string') return false;
  if ((BUILTIN_FONTS as readonly string[]).includes(f)) return true;
  if (f.startsWith('system:')) {
    const n = f.slice(7);
    return n.length > 0 && cleanSystemFont(n) === n;
  }
  if (f.startsWith('file:')) return FONT_FILE_RE.test(f.slice(5));
  return false;
};

export const parseKindStyle = (raw: unknown, kind: TextKind): KindStyle => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const v = raw as Record<string, unknown>;
  const out: KindStyle = {};
  const size = numIn(v.size, sizeLimits(kind));
  if (size !== undefined) out.size = fix(roundTo(size, 0.0125), 4);
  const weight = numIn(v.weight, KIND_LIMITS.weight);
  if (weight !== undefined) out.weight = roundTo(weight, 100);
  if (validFont(v.font)) out.font = v.font;
  if (typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color)) out.color = v.color.toLowerCase();
  const opacity = numIn(v.opacity, KIND_LIMITS.opacity);
  if (opacity !== undefined) out.opacity = Math.round(opacity);
  const tracking = numIn(v.tracking, KIND_LIMITS.tracking);
  if (tracking !== undefined) out.tracking = fix(roundTo(tracking, 0.005), 3);
  const leading = numIn(v.leading, KIND_LIMITS.leading);
  if (leading !== undefined) out.leading = fix(roundTo(leading, 0.05), 2);
  if (TEXT_CASES.includes(v.case as TextCase)) out.case = v.case as TextCase;
  return out;
};

export const parseKindStyles = (raw: unknown): KindStyles => {
  const out: KindStyles = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const k of TEXT_KINDS) {
    const s = parseKindStyle((raw as Record<string, unknown>)[k], k);
    if (Object.keys(s).length) out[k] = s;
  }
  return out;
};

/** A look's id the text is kept for: 'classic', 'survival' (Glass) or 'kit-<id>'. */
export const LOOK_KEY_RE = /^(classic|survival|kit-[a-z][a-z0-9-]{0,31})$/;

/** The kinds per look, as kept (unknown looks and broken values dropped). */
export const parseTextKindsByLook = (raw: unknown): Record<string, KindStyles> => {
  const out: Record<string, KindStyles> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [look, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!LOOK_KEY_RE.test(look)) continue;
    const s = parseKindStyles(v);
    if (Object.keys(s).length) out[look] = s;
  }
  return out;
};

/** One field changed (undefined: back to the look's own); empty kinds and looks are dropped. */
export const setKindProp = <P extends KindProp>(styles: KindStyles, kind: TextKind, prop: P, value: KindStyle[P] | undefined): KindStyles => {
  const cur: KindStyle = { ...(styles[kind] ?? {}) };
  if (value === undefined) delete cur[prop];
  else cur[prop] = value;
  const next: KindStyles = { ...styles };
  const clean = parseKindStyle(cur, kind);
  if (Object.keys(clean).length) next[kind] = clean;
  else delete next[kind];
  return next;
};

// ---- the look's own values (what the screen shows today) ----

export type LookFamily = 'classic' | 'glass';
type Ground = 'panel' | 'lightPanel' | 'darkPanel' | 'primary';
/** A background a kind sits on, with the colour its text has there by default (ramp index or hex). */
interface Pair {
  bg: Ground;
  ink: number | 'primaryText';
}
export interface KindDefault {
  size: number;
  weight: number;
  font: (typeof BUILTIN_FONTS)[number];
  /** The text ramp's step (0 = brightest, slate-100 ... 4 = slate-500). */
  ink: number;
  leading: number;
  tracking: number;
  case: TextCase;
  /** Where this kind is usually read. */
  on: Pair[];
}

const D = (size: number, weight: number, ink: number, leading: number, on: Pair[], extra: Partial<KindDefault> = {}): KindDefault => ({
  size,
  weight,
  font: 'ui',
  ink,
  leading,
  tracking: 0,
  case: 'none',
  on,
  ...extra,
});
const PANELS = (ink: number): Pair[] => [
  { bg: 'panel', ink },
  { bg: 'lightPanel', ink },
];

/** Today's values per kind (Tailwind sizes as used by the shared blocks: text-xs = 0.75rem...). */
export const kindDefault = (kind: TextKind, family: LookFamily): KindDefault => {
  const glass = family === 'glass';
  const caps = (tracking: number): Partial<KindDefault> => (glass ? { font: 'display', case: 'uppercase', tracking } : {});
  switch (kind) {
    case 'title':
      return D(1, 700, 0, 1.5, PANELS(0), caps(0.05));
    case 'heading':
      return D(0.75, 700, glass ? 1 : 0, 1.333, PANELS(glass ? 1 : 0), caps(0.1));
    case 'sectionTitle':
      // A panel's, a card's or an empty screen's own title (a plain h2/h3): text-sm font-bold slate-100, in every look.
      return D(0.875, 700, 0, 1.429, PANELS(0));
    case 'subtitle':
      return D(0.6875, 400, 3, 1.5, PANELS(3));
    case 'body':
      return D(0.75, 400, 2, 1.333, PANELS(2));
    case 'quiet':
      return D(0.6875, 400, 3, 1.5, PANELS(3));
    case 'label':
      return D(0.6875, 700, 3, 1.5, PANELS(3), { case: 'uppercase', tracking: 0.025 });
    case 'button':
      return D(0.75, 700, 1, 1.333, [
        { bg: 'lightPanel', ink: 1 },
        { bg: 'primary', ink: 'primaryText' },
      ]);
    case 'chip':
      return D(0.625, 700, 2, 1.5, [{ bg: 'lightPanel', ink: 2 }]);
    case 'mono':
      return D(0.75, 400, 2, 1.333, PANELS(2), { font: 'mono' });
    case 'number':
      return D(1.125, 700, 0, 1.556, PANELS(0));
    case 'menu':
      return D(0.75, 400, 1, 1.333, [{ bg: 'panel', ink: 1 }]);
    case 'tooltip':
      return D(0.6875, 500, 1, 1.625, [
        { bg: 'darkPanel', ink: 1 },
        { bg: 'lightPanel', ink: 1 },
      ]);
    case 'dialogTitle':
      return D(0.875, 700, 0, 1.429, [{ bg: 'panel', ink: 0 }], glass ? { font: 'display' } : {});
  }
};

const PRIMARY: Record<TextTheme, { bg: string; text: string }> = {
  classic: { bg: '#059669', text: '#ffffff' },
  survival: { bg: '#d4a72c', text: '#2e2105' },
};

const groundOf = (theme: TextTheme, g: Ground): string => (g === 'primary' ? PRIMARY[theme].bg : THEME_TEXT[theme][g]);

// ---- legibility ----

/** Big text reads at 3:1 (WCAG "large": 24 px, or 18.66 px bold); titles and numbers always count as big. */
export const minContrastFor = (kind: TextKind, size: number, weight: number): number =>
  kind === 'title' || kind === 'number' || size >= 1.5 || (size >= 1.1667 && weight >= 700) ? 3 : MIN_CONTRAST;

export interface KindCheck {
  min: number;
  /** The lowest ratio over the kind's usual backgrounds. */
  worst: number;
  pairs: { bg: string; fg: string; ratio: number }[];
  ok: boolean;
  /** The lowest opacity (at or above the one set) that passes, when raising it is enough. */
  fixOpacity?: number;
  /** The nearest colour (at the opacity set) that passes. */
  fixColor?: string;
}

const pairsFor = (kind: TextKind, style: KindStyle, theme: TextTheme, family: LookFamily, opacity: number, color?: string) => {
  const def = kindDefault(kind, family);
  const ramp = THEME_TEXT[theme].ramp;
  const own = color ?? style.color;
  // The primary button's own text colour is the look's choice; a colour the player sets is measured there too.
  return def.on.filter((p) => own !== undefined || p.ink !== 'primaryText').map((p) => {
    const bg = groundOf(theme, p.bg);
    const base = own ?? (p.ink === 'primaryText' ? PRIMARY[theme].text : ramp[p.ink]);
    const fg = mix(base, bg, 1 - opacity / 100);
    return { bg, fg, ratio: contrastRatio(fg, bg) };
  });
};

/**
 * How this kind reads in the current look, and the nearest values that would read when it does
 * not. Never a block: the player decides.
 */
export const checkKind = (kind: TextKind, style: KindStyle, theme: TextTheme, family: LookFamily): KindCheck => {
  const def = kindDefault(kind, family);
  const min = minContrastFor(kind, style.size ?? def.size, style.weight ?? def.weight);
  const op = style.opacity ?? 100;
  const pairs = pairsFor(kind, style, theme, family, op);
  const worstOf = (ps: { ratio: number }[]) => Math.min(...ps.map((p) => p.ratio));
  const worst = worstOf(pairs);
  const out: KindCheck = { min, worst: Math.floor(worst * 10) / 10, pairs, ok: worst >= min };
  if (out.ok) return out;
  for (let o = op + 1; o <= 100; o++) {
    if (worstOf(pairsFor(kind, style, theme, family, o)) >= min) {
      out.fixOpacity = o;
      break;
    }
  }
  const base = style.color ?? (def.on[0].ink === 'primaryText' ? PRIMARY[theme].text : THEME_TEXT[theme].ramp[def.on[0].ink as number]);
  for (let t = 1; t <= 100 && !out.fixColor; t++) {
    for (const toward of ['#ffffff', '#000000']) {
      const c = mix(base, toward, t / 100);
      if (worstOf(pairsFor(kind, { ...style, color: c }, theme, family, op, c)) >= min) {
        out.fixColor = c;
        break;
      }
    }
  }
  return out;
};

// ---- on the page ----

const CSS_PROP: Record<KindProp, string> = {
  size: 'font-size',
  weight: 'font-weight',
  font: 'font-family',
  color: 'color',
  opacity: '-webkit-text-fill-color',
  tracking: 'letter-spacing',
  leading: 'line-height',
  case: 'text-transform',
};

export const kindVar = (kind: TextKind, prop: KindProp) => `--pz-text-${kind.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}-${prop}`;
/** Every variable this module may set, so a value taken back is removed from <html>. */
export const KIND_VAR_KEYS: string[] = TEXT_KINDS.flatMap((k) => KIND_PROPS.map((p) => kindVar(k, p)));

/** The CSS family of a kept font file (its @font-face name). */
export const fileFamily = (name: string) => `pzf-${name.replace(/\.[a-z0-9]+$/i, '')}`;

export const fontStack = (font: string): string => {
  if (font === 'ui' || font === 'display' || font === 'mono') return `var(--pz-font-${font})`;
  if (font.startsWith('system:')) return `"${cleanSystemFont(font.slice(7))}", var(--pz-font-ui)`;
  if (font.startsWith('file:')) return `"${fileFamily(font.slice(5))}", var(--pz-font-ui)`;
  return 'var(--pz-font-ui)';
};

const value = (prop: KindProp, s: KindStyle): string => {
  switch (prop) {
    case 'size':
      return `${s.size}rem`;
    case 'weight':
      return String(s.weight);
    case 'font':
      return fontStack(s.font!);
    case 'color':
      return s.opacity !== undefined && s.opacity < 100 ? `color-mix(in srgb, ${s.color} ${s.opacity}%, transparent)` : s.color!;
    case 'opacity':
      return `${s.opacity}%`;
    case 'tracking':
      return `${s.tracking}em`;
    case 'leading':
      return String(s.leading);
    case 'case':
      return s.case!;
  }
};

const INK_FIRM = new Set<TextKind>(['body', 'subtitle', 'sectionTitle', 'heading', 'number', 'mono', 'tooltip', 'menu']);
const INK_SOFT = new Set<TextKind>(['quiet', 'label']);

const declValue = (kind: TextKind, prop: KindProp, v: string): string => {
  if (prop === 'opacity') return `color-mix(in srgb, currentColor ${v}, transparent)`;
  if (prop === 'size') return `calc(${v} * var(--pz-screen-fs, 1))`;
  if (prop !== 'color') return v;
  if (INK_SOFT.has(kind)) return `var(--pz-paper-ink-soft, var(--pz-paper-ink, ${v}))`;
  return INK_FIRM.has(kind) ? `var(--pz-paper-ink, ${v})` : v;
};

export interface ResolvedKinds {
  /** Every kind variable: '' for the ones left to the look. */
  vars: Record<string, string>;
  /** The rules for the values set (empty when nothing is). */
  css: string;
  /** Kept font files the rules use (media folder names). */
  fontFiles: string[];
}

export const resolveKinds = (styles: KindStyles, fontUrls: Record<string, string> = {}): ResolvedKinds => {
  const vars: Record<string, string> = Object.fromEntries(KIND_VAR_KEYS.map((k) => [k, '']));
  const rules: string[] = [];
  const files = new Set<string>();
  for (const kind of CSS_ORDER) {
    const s = styles[kind];
    if (!s) continue;
    const decls: string[] = [];
    for (const prop of KIND_PROPS) {
      if (s[prop] === undefined) continue;
      // Opacity is folded into the colour when one is set; alone it fades each element's own.
      if (prop === 'opacity' && (s.color !== undefined || s.opacity === 100)) continue;
      const name = kindVar(kind, prop);
      vars[name] = value(prop, s);
      decls.push(`${CSS_PROP[prop]}: ${declValue(kind, prop, `var(${name})`)} !important;`);
    }
    if (s.font?.startsWith('file:')) files.add(s.font.slice(5));
    if (decls.length) rules.push(`:is(${KIND_SELECTORS[kind]}) { ${decls.join(' ')} }`);
  }
  const faces = [...files]
    .filter((f) => fontUrls[f])
    .map((f) => {
      const format = f.endsWith('.woff2') ? 'woff2' : f.endsWith('.otf') ? 'opentype' : 'truetype';
      return `@font-face { font-family: "${fileFamily(f)}"; src: url("${fontUrls[f]}") format("${format}"); font-display: swap; }`;
    });
  return { vars, css: [...faces, ...rules].join('\n'), fontFiles: [...files] };
};

// ---- presets ----

export type TextPreset = 'legible' | 'compact' | 'shipped';
export const TEXT_PRESETS: TextPreset[] = ['legible', 'compact', 'shipped'];

/**
 * "More legible": bigger body and quiet text in a brighter colour, no capitals or wide spacing on
 * titles and headings. "Compact": smaller text, tighter lines. "As shipped": the look's own.
 */
export const presetStyles = (preset: TextPreset, theme: TextTheme, family: LookFamily): KindStyles => {
  if (preset === 'shipped') return {};
  const ramp = THEME_TEXT[theme].ramp;
  const sz = (k: TextKind, f: number) => fix(roundTo(Math.min(sizeLimits(k)[1], kindDefault(k, family).size * f), 0.0125), 4);
  const out: KindStyles = {};
  if (preset === 'legible') {
    out.body = { size: sz('body', 1.15), color: ramp[1], leading: 1.55 };
    out.quiet = { size: sz('quiet', 1.15), color: ramp[2], leading: 1.5 };
    out.subtitle = { size: sz('subtitle', 1.15), color: ramp[2] };
    out.label = { size: sz('label', 1.1), color: ramp[2], case: 'none', tracking: 0 };
    out.heading = { size: sz('heading', 1.15), case: 'none', tracking: 0 };
    out.sectionTitle = { size: sz('sectionTitle', 1.1) };
    out.title = { case: 'none', tracking: 0 };
    out.chip = { size: sz('chip', 1.15) };
    out.tooltip = { size: sz('tooltip', 1.15), color: ramp[0] };
    out.button = { size: sz('button', 1.1) };
    out.mono = { size: sz('mono', 1.1) };
    out.menu = { size: sz('menu', 1.1) };
    out.dialogTitle = { case: 'none', tracking: 0 };
  } else {
    out.body = { size: sz('body', 0.92), leading: 1.25 };
    out.quiet = { size: sz('quiet', 0.91), leading: 1.25 };
    out.subtitle = { size: sz('subtitle', 0.91), leading: 1.25 };
    out.label = { size: sz('label', 0.91) };
    out.heading = { size: sz('heading', 0.92) };
    out.sectionTitle = { size: sz('sectionTitle', 0.92) };
    out.title = { size: sz('title', 0.875) };
    out.button = { size: sz('button', 0.92) };
    out.chip = { size: sz('chip', 0.9) };
    out.mono = { size: sz('mono', 0.92) };
    out.menu = { size: sz('menu', 0.92), leading: 1.25 };
    out.number = { size: sz('number', 0.89) };
  }
  return parseKindStyles(out);
};
