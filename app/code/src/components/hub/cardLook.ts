export type TextScale = 's' | 'm' | 'l' | 'xl';
export type TextFont = 'ui' | 'title' | 'type' | 'hand';
export type Density = 'compact' | 'comfortable';

export const TEXT_SCALES: TextScale[] = ['s', 'm', 'l', 'xl'];
export const TEXT_FONTS: TextFont[] = ['ui', 'title', 'type', 'hand'];
export const DENSITIES: Density[] = ['compact', 'comfortable'];

const ZOOM: Record<TextScale, number> = { s: 0.9, m: 1, l: 1.2, xl: 1.45 };

const FAMILY: Record<TextFont, string> = {
  ui: 'var(--pz-font-ui)',
  title: 'var(--pz-font-display)',
  type: '"Courier Prime", "Courier New", var(--pz-font-mono)',
  hand: '"Segoe Print", "Ink Free", "Bradley Hand", "Comic Sans MS", cursive',
};

export interface TextLook {
  scale?: TextScale;
  font?: TextFont;
  density?: Density;
}

export const zoomOf = (scale: TextScale | undefined): number => ZOOM[scale ?? 'm'];

export const familyOf = (font: TextFont | undefined): string | undefined => (font ? FAMILY[font] : undefined);

const pick = <T extends string>(list: T[], v: unknown): T | undefined => (typeof v === 'string' && (list as string[]).includes(v) ? (v as T) : undefined);

export const parseTextLook = (v: Record<string, unknown>): TextLook => {
  const out: TextLook = {};
  const scale = pick(TEXT_SCALES, v.scale);
  const font = pick(TEXT_FONTS, v.font);
  const density = pick(DENSITIES, v.density);
  if (scale && scale !== 'm') out.scale = scale;
  if (font) out.font = font;
  if (density && density !== 'comfortable') out.density = density;
  return out;
};

export const hasTextLook = (l: TextLook): boolean => l.scale !== undefined || l.font !== undefined || l.density !== undefined;

export const withoutText = <T extends TextLook>(l: T): T => {
  const { scale: _s, font: _f, density: _d, ...rest } = l;
  return rest as T;
};

export const textOnly = (l: TextLook): TextLook => parseTextLook(l as Record<string, unknown>);
