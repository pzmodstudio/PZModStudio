import { TextLook, TextTheme, defaultText, parseText, resolveText } from './text';
import { KNOWN_KITS, KitId, isKitId, kitLookId, kitOfLookId } from './kits';
import { applyKit } from './kitLoader';
import { KindStyles, LookFamily, parseTextKindsByLook, resolveKinds } from './textKinds';
import { applyTextKindsCss, loadedFontUrls } from './textFonts';

/**
 * How the app looks on this PC: a theme (a set of tokens on <html data-theme>), the background
 * the player chose, and how see-through the panels are. Kept with the other screen preferences.
 */
export type ThemeId = 'classic' | 'survival';
export const THEMES: ThemeId[] = ['classic', 'survival'];

/**
 * Glass's colours (Glass is the theme id 'survival'): Classic's by default, or the warm survival
 * palette it first had. Classic itself and a kit (which brings its own colours) ignore it.
 */
export type GlassTone = 'classic' | 'warm';
export const GLASS_TONES: GlassTone[] = ['classic', 'warm'];

export interface Appearance {
  theme: ThemeId;
  classicLayers: boolean;
  /** Glass's colours; kept when another look is chosen, so coming back to Glass finds them. */
  glassTone: GlassTone;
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
  /** Each kind of text as the player set it, per look ('classic', 'survival', 'kit-<id>'); textKinds.ts. */
  textKinds: Record<string, KindStyles>;
  /** A PZ Kit Forge kit drawn over Glass ('' = none); see theme/kits.ts. */
  kit: KitId | '';
  /** Each kit's recolour option the player chose (wood, reagent, paint, camo, sigil). */
  kitOptions: Partial<Record<KitId, string>>;
  /** Which defaults this look has seen: an older look still at the old 100 % text takes the new size. */
  defaultsV: number;
}

export const DEFAULTS_V = 2;
const OLD_TEXT_SIZE = 100;

export const APPEARANCE_KEY = 'pz_appearance';
export const APPEARANCE_EVENT = 'pzms-appearance-changed';

export const defaultAppearance = (theme: ThemeId): Appearance => ({
  theme,
  classicLayers: false,
  glassTone: 'classic',
  bgImage: false,
  bgStamp: 0,
  bgBlur: 18,
  bgDim: 35,
  paperAs: 'paper',
  glassClear: 40,
  paperClear: 20,
  reduceEffects: false,
  text: defaultText(),
  textKinds: {},
  kit: '',
  kitOptions: {},
  defaultsV: DEFAULTS_V,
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
    classicLayers: v.classicLayers === true || (v.classicLayers === undefined && v.theme === 'classic' && v.bgImage === true),
    glassTone: v.glassTone === 'warm' ? 'warm' : 'classic',
    bgImage: v.bgImage === true,
    bgStamp: clamp(v.bgStamp, 0, Number.MAX_SAFE_INTEGER, 0),
    bgBlur: clamp(v.bgBlur, 0, 40, base.bgBlur),
    bgDim: clamp(v.bgDim, 0, 90, base.bgDim),
    paperAs: v.paperAs === 'glass' ? 'glass' : 'paper',
    glassClear: clamp(v.glassClear, 0, 100, base.glassClear),
    paperClear: clamp(v.paperClear, 0, 100, base.paperClear),
    reduceEffects: v.reduceEffects === true,
    text: liftText(parseText(v.text), v.defaultsV, base.text.size),
    textKinds: parseTextKindsByLook(v.textKinds),
    kit: isKitId(v.kit) ? v.kit : '',
    kitOptions: parseKitOptions(v.kitOptions),
    defaultsV: DEFAULTS_V,
  };
};

const liftText = (t: TextLook, seen: unknown, size: number): TextLook => (seen !== DEFAULTS_V && t.size === OLD_TEXT_SIZE ? { ...t, size } : t);

const parseKitOptions = (raw: unknown): Partial<Record<KitId, string>> => {
  const out: Partial<Record<KitId, string>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const k of KNOWN_KITS) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === 'string' && /^[a-z][a-z0-9-]*$/.test(v)) out[k] = v;
  }
  return out;
};

/** The kit drawn now: only over Glass (Classic and the tour's Glass never carry one). */
export const activeKit = (a: Appearance): KitId | '' => (a.theme === 'survival' ? a.kit : '');

/** The look the picker shows as chosen: 'classic', 'survival' or 'kit-<id>'. */
export const lookIdOf = (a: Appearance): string => {
  const k = activeKit(a);
  return k ? kitLookId(k) : a.theme;
};

/** Picking a look: a kit goes over Glass; Classic or Glass take the kit off. */
export const pickLook = (a: Appearance, lookId: string): Appearance => {
  const kit = kitOfLookId(lookId);
  if (kit) return { ...a, theme: 'survival', kit };
  return THEMES.includes(lookId as ThemeId) ? { ...a, theme: lookId as ThemeId, kit: '' } : a;
};

/** The tone drawn now: warm only on Glass without a kit. */
export const activeGlassTone = (a: Appearance): GlassTone => (a.theme === 'survival' && !activeKit(a) && a.glassTone === 'warm' ? 'warm' : 'classic');

