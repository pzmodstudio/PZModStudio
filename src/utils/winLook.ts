import type { ThemeId } from '../theme/appearance';
import { MIN_CONTRAST, contrastRatio, mix } from '../theme/text';
import type { WinKind } from './windows';
import { DEVICE_SCREEN, deviceFrameFor } from '../theme/deviceFrames';

/**
 * Each window's look: a surface, how see-through it is and a picture, kept per kind or for one window.
 * `device` is the theme's own device (theme/deviceFrames: Survival's walnut TV, the Lab's steel
 * monitor); `crt` the beige old monitor, kept as a pick.
 */
export type WinSurface = 'glass' | 'solid' | 'paper' | 'folder' | 'device' | 'crt' | 'radio';
export const WIN_SURFACES: WinSurface[] = ['glass', 'solid', 'paper', 'folder', 'device', 'crt', 'radio'];
/** The kinds with a look menu; the help draws itself. */
export const LOOK_KINDS: WinKind[] = ['mod', 'workshop', 'collection', 'profile', 'diagnosis'];

export interface WinLook {
  surface?: WinSurface;
  /** 0.3-1: how much of the surface covers what is behind. */
  alpha?: number;
  /** Its own picture, `<key>.<ext>` in `appearance/windows`. */
  image?: string;
  imageAt?: number;
  /** Darkness over the picture in percent (20-90). */
  dim?: number;
}

export interface WinLooks {
  kinds: Partial<Record<WinKind, WinLook>>;
  /** Looks saved for one window, by `kind:target`, oldest first. */
  wins: Record<string, WinLook>;
}

export const EMPTY_WIN_LOOKS: WinLooks = { kinds: {}, wins: {} };
export const WIN_LOOKS_KEY = 'pz_window_looks';
export const ALPHA_RANGE = [0.3, 1] as const;
export const DIM_RANGE = [20, 90] as const;
export const DEFAULT_DIM = 55;
/**
 * How solid the surface over a picture is when the player has not set it: at 100% the picture
 * would sit under a solid surface and never show. The readability guard still raises it as needed.
 */
export const PICTURE_ALPHA = 0.45;
/** Windows with a look of their own kept at most; the oldest goes first. */
export const MAX_OWN = 40;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;
const KEY = /^[A-Za-z0-9_-]{1,64}$/;

export const winKey = (kind: WinKind, target: string) => `${kind}:${target}`;

const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
};
/** The picture's file name without extension: one per kind, or one per window. */
export const imageKey = (kind: WinKind, target?: string) => (target === undefined ? `kind-${kind}` : `win-${kind}-${fnv(target)}`);
export const isLookImage = (key: string, file: unknown): file is string =>
  typeof file === 'string' && KEY.test(key) && file.startsWith(`${key}.`) && IMAGE_EXT.test(file) && file.length - key.length <= 5;

export const hasWinLook = (l: WinLook | undefined): boolean => !!l && (l.surface !== undefined || l.alpha !== undefined || l.image !== undefined);

const num = (v: unknown, [lo, hi]: readonly [number, number]) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);

export const parseWinLook = (v: unknown, key: string): WinLook | null => {
  if (!isObj(v)) return null;
  const l: WinLook = {};
  if (WIN_SURFACES.includes(v.surface as WinSurface)) l.surface = v.surface as WinSurface;
  const a = num(v.alpha, ALPHA_RANGE);
  if (a !== undefined) l.alpha = Math.round(a * 100) / 100;
  if (isLookImage(key, v.image)) {
    l.image = v.image;
    if (typeof v.imageAt === 'number' && Number.isFinite(v.imageAt)) l.imageAt = v.imageAt;
    const d = num(v.dim, DIM_RANGE);
    if (d !== undefined) l.dim = Math.round(d);
  }
  return hasWinLook(l) ? l : null;
};

const splitKey = (k: string): [WinKind, string] | null => {
  const at = k.indexOf(':');
  const kind = k.slice(0, at) as WinKind;
  return at > 0 && LOOK_KINDS.includes(kind) ? [kind, k.slice(at + 1)] : null;
};

