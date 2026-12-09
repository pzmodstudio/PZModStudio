import { TextLook, defaultText, parseText, resolveText } from './text';

/**
 * How the app looks on this PC: a theme (a set of tokens on <html data-theme>), the background
 * the player chose, and how see-through the panels are. Kept with the other screen preferences.
 */
export type ThemeId = 'classic' | 'survival';
export const THEMES: ThemeId[] = ['classic', 'survival'];

export interface Appearance {
  theme: ThemeId;
  /** A picture of the player's own is kept in the app's folder. */
  bgImage: boolean;
  /** Bumped when the picture changes, so the screen fetches it again. */
  bgStamp: number;
  /** Background blur in px (0-40). */
  bgBlur: number;
  /** Background darkness in percent (0-90); raised where text would not read. */
  bgDim: number;
  /** What is paper may be shown as glass instead. */
  paperAs: 'paper' | 'glass';
  /** "More see-through", 0-100, for glass and for paper. */
  glassClear: number;
  paperClear: number;
  reduceEffects: boolean;
  /** How text reads; kept here so it mixes with the rest of the look. */
  text: TextLook;
}

export const APPEARANCE_KEY = 'pz_appearance';
export const APPEARANCE_EVENT = 'pzms-appearance-changed';

export const defaultAppearance = (theme: ThemeId): Appearance => ({
  theme,
  bgImage: false,
  bgStamp: 0,
  bgBlur: 18,
  bgDim: 35,
  paperAs: 'paper',
  glassClear: 40,
  paperClear: 20,
  reduceEffects: false,
  text: defaultText(),
});

const clamp = (n: unknown, min: number, max: number, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;

/** A kept value, whatever it holds: unknown or broken fields fall back to the defaults. */
export const parseAppearance = (raw: string | null, fallbackTheme: ThemeId): Appearance => {
  const base = defaultAppearance(fallbackTheme);
  let v: Record<string, unknown> = {};
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) v = parsed;
  } catch {
    return base;
  }
  return {
    theme: THEMES.includes(v.theme as ThemeId) ? (v.theme as ThemeId) : base.theme,
    bgImage: v.bgImage === true,
    bgStamp: clamp(v.bgStamp, 0, Number.MAX_SAFE_INTEGER, 0),
    bgBlur: clamp(v.bgBlur, 0, 40, base.bgBlur),
    bgDim: clamp(v.bgDim, 0, 90, base.bgDim),
    paperAs: v.paperAs === 'glass' ? 'glass' : 'paper',
    glassClear: clamp(v.glassClear, 0, 100, base.glassClear),
    paperClear: clamp(v.paperClear, 0, 100, base.paperClear),
    reduceEffects: v.reduceEffects === true,
    text: parseText(v.text),
  };
};

/** Every PC starts in Classic for now; Survival is offered, not imposed. */
export const DEFAULT_THEME: ThemeId = 'classic';

export interface Env {
  reducedTransparency: boolean;
}

