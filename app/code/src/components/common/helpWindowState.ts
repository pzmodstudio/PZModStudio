/** Where the help sits: docked right, floating as a window, or minimised to a tab (kept in localStorage). */

export type HelpMode = 'docked' | 'floating';
export type HelpRect = { x: number; y: number; w: number; h: number };
export type HelpWindowState = { mode: HelpMode; minimised: boolean; rect: HelpRect | null };
export type Viewport = { w: number; h: number };

export const HELP_WINDOW_KEY = 'pz_help_window';
export const HELP_MIN = { w: 320, h: 240 };
export const HELP_MAX = { w: 900, h: 1200 };
/** Space kept free between the window and the app's edges. */
export const HELP_MARGIN = 8;

export const DEFAULT_HELP_WINDOW: HelpWindowState = { mode: 'docked', minimised: false, rect: null };

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Size inside the limits and the viewport, then position inside the viewport. The minimum wins when the app is tiny. */
export const clampHelpRect = (r: HelpRect, vp: Viewport): HelpRect => {
  const maxW = Math.min(HELP_MAX.w, vp.w - HELP_MARGIN * 2);
  const maxH = Math.min(HELP_MAX.h, vp.h - HELP_MARGIN * 2);
  const w = Math.max(HELP_MIN.w, Math.min(maxW, r.w));
  const h = Math.max(HELP_MIN.h, Math.min(maxH, r.h));
  const x = Math.max(HELP_MARGIN, Math.min(vp.w - w - HELP_MARGIN, r.x));
  const y = Math.max(HELP_MARGIN, Math.min(vp.h - h - HELP_MARGIN, r.y));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
};

/** The first floating window: on the right, under the top bar. */
export const defaultHelpRect = (vp: Viewport): HelpRect => {
  const w = 440;
  const h = Math.min(640, vp.h - 120);
  return clampHelpRect({ x: vp.w - w - 24, y: 72, w, h }, vp);
};

export const parseHelpWindow = (raw: string | null | undefined): HelpWindowState => {
  if (!raw) return DEFAULT_HELP_WINDOW;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return DEFAULT_HELP_WINDOW;
  }
  if (!v || typeof v !== 'object') return DEFAULT_HELP_WINDOW;
  const o = v as Record<string, unknown>;
  const mode: HelpMode = o.mode === 'floating' ? 'floating' : 'docked';
  const r = (o.rect ?? null) as Record<string, unknown> | null;
  const x = num(r?.x), y = num(r?.y), w = num(r?.w), h = num(r?.h);
  const rect = x !== null && y !== null && w !== null && h !== null ? { x, y, w, h } : null;
  return { mode, minimised: o.minimised === true, rect };
};

export const readHelpWindow = (storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage): HelpWindowState => {
  try {
    return parseHelpWindow(storage?.getItem(HELP_WINDOW_KEY));
  } catch {
    return DEFAULT_HELP_WINDOW;
  }
};

export const saveHelpWindow = (s: HelpWindowState, storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage) => {
  try {
    storage?.setItem(HELP_WINDOW_KEY, JSON.stringify(s));
  } catch {
    /* private mode or full: the help still works */
  }
};