export const parseWinLooks = (raw: string | null): WinLooks => {
  let v: unknown;
  try {
    v = raw ? JSON.parse(raw) : null;
  } catch {
    v = null;
  }
  if (!isObj(v)) return EMPTY_WIN_LOOKS;
  const kinds: WinLooks['kinds'] = {};
  if (isObj(v.kinds))
    for (const [k, l] of Object.entries(v.kinds)) {
      const look = LOOK_KINDS.includes(k as WinKind) ? parseWinLook(l, imageKey(k as WinKind)) : null;
      if (look) kinds[k as WinKind] = look;
    }
  const wins: WinLooks['wins'] = {};
  if (isObj(v.wins))
    for (const [k, l] of Object.entries(v.wins).slice(-MAX_OWN)) {
      const at = splitKey(k);
      const look = at ? parseWinLook(l, imageKey(at[0], at[1])) : null;
      if (look) wins[k] = look;
    }
  return { kinds, wins };
};

export const isDefaultWinLooks = (s: WinLooks) => Object.keys(s.kinds).length === 0 && Object.keys(s.wins).length === 0;

/** The look a window shows: its own if it has one, else its kind's. */
export const lookFor = (s: WinLooks, kind: WinKind, target: string): { look: WinLook; own: boolean } => {
  const own = s.wins[winKey(kind, target)];
  return own ? { look: own, own: true } : { look: s.kinds[kind] ?? {}, own: false };
};

/**
 * What the look panel edits: the look this window shows. "own" when it has one of its own (the
 * kind's changes would not show on it), else its kind's, shared by every window of that kind.
 */
export type WinLookScope = 'kind' | 'own';
export const lookScope = (s: WinLooks, kind: WinKind, target: string): WinLookScope => (s.wins[winKey(kind, target)] ? 'own' : 'kind');

/** The look the panel shows and changes for that scope. */
export const lookToEdit = (s: WinLooks, kind: WinKind, target: string, scope: WinLookScope): WinLook =>
  scope === 'own' ? s.wins[winKey(kind, target)] ?? s.kinds[kind] ?? {} : s.kinds[kind] ?? {};

/** A window made its own: it starts as its kind's look; the picture file is copied apart (`imageKey` differs). */
export const ownFromKind = (kindLook: WinLook | undefined): WinLook => {
  const { image: _image, imageAt: _at, ...rest } = kindLook ?? {};
  return rest;
};

/** The transparency asked for: as set, else solid, or see-through over a picture. */
export const wantedAlpha = (look: WinLook): number => look.alpha ?? (look.image ? PICTURE_ALPHA : 1);

const clean = (l: WinLook): WinLook => Object.fromEntries(Object.entries(l).filter(([, v]) => v !== undefined)) as WinLook;

export const setKindLook = (s: WinLooks, kind: WinKind, look: WinLook): WinLooks => {
  const kinds = { ...s.kinds };
  if (hasWinLook(look)) kinds[kind] = clean(look);
  else delete kinds[kind];
  return { ...s, kinds };
};

/** A look for one window; past MAX_OWN the oldest is dropped (`dropped`: picture keys to clear). */
export const setOwnLook = (s: WinLooks, kind: WinKind, target: string, look: WinLook | null): { looks: WinLooks; dropped: string[] } => {
  const k = winKey(kind, target);
  const rest = Object.entries(s.wins).filter(([x]) => x !== k);
  if (look) rest.push([k, clean(look)]);
  const over = rest.length - MAX_OWN;
  const gone = over > 0 ? rest.splice(0, over) : [];
  const dropped = gone.flatMap(([x, l]) => {
    const at = splitKey(x);
    return at && l.image ? [imageKey(at[0], at[1])] : [];
  });
  return { looks: { ...s, wins: Object.fromEntries(rest) }, dropped };
};

// ---- how it shows, with the readability guard ----