export interface Applied {
  attrs: { 'data-theme': ThemeId; 'data-paper': 'paper' | 'glass'; 'data-effects': 'full' | 'reduced'; 'data-contrast': 'normal' | 'high'; 'data-text-weight': 'normal' | 'bold' };
  vars: Record<string, string>;
  /** The least darkness these panels allow, in percent. */
  dimFloor: number;
  /** The app-wide text scale, applied as the window's zoom. */
  zoom: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What goes on <html>: attributes and CSS variables. The darkness behind the panels never drops
 * below what keeps light text readable: lower when the panels are dense, higher when they are
 * clear or the background is sharp (effects reduced).
 */
export const resolveAppearance = (a: Appearance, env: Env): Applied => {
  const reduced = a.reduceEffects || env.reducedTransparency;
  const high = a.text.contrast === 'high';
  const text = resolveText(a.theme, a.text);
  let glass = 0.85 - (a.glassClear / 100) * 0.55;
  let paper = 0.96 - (a.paperClear / 100) * 0.26;
  if (env.reducedTransparency) {
    glass = Math.max(glass, 0.85);
    paper = Math.max(paper, 0.94);
  }
  if (high) {
    glass = Math.max(glass, 0.82);
    paper = Math.max(paper, 0.97);
  }
  const card = Math.min(0.95, Math.max(high ? 0.92 : 0.78, glass + 0.38));
  const minDim = 0.2 + Math.max(0, 0.45 - glass) + (reduced ? 0.15 : 0) + (high ? 0.2 : 0);
  const dim = Math.min(0.9, Math.max(minDim, a.bgDim / 100));
  return {
    dimFloor: Math.round(minDim * 100),
    zoom: text.zoom,
    attrs: { 'data-theme': a.theme, 'data-paper': a.paperAs, 'data-effects': reduced ? 'reduced' : 'full', ...text.attrs },
    vars: {
      '--pz-glass-a': String(round2(glass)),
      '--pz-paper-a': String(round2(paper)),
      '--pz-card-a': String(round2(card)),
      '--pz-bg-dim': String(round2(dim)),
      '--pz-bg-blur': `${reduced ? 0 : a.bgBlur}px`,
      ...text.vars,
    },
  };
};

const local = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

/** The look now. The first time on a PC it is written down at once. */
export const readAppearance = (storage: Storage | null = local()): Appearance => {
  if (!storage) return defaultAppearance(DEFAULT_THEME);
  try {
    const raw = storage.getItem(APPEARANCE_KEY);
    if (raw) return parseAppearance(raw, DEFAULT_THEME);
    const first = defaultAppearance(DEFAULT_THEME);
    storage.setItem(APPEARANCE_KEY, JSON.stringify(first));
    return first;
  } catch {
    return defaultAppearance(DEFAULT_THEME);
  }
};

const mediaMatches = (q: string) => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(q).matches;

export const currentEnv = (): Env => ({ reducedTransparency: mediaMatches('(prefers-reduced-transparency: reduce)') });

export const ZOOM_EVENT = 'pzms-zoom-changed';
/** Text size never makes the page narrower than the smallest window the app allows. */
export const MIN_LAYOUT = { width: 1024, height: 700 };
export const fitZoom = (wanted: number, width: number, height: number): number => {
  if (wanted <= 1 || !(width > 0) || !(height > 0)) return wanted;
  const room = Math.min(width / MIN_LAYOUT.width, height / MIN_LAYOUT.height);
  return Math.max(1, Math.min(wanted, Math.floor(room * 100) / 100));
};

let zoomWanted = 1;
let zoomNow = 1;
let zoomTimer: ReturnType<typeof setTimeout> | undefined;
let zoomListening = false;
let zoomFitFor = 1;
/** The zoom in use after fitting it to the window, and the size it was fitted for. */
export const currentZoom = () => ({ now: zoomNow, wanted: zoomFitFor });

const fitToWindow = async () => {
  const [{ getCurrentWindow }, { getCurrentWebview }] = await Promise.all([import('@tauri-apps/api/window'), import('@tauri-apps/api/webview')]);
  const win = getCurrentWindow();
  const [size, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
  const next = fitZoom(zoomWanted, size.width / scale, size.height / scale);
  zoomFitFor = zoomWanted;
  if (next !== zoomNow) {
    zoomNow = next;
    await getCurrentWebview().setZoom(next);
  }
  window.dispatchEvent(new CustomEvent(ZOOM_EVENT));
};

/** Text size scales the whole window (its zoom), so every screen reflows as on a smaller one. */
const applyZoom = (zoom: number) => {
  if (typeof window === 'undefined') return;
  zoomWanted = zoom;
  if (!('__TAURI_INTERNALS__' in window)) {
    zoomNow = zoomFitFor = zoom;
    return;
  }
  if (zoom === 1 && zoomNow === 1) return;
  if (!zoomListening) {
    zoomListening = true;
    window.addEventListener('resize', () => applyZoom(zoomWanted));
  }
  clearTimeout(zoomTimer);
  zoomTimer = setTimeout(() => void fitToWindow().catch(() => undefined), 120);
};

export const applyAppearance = (a: Appearance) => {
  if (typeof document === 'undefined') return;
  const { attrs, vars, zoom } = resolveAppearance(a, currentEnv());
  const root = document.documentElement;
  for (const [k, v] of Object.entries(attrs)) root.setAttribute(k, v);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  applyZoom(zoom);
};

export const saveAppearance = (a: Appearance) => {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(a));
    localStorage.setItem('pz_look_chosen', '1');
  } catch {
    // the session keeps it
  }
  applyAppearance(a);
  window.dispatchEvent(new CustomEvent<Appearance>(APPEARANCE_EVENT, { detail: a }));
};
