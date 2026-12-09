/** How text reads: size, weight, contrast, colour, opacity and line spacing. Part of the look. */
export type TextColor = 'default' | 'white' | 'warm' | 'cool' | 'soft';
export const TEXT_COLORS: TextColor[] = ['default', 'white', 'warm', 'cool', 'soft'];

export interface TextLook {
  /** App-wide scale in percent (90-140). */
  size: number;
  weight: 'normal' | 'bold';
  contrast: 'normal' | 'high';
  color: TextColor;
  /** Percent (60-100); raised further when the text would not read. */
  opacity: number;
  /** Line spacing in percent of the normal (100-160). */
  line: number;
}

export const TEXT_LIMITS = { size: [90, 140], opacity: [60, 100], line: [100, 160] } as const;
export const MIN_CONTRAST = 4.5;

export const defaultText = (): TextLook => ({ size: 100, weight: 'normal', contrast: 'normal', color: 'default', opacity: 100, line: 100 });

const num = (n: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;

export const parseText = (raw: unknown): TextLook => {
  const d = defaultText();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  const v = raw as Record<string, unknown>;
  return {
    size: num(v.size, TEXT_LIMITS.size, d.size),
    weight: v.weight === 'bold' ? 'bold' : 'normal',
    contrast: v.contrast === 'high' ? 'high' : 'normal',
    color: TEXT_COLORS.includes(v.color as TextColor) ? (v.color as TextColor) : 'default',
    opacity: num(v.opacity, TEXT_LIMITS.opacity, d.opacity),
    line: num(v.line, TEXT_LIMITS.line, d.line),
  };
};

// ---- colour maths (sRGB, WCAG 2) ----
type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const toHex = (c: RGB) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
/** `a` with `t` (0-1) of `b` mixed in. */
export const mix = (a: string, b: string, t: number) => {
  const x = hex(a);
  const y = hex(b);
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB);
};
const lin = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
export const luminance = (h: string) => {
  const [r, g, b] = hex(h).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrastRatio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Each theme's text ramp (slate 100-500), its panel, and the lightest panel text sits on. */
export const THEME_TEXT = {
  classic: {
    ramp: ['#f1f5f9', '#e2e8f0', '#cbd5e1', '#94a3b8', '#64748b'],
    panel: '#0f172a',
    lightPanel: '#1e293b',
    darkPanel: '#080d1a',
    presets: { white: '#ffffff', warm: '#f4ead5', cool: '#dbe8fb', soft: '#aeb6c2' },
  },
  survival: {
    ramp: ['#f3ead2', '#e8dfc4', '#d6cba9', '#bcb08c', '#9d9271'],
    panel: '#1c180f',
    lightPanel: '#3a3220',
    darkPanel: '#14110a',
    presets: { white: '#fbf8ef', warm: '#f5dc9e', cool: '#dfe8d0', soft: '#c2b894' },
  },
} as const;
export type TextTheme = keyof typeof THEME_TEXT;

const rampFor = (theme: TextTheme, t: TextLook): string[] => {
  const th = THEME_TEXT[theme];
  let r: string[] =
    t.color === 'default' ? [...th.ramp] : ((c) => [c, mix(c, th.panel, 0.06), mix(c, th.panel, 0.16), mix(c, th.panel, 0.38), mix(c, th.panel, 0.55)])(th.presets[t.color]);
  if (t.contrast === 'high') r = r.map((c, i) => (i === 0 ? mix(c, '#ffffff', 0.4) : mix(c, r[0], [0, 0.3, 0.5, 0.5, 0.35][i])));
  return r;
};

export interface ResolvedText {
  /** CSS variables for <html>; an empty value means "the theme's own". */
  vars: Record<string, string>;
  attrs: { 'data-contrast': 'normal' | 'high'; 'data-text-weight': 'normal' | 'bold' };
  zoom: number;
  /** The opacity used, after the readability guard. */
  opacity: number;
  clamped: boolean;
  /** Body text against the lightest panel it sits on. */
  ratio: number;
  body: string;
  panel: string;
}

export const TEXT_VAR_KEYS = ['--pz-text', '--color-slate-100', '--color-slate-200', '--color-slate-300', '--color-slate-400', '--color-slate-500', '--pz-text-scale', '--pz-line-f', '--pz-text-weight'];

/**
 * The text as it goes on the page. Body text (slate-300) never falls under 4.5:1 against the
 * lightest panel: a lower opacity is raised until it does.
 */
export const resolveText = (theme: TextTheme, t: TextLook): ResolvedText => {
  const th = THEME_TEXT[theme];
  const panel = t.contrast === 'high' ? th.panel : th.lightPanel;
  const ramp = rampFor(theme, t);
  const fade = (op: number) => ramp.map((c, i) => (i < 4 ? mix(c, th.panel, 1 - op / 100) : c));
  let opacity = t.opacity;
  while (opacity < 100 && contrastRatio(fade(opacity)[2], panel) < MIN_CONTRAST) opacity++;
  const r = fade(opacity);
  const plain = t.color === 'default' && t.contrast === 'normal' && opacity === 100;
  const keys = ['--color-slate-100', '--color-slate-200', '--color-slate-300', '--color-slate-400'];
  const vars: Record<string, string> = Object.fromEntries(TEXT_VAR_KEYS.map((k) => [k, '']));
  if (!plain) {
    keys.forEach((k, i) => (vars[k] = r[i]));
    vars['--pz-text'] = r[0];
    if (t.contrast === 'high') vars['--color-slate-500'] = r[4];
  }
  if (t.size !== 100) vars['--pz-text-scale'] = String(t.size / 100);
  if (t.line !== 100) vars['--pz-line-f'] = String(t.line / 100);
  if (t.weight === 'bold') vars['--pz-text-weight'] = '600';
  return {
    vars,
    attrs: { 'data-contrast': t.contrast, 'data-text-weight': t.weight },
    zoom: t.size / 100,
    opacity,
    clamped: opacity !== t.opacity,
    ratio: Math.round(contrastRatio(r[2], panel) * 10) / 10,
    body: r[2],
    panel,
  };
};