/** The text ramp the look reads on: Classic's, unless Glass is warm. */
export const textThemeOf = (a: Appearance): TextTheme => (activeGlassTone(a) === 'warm' ? 'survival' : 'classic');

/** Whose shapes the text has by default: Classic's, or Glass's (a kit is drawn over Glass). */
export const lookFamilyOf = (a: Appearance): LookFamily => (a.theme === 'survival' ? 'glass' : 'classic');

/** The text kinds of the look on screen now. */
export const kindsOfLook = (a: Appearance): KindStyles => a.textKinds[lookIdOf(a)] ?? {};

/** The look on screen now with its text kinds replaced (an empty set removes the entry). */
export const withLookKinds = (a: Appearance, kinds: KindStyles): Appearance => {
  const id = lookIdOf(a);
  const next = { ...a.textKinds };
  if (Object.keys(kinds).length) next[id] = kinds;
  else delete next[id];
  return { ...a, textKinds: next };
};

/** Picking Glass's colours shows Glass with them (a kit comes off, as picking Glass does). */
export const pickGlassTone = (a: Appearance, tone: GlassTone): Appearance => ({ ...pickLook(a, 'survival'), glassTone: tone });

/** Every PC starts in Classic for now; Glass is offered, not imposed. */
export const DEFAULT_THEME: ThemeId = 'classic';

export interface Env {
  reducedTransparency: boolean;
}

export interface Applied {
  attrs: { 'data-theme': ThemeId; 'data-glass-tone': GlassTone; 'data-paper': 'paper' | 'glass'; 'data-effects': 'full' | 'reduced'; 'data-contrast': 'normal' | 'high'; 'data-text-weight': 'normal' | 'bold' };
  vars: Record<string, string>;
  /** The least darkness these panels allow, in percent. */
  dimFloor: number;
  /** The rules of the text kinds the player changed ('' when none). */
  textCss: string;
  /** Font files those rules use (media folder names). */
  fontFiles: string[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What goes on <html>: attributes and CSS variables. The darkness behind the panels never drops
 * below what keeps light text readable: lower when the panels are dense, higher when they are
 * clear or the background is sharp (effects reduced).
 */
export const resolveAppearance = (a: Appearance, env: Env, fontUrls: Record<string, string> = {}): Applied => {
  const reduced = a.reduceEffects || env.reducedTransparency;
  const high = a.text.contrast === 'high';
  const tone = activeGlassTone(a);
  const text = resolveText(textThemeOf(a), a.text);
  const kinds = resolveKinds(kindsOfLook(a), fontUrls);
  let glass = 0.85 - (a.glassClear / 100) * 0.35;
  // Paper stays dense enough for its dark ink (theme/paperInk.test.ts): never under 0.85.
  let paper = 0.96 - (a.paperClear / 100) * 0.11;
  if (env.reducedTransparency) {
    glass = Math.max(glass, 0.85);
    paper = Math.max(paper, 0.94);
  }
  if (high) {
    glass = Math.max(glass, 0.82);
    paper = Math.max(paper, 0.97);
  }
  const card = Math.min(0.95, Math.max(high ? 0.92 : 0.78, glass + 0.38));
  const minDim = 0.2 + Math.max(0, 0.6 - glass) + (reduced ? 0.15 : 0) + (high ? 0.2 : 0);
  const dim = Math.min(0.9, Math.max(minDim, a.bgDim / 100));
  return {
    dimFloor: Math.round(minDim * 100),
    textCss: kinds.css,
    fontFiles: kinds.fontFiles,
    attrs: { 'data-theme': a.theme, 'data-glass-tone': tone, 'data-paper': a.paperAs, 'data-effects': reduced ? 'reduced' : 'full', ...text.attrs },
    vars: {
      '--pz-glass-a': String(round2(glass)),
      '--pz-paper-a': String(round2(paper)),
      '--pz-card-a': String(round2(card)),
      '--pz-bg-dim': String(round2(dim)),
      '--pz-bg-blur': `${reduced ? 0 : a.bgBlur}px`,
      ...text.vars,
      ...kinds.vars,
    },
  };
};

export const layersEnabled = (a: Appearance) => a.theme === 'survival' || a.classicLayers;

export const customizeLayers = (a: Appearance, patch: Partial<Appearance>): Appearance => ({
  ...a, ...patch, classicLayers: a.theme === 'classic' || a.classicLayers,
});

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

export const applyAppearance = (a: Appearance) => {
  if (typeof document === 'undefined') return;
  const { attrs, vars, textCss, fontFiles } = resolveAppearance(a, currentEnv(), loadedFontUrls());
  const root = document.documentElement;
  root.toggleAttribute('data-classic-layers', a.theme === 'classic' && layersEnabled(a));
  for (const [k, v] of Object.entries(attrs)) root.setAttribute(k, v);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  applyTextKindsCss(textCss, fontFiles, () => applyAppearance(a));
  const kit = activeKit(a);
  void applyKit(kit, kit ? a.kitOptions[kit] : undefined);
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
