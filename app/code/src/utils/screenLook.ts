import type { ThemeId } from '../theme/appearance';
import { MIN_CONTRAST, contrastRatio, mix } from '../theme/text';
import { readableAlpha, rgba } from './winLook';

/** A module screen's own look: its background (a colour or a picture) and how see-through its panels are. */
export interface ScreenLook {
  bg?: 'color' | 'image';
  /** `#rrggbb`; darkened where text would not read. */
  color?: string;
  /** `<MODULE>.<ext>` in `appearance/screens`. */
  image?: string;
  imageAt?: number;
  /** Picture blur in px (0-40) and darkness in percent (0-90). */
  blur?: number;
  dim?: number;
  /** Panel opacity in percent (30-100); unset = as the app. */
  panels?: number;
  /** Text size of this screen in percent of the app's (80-150); unset = as the app. */
  text?: number;
}

export const TEXT_RANGE = [80, 150] as const;

export const SCREEN_COLORS = ['#0b1220', '#0f1f14', '#1f2412', '#2a1a0e', '#2a120c', '#1d1226', '#101a24', '#1a1a1a'] as const;
export const SCREEN_DEFAULTS = { color: SCREEN_COLORS[0], blur: 12, dim: 50, panels: 75 } as const;
const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;

const int = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : undefined);

export const hasScreenLook = (l: ScreenLook | undefined): boolean => !!l && (l.bg !== undefined || l.panels !== undefined || l.text !== undefined);

/** A kept value for module `id`; anything broken is left out. */
export const parseScreenLook = (v: unknown, id: string): ScreenLook | undefined => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const r = v as Record<string, unknown>;
  const l: ScreenLook = {};
  if (typeof r.color === 'string' && HEX.test(r.color)) l.color = r.color.toLowerCase();
  if (typeof r.image === 'string' && /^[A-Z_]{1,32}$/.test(id) && r.image.startsWith(`${id}.`) && IMAGE_EXT.test(r.image) && r.image.length - id.length <= 5) {
    l.image = r.image;
    if (typeof r.imageAt === 'number' && Number.isFinite(r.imageAt)) l.imageAt = r.imageAt;
  }
  if (r.bg === 'color' && l.color) l.bg = 'color';
  if (r.bg === 'image' && l.image) l.bg = 'image';
  const blur = int(r.blur, 0, 40);
  const dim = int(r.dim, 0, 90);
  const panels = int(r.panels, 30, 100);
  const text = int(r.text, TEXT_RANGE[0], TEXT_RANGE[1]);
  if (text !== undefined && text !== 100) l.text = text;
  if (blur !== undefined) l.blur = blur;
  if (dim !== undefined) l.dim = dim;
  if (panels !== undefined) l.panels = panels;
  return hasScreenLook(l) || l.image ? l : undefined;
};

const PANEL: Record<ThemeId, { card: string; deep: string; glass: string; solid: string }> = {
  classic: { card: '#0f172a', deep: '#020617', glass: '#0f172a', solid: '#0f172a' },
  survival: { card: '#241f14', deep: '#16130c', glass: '#2c2616', solid: '#1c180f' },
};

export interface ResolvedScreen {
  /** CSS variables for the screen's <main>; empty when it looks as the app. */
  vars: Record<string, string>;
  layer: { color: string } | { image: true; blur: number; dim: number } | null;
  color?: string;
  dim?: number;
  panels?: number;
  /** The screen's own text size, set on its <main> only (never on its windows). */
  text?: Record<string, string>;
  /** What the guard changed, for the panel to say. */
  colorDarkened: boolean;
  dimRaised: boolean;
  panelsRaised: boolean;
}

/** The least darkness over a picture that keeps `body` text at AA on white. */
export const minDim = (body: string) => {
  let d = 0;
  while (d < 90 && contrastRatio(body, mix('#ffffff', '#000000', d / 100)) < MIN_CONTRAST) d += 1;
  return d;
};

/** A colour darkened until `body` reads on it (AA). */
export const readableColor = (color: string, body: string) => {
  let c = color;
  for (let i = 0; i < 40 && contrastRatio(body, c) < MIN_CONTRAST; i++) c = mix(c, '#000000', 0.08);
  return c;
};

/**
 * How a screen shows its look. Text never drops under AA: a light colour is darkened, the
 * darkness over a picture raised, see-through panels made denser, and each is reported.
 */
export const resolveScreenLook = (l: ScreenLook | undefined, theme: ThemeId, body: string, reduced: boolean, appSize = 100): ResolvedScreen => {
  const out: ResolvedScreen = { vars: {}, layer: null, colorDarkened: false, dimRaised: false, panelsRaised: false };
  if (!l || !hasScreenLook(l)) return out;
  if (l.text !== undefined) out.text = { '--pz-fs': String(Math.round(appSize * l.text) / 10000), '--pz-screen-fs': String(l.text / 100) };
  let behind: string[] = ['#000000', '#5b5b5b'];
  if (l.bg === 'color' && l.color) {
    const c = readableColor(l.color, body);
    out.colorDarkened = c !== l.color;
    out.color = c;
    out.layer = { color: c };
    behind = [c];
  } else if (l.bg === 'image' && l.image) {
    const wanted = l.dim ?? SCREEN_DEFAULTS.dim;
    const dim = Math.max(wanted, minDim(body));
    out.dimRaised = dim > wanted;
    out.dim = dim;
    out.layer = { image: true, blur: reduced ? 0 : (l.blur ?? SCREEN_DEFAULTS.blur), dim };
    behind = [mix('#ffffff', '#000000', dim / 100), '#000000'];
  }
  if (l.panels !== undefined) {
    const p = PANEL[theme];
    const wanted = l.panels / 100;
    const a = readableAlpha(body, p.card, wanted, behind, reduced ? 0.6 : 0.3);
    out.panelsRaised = a > wanted + 1e-9;
    out.panels = Math.round(a * 100);
    out.vars = {
      '--color-slate-900': rgba(p.card, a),
      '--color-slate-950': rgba(p.deep, a),
      '--pz-glass-bg': rgba(p.glass, a),
      '--pz-solid-bg': rgba(p.solid, Math.min(1, a + 0.05)),
    };
  }
  return out;
};