const INK_DARK = '#4a412b';
const deviceOf = (theme: ThemeId) => DEVICE_SCREEN[deviceFrameFor(theme, 'screen') || 'metal'];
const SURFACE: Record<WinSurface, { bg: Record<ThemeId, string>; ink?: string | Record<ThemeId, string> }> = {
  glass: { bg: { classic: '#0f172a', survival: '#2c2616' } },
  solid: { bg: { classic: '#020617', survival: '#1c180f' } },
  paper: { bg: { classic: '#efe6cc', survival: '#efe6cc' }, ink: INK_DARK },
  folder: { bg: { classic: '#d6c08a', survival: '#d6c08a' }, ink: '#3a3322' },
  device: { bg: { classic: deviceOf('classic').bg, survival: deviceOf('survival').bg }, ink: { classic: deviceOf('classic').ink, survival: deviceOf('survival').ink } },
  crt: { bg: { classic: '#07120a', survival: '#07120a' }, ink: '#9be88a' },
  radio: { bg: { classic: '#3b4024', survival: '#3b4024' } },
};
export const isInkSurface = (s: WinSurface) => s === 'paper' || s === 'folder';
export const themeSurface = (theme: ThemeId): WinSurface => (theme === 'survival' ? 'glass' : 'solid');

/** What a see-through window may show behind it: dark screens with lighter panels and text. */
const BEHIND_SCREENS = ['#000000', '#64748b', '#1e293b'];
/** A picture can be anything: white and black, under the darkness. */
const behindImage = (dim: number) => [mix('#ffffff', '#000000', dim / 100), '#000000'];

export interface ResolvedWinLook {
  surface: WinSurface;
  alpha: number;
  /** Raised so text reads (AA); the menu says so. */
  clamped: boolean;
  bg: string;
  ink: string;
  dim: number;
  ratio: number;
}

/** The worst contrast of `ink` over `top` at `alpha` on each colour behind it. */
export const worstContrast = (ink: string, top: string, alpha: number, behind: string[]) => Math.min(...behind.map((b) => contrastRatio(ink, mix(b, top, alpha))));

/** The least alpha (from `wanted`, steps of 0.05) that keeps `ink` at AA over everything behind. */
export const readableAlpha = (ink: string, top: string, wanted: number, behind: string[], floor: number = ALPHA_RANGE[0]) => {
  let a = Math.max(floor, wanted);
  while (a < 1 && worstContrast(ink, top, a, behind) < MIN_CONTRAST) a = Math.min(1, Math.round((a + 0.05) * 100) / 100);
  return a;
};

/** `body`: the body text colour of the theme as the player set it. `reduced`: no blur behind windows. */
export const resolveWinLook = (look: WinLook, theme: ThemeId, body: string, reduced: boolean): ResolvedWinLook => {
  const surface = look.surface ?? themeSurface(theme);
  const spec = SURFACE[surface];
  const bg = spec.bg[theme];
  const ink = typeof spec.ink === 'string' ? spec.ink : spec.ink?.[theme] ?? body;
  const dim = look.dim ?? DEFAULT_DIM;
  const wanted = wantedAlpha(look);
  const behind = look.image ? behindImage(dim) : BEHIND_SCREENS;
  // Without blur, sharp text behind a see-through window gets in the way: at least 0.7.
  const floor = !look.image && reduced ? 0.7 : ALPHA_RANGE[0];
  const alpha = readableAlpha(ink, bg, wanted, behind, floor);
  return { surface, alpha, clamped: alpha > wanted + 1e-9, bg, ink, dim, ratio: Math.round(worstContrast(ink, bg, alpha, behind) * 10) / 10 };
};

/**
 * The window's inline background for a resolved look: the surface's colour at its transparency
 * over the darkened picture, or alone (a light blur behind it, so what is under the window still
 * shows through, unless effects are reduced).
 */
export const winFrameStyle = (r: ResolvedWinLook, picture: string | null, reduced: boolean): Record<string, string> => {
  const tint = rgba(r.bg, r.alpha);
  if (picture) {
    const shade = `rgb(0 0 0 / ${r.dim / 100})`;
    return { background: `linear-gradient(${tint}, ${tint}), linear-gradient(${shade}, ${shade}), center / cover no-repeat url("${picture}")` };
  }
  return r.alpha < 1 && !reduced ? { background: tint, backdropFilter: 'blur(4px) saturate(1.1)' } : { background: tint, backdropFilter: 'none' };
};

export const rgba = (hex: string, a: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r} ${g} ${b} / ${Math.round(a * 100) / 100})`;
};
