import { THEME_TEXT, contrastRatio } from './text';
import { type SoundKind, soundKindOf } from '../services/soundKinds';
import { HUB_DEVICES, type HubDevice } from './deviceFrames';

/**
 * PZ Kit Forge's UI kits as looks of the app (scripts/kits-sync.cjs puts them in public/kits/).
 * A kit look sits on Glass: the kit brings its colours, frame, fonts and icons; what it
 * does not draw keeps Glass's styling. The pure pieces live here (and are tested); the DOM side
 * is kitLoader.ts.
 */

/** The kits the app knows. A kept choice outside this list falls back to no kit. */
export const KNOWN_KITS = ['survival', 'lab', 'country', 'military', 'occult'] as const;
export type KitId = (typeof KNOWN_KITS)[number];
export const isKitId = (v: unknown): v is KitId => typeof v === 'string' && (KNOWN_KITS as readonly string[]).includes(v);

/** In the look picker a kit is `kit-<id>`, so it never clashes with the app's own "survival". */
export const KIT_LOOK_PREFIX = 'kit-';
export const kitLookId = (k: KitId) => `${KIT_LOOK_PREFIX}${k}`;
export const kitOfLookId = (id: string): KitId | null => {
  if (!id.startsWith(KIT_LOOK_PREFIX)) return null;
  const k = id.slice(KIT_LOOK_PREFIX.length);
  return isKitId(k) ? k : null;
};

export interface KitOption {
  label: string;
  tokens: Record<string, string>;
}
export interface KitTheme {
  key: KitId;
  name: string;
  cls: string;
  frame: string;
  colorScheme: 'dark' | 'light';
  accent: string;
  accentValue: string | null;
  recolour: { attr: string; default: string; options: Record<string, KitOption> } | null;
  nineSlice: { var: string; slice: string; width: string; outset: string; repeat: string; color: string | null } | null;
  frameBorder: string | null;
  bakedLayers: string[];
  icons: string[];
  states: string[];
  files: Record<string, number>;
  /** The app roles (theme/roles.css) the kit draws in its own kit.css (its roles.json); the rest the app draws. */
  roles: KitRole[];
  /** Its own picture behind everything, and a lighter one for "fewer effects" (file names in its folder). */
  backdrop: string | null;
  backdropLite: string | null;
  /** Its title font (a file in its folder), used for page titles and headings only. */
  font: string | null;
  /** Its interface sounds (sounds/<kind>.wav|ogg in its folder), under the player's own and over the Studio's. */
  sounds: Partial<Record<SoundKind, string>>;
  /** Its own Hub device frames (devices/<name>.svg|png in its folder): its kit.css draws those, the Studio's step aside. */
  devices: Partial<Record<HubDevice, string>>;
}

/** The most a kit's backdrop picture (PNG, WebP, JPEG or AVIF) and each of its sounds (WAV or OGG) may weigh. */
export const KIT_BACKDROP_MAX_BYTES = 3 * 1024 * 1024;
export const KIT_SOUND_MAX_BYTES = 300 * 1024;
/** The most one Hub device frame picture (devices/<name>.svg|png) may weigh. */
export const KIT_DEVICE_MAX_BYTES = 300 * 1024;

/**
 * The roles of theme/roles.css a kit can draw itself (the contract Forge draws for). A role the kit's
 * roles.json leaves out is drawn by the app's own kit mapping (theme/kits.css).
 */
export const KIT_ROLES = [
  'panel', 'card', 'card-flat', 'row', 'group-head', 'btn', 'btn-primary', 'btn-quiet', 'btn-danger', 'btn-icon', 'chip', 'input', 'select', 'seg', 'tab',
  'toggle', 'dialog', 'menu', 'menu-item', 'radial', 'toast', 'tooltip', 'side', 'nav-item', 'bar', 'top', 'page-title', 'heading', 'banner', 'scroll',
  'backdrop', 'font-display', 'devices', 'tag', 'badge', 'tile', 'empty', 'help', 'mode-switch', 'list-row', 'taskbar',
] as const;
export type KitRole = (typeof KIT_ROLES)[number];
const isKitRole = (v: unknown): v is KitRole => typeof v === 'string' && (KIT_ROLES as readonly string[]).includes(v);
const SAFE_FILE = (ext: string) => new RegExp(`^[a-z0-9-]+\\.(${ext})$`);
const fileOf = (v: unknown, ext: string): string | null => (typeof v === 'string' && SAFE_FILE(ext).test(v) ? v : null);
/** A file within its weight (its size from the manifest's `files`; kits-sync copies none heavier). */
const fileWithin = (v: unknown, ext: string, files: Record<string, number>, max: number): string | null => {
  const name = fileOf(v, ext);
  return name && !(files[name] > max) ? name : null;
};
const SOUND_FILE = /^sounds\/[a-z0-9-]+\.(wav|ogg)$/;
/** A kit's sounds: { kind: "sounds/click.wav" }, known kinds only, each within KIT_SOUND_MAX_BYTES. */
const soundsOf = (v: unknown, files: Record<string, number>): Partial<Record<SoundKind, string>> => {
  const out: Partial<Record<SoundKind, string>> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [kind, file] of Object.entries(v as Record<string, unknown>)) {
    const k = soundKindOf(kind);
    if (!k || typeof file !== 'string' || !SOUND_FILE.test(file)) continue;
    if (!(files[file] > KIT_SOUND_MAX_BYTES)) out[k] = file;
  }
  return out;
};

const DEVICE_FILE = /^devices\/[a-z0-9-]+\.(svg|png)$/;
/** A kit's Hub device frames: { tv: "devices/tv.svg" }, known device names only, each within KIT_DEVICE_MAX_BYTES. */
const devicesOf = (v: unknown, files: Record<string, number>): Partial<Record<HubDevice, string>> => {
  const out: Partial<Record<HubDevice, string>> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [name, file] of Object.entries(v as Record<string, unknown>)) {
    if (!(HUB_DEVICES as readonly string[]).includes(name) || typeof file !== 'string' || !DEVICE_FILE.test(file)) continue;
    if (!(files[file] > KIT_DEVICE_MAX_BYTES)) out[name as HubDevice] = file;
  }
  return out;
};

/** The device frames a kit draws: every one when its roles.json says "devices", else those it ships a picture of. */
export const kitDeviceNames = (t: Pick<KitTheme, 'roles' | 'devices'>): HubDevice[] =>
  t.roles.includes('devices') ? [...HUB_DEVICES] : HUB_DEVICES.filter((d) => t.devices[d]);

export interface KitManifest {
  forge: { commit: string | null; dirty: boolean | null; cli: boolean };
  themes: KitTheme[];
  totalBytes: number;
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const SAFE_ATTR = /^[a-z][a-z0-9-]*$/;
const SAFE_TOKEN = /^--[a-z0-9-]+$/;

/** The manifest as written by kits-sync, read defensively: a theme the app cannot use is left out. */
export const parseKitManifest = (raw: unknown): KitManifest => {
  const empty: KitManifest = { forge: { commit: null, dirty: null, cli: false }, themes: [], totalBytes: 0 };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
  const r = raw as Record<string, unknown>;
  const f = (r.forge && typeof r.forge === 'object' ? r.forge : {}) as Record<string, unknown>;
  const themes: KitTheme[] = [];
  for (const t of Array.isArray(r.themes) ? r.themes : []) {
    if (!t || typeof t !== 'object') continue;
    const o = t as Record<string, unknown>;
    if (!isKitId(o.key) || themes.some((x) => x.key === o.key)) continue;
    const accent = str(o.accent);
    if (!accent || !SAFE_TOKEN.test(accent)) continue;
    let recolour: KitTheme['recolour'] = null;
    const rc = o.recolour as Record<string, unknown> | null | undefined;
    if (rc && typeof rc === 'object' && str(rc.attr) && SAFE_ATTR.test(rc.attr as string) && rc.attr !== 'kit' && rc.options && typeof rc.options === 'object') {
      const options: Record<string, KitOption> = {};
      for (const [name, opt] of Object.entries(rc.options as Record<string, unknown>)) {
        if (!SAFE_ATTR.test(name) || !opt || typeof opt !== 'object') continue;
        const tokens: Record<string, string> = {};
        for (const [k, v] of Object.entries(((opt as Record<string, unknown>).tokens ?? {}) as Record<string, unknown>)) if (SAFE_TOKEN.test(k) && typeof v === 'string') tokens[k] = v;
        options[name] = { label: str((opt as Record<string, unknown>).label) ?? name, tokens };
      }
      const names = Object.keys(options);
      if (names.length) recolour = { attr: rc.attr as string, default: names.includes(str(rc.default) ?? '') ? (rc.default as string) : names[0], options };
    }
    const ns = o.nineSlice as Record<string, unknown> | null | undefined;
    const nineSlice =
      ns && typeof ns === 'object' && str(ns.var) && SAFE_TOKEN.test(ns.var as string) && /^[\d.]+( fill)?$/.test(str(ns.slice) ?? '')
        ? { var: ns.var as string, slice: ns.slice as string, width: str(ns.width) ?? '16px', outset: str(ns.outset) ?? '0', repeat: str(ns.repeat) ?? 'round', color: str(ns.color) }
        : null;
    const files: Record<string, number> = {};
    for (const [k, v] of Object.entries((o.files ?? {}) as Record<string, unknown>)) if (typeof v === 'number') files[k] = v;
    themes.push({
      key: o.key,
      name: str(o.name) ?? o.key,
      cls: str(o.cls) ?? '',
      frame: str(o.frame) ?? '',
      colorScheme: o.colorScheme === 'light' ? 'light' : 'dark',
      accent,
      accentValue: str(o.accentValue),
      recolour,
      nineSlice,
      frameBorder: str(o.frameBorder) && /^[a-z0-9-]+\.js$/.test(o.frameBorder as string) ? (o.frameBorder as string) : null,
      bakedLayers: strs(o.bakedLayers).filter((x) => SAFE_TOKEN.test(x)),
      icons: strs(o.icons).filter((x) => SAFE_ATTR.test(x)),
      states: strs(o.states).filter((x) => SAFE_ATTR.test(x)),
      files,
      roles: [...new Set(strs(o.roles).filter(isKitRole))],
      backdrop: fileWithin(o.backdrop, 'webp|jpe?g|png|avif', files, KIT_BACKDROP_MAX_BYTES),
      backdropLite: fileWithin(o.backdropLite, 'webp|jpe?g|png|avif', files, KIT_BACKDROP_MAX_BYTES),
      font: fileOf(o.font, 'woff2|woff|ttf|otf'),
      sounds: soundsOf(o.sounds, files),
      devices: devicesOf(o.devices, files),
    });
  }
  // Keep the app's order, whatever order the manifest lists them in.
  themes.sort((a, b) => KNOWN_KITS.indexOf(a.key) - KNOWN_KITS.indexOf(b.key));
  return {
    forge: { commit: str(f.commit), dirty: typeof f.dirty === 'boolean' ? f.dirty : null, cli: f.cli === true },
    themes,
    totalBytes: typeof r.totalBytes === 'number' ? r.totalBytes : 0,
  };
};

/** The recolour option in use: the kept one when the kit has it, else the kit's default. */
export const kitOption = (t: KitTheme, wanted: string | undefined): string | null => {
  if (!t.recolour) return null;
  return wanted && t.recolour.options[wanted] ? wanted : t.recolour.default;
};

// ---- OKLCH -> sRGB (CSS Color 4), enough to place the kit's accent and check contrast ----
export type Oklch = [number, number, number];

/** `oklch(.452 .077 54)` / `oklch(45.2% 0.077 54deg)`; anything else is null. */
export const parseOklch = (v: string | null | undefined): Oklch | null => {
  const m = /^\s*oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*[\d.%]+\s*)?\)\s*$/i.exec(v ?? '');
  if (!m) return null;
  const l = parseFloat(m[1]) / (m[2] ? 100 : 1);
  const c = parseFloat(m[3]);
  const h = parseFloat(m[4]);
  return [l, c, h].every(Number.isFinite) ? [l, c, h] : null;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const toSrgb = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);

/** OKLCH as #rrggbb (out-of-gamut channels clipped). */
export const oklchToHex = ([L, C, H]: Oklch): string => {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return '#' + rgb.map((x) => Math.round(clamp01(toSrgb(x)) * 255).toString(16).padStart(2, '0')).join('');
};

const rgbA = (hex: string, alpha: number) => `rgb(${parseInt(hex.slice(1, 3), 16)} ${parseInt(hex.slice(3, 5), 16)} ${parseInt(hex.slice(5, 7), 16)} / ${alpha})`;

/** Ink for text on a kit's material: whichever of these reads best on every stop. */
const INKS = ['#fff8ec', '#1a1208'];
const worst = (ink: string, stops: string[]) => Math.min(...stops.map((s) => contrastRatio(ink, s)));

/** The text the app keeps on kit panels (Classic's ramp: a kit never takes Glass's warm tone): body and the quietest label text. */
export const KIT_TEXT_CHECK = { body: THEME_TEXT.classic.ramp[0], quiet: THEME_TEXT.classic.ramp[3] } as const;
export const KIT_MIN_CONTRAST = 4.5;

/** The kit's accent for this option, as OKLCH. */
export const kitAccent = (t: KitTheme, option: string | null): Oklch => {
  const v = (option && t.recolour?.options[option]?.tokens[t.accent]) || t.accentValue;
  return parseOklch(v) ?? [0.45, 0.06, 60];
};

/**
 * What the app's styling reads from a kit (set on <html> by the loader): its surfaces, lines,
 * headings and button material, all derived from the kit's accent so a recolour moves them too.
 * Surfaces stay dark (the app's text is light); the button ink is chosen and the material nudged
 * until it reads at AA. Everything here is a plain colour, so the contrast test checks exactly this.
 */
export const kitPalette = (t: KitTheme, option: string | null) => {
  const [L, C, H] = kitAccent(t, option);
  const c = (max: number) => Math.min(C, max);
  const surface = oklchToHex([0.19, c(0.045), H]);
  const surface2 = oklchToHex([0.23, c(0.05), H]);
  const deep = oklchToHex([0.14, c(0.04), H]);
  const head = oklchToHex([0.88, c(0.09), H]);
  const accentHi = oklchToHex([0.8, c(0.13), H]);
  const lineHex = oklchToHex([0.85, c(0.08), H]);
  // The button: the accent's own material, top a little lighter.
  let lo = Math.min(0.82, Math.max(0.3, L));
  let ink = INKS[0];
  let stops: string[] = [];
  for (let i = 0; i < 40; i++) {
    stops = [oklchToHex([Math.min(0.95, lo + 0.09), C, H]), oklchToHex([lo, C, H])];
    ink = worst(INKS[0], stops) >= worst(INKS[1], stops) ? INKS[0] : INKS[1];
    if (worst(ink, stops) >= KIT_MIN_CONTRAST + 0.1) break;
    lo += ink === INKS[0] ? -0.01 : 0.01;
  }
  return {
    surface,
    surface2,
    deep,
    head,
    accentHi,
    accent: oklchToHex([L, C, H]),
    btnTop: stops[0],
    btnBot: stops[1],
    btnHi: oklchToHex([Math.min(0.97, lo + 0.14), C, H]),
    btnEdge: oklchToHex([Math.max(0.12, lo - 0.18), c(0.06), H]),
    btnText: ink,
    line: rgbA(lineHex, 0.22),
    lineSoft: rgbA(lineHex, 0.12),
  };
};

/** The tokens of the app's look that point at the kit's own art (what is not a plain colour). */
const TEXTURE: Partial<Record<KitId, string>> = {
  survival: '--bk-sv-canvas',
  lab: '--bk-lb-screen',
  military: '--bk-ml-canvas',
  occult: '--bk-oc-vellum',
};

/** Everything the loader puts on <html> as inline variables for this kit and option. */
export const kitVars = (t: KitTheme, option: string | null): Record<string, string> => {
  const p = kitPalette(t, option);
  const tex = TEXTURE[t.key];
  return {
    '--kit-surface': p.surface,
    '--kit-surface-2': p.surface2,
    '--kit-deep': p.deep,
    '--kit-head': p.head,
    '--kit-accent': p.accent,
    '--kit-accent-hi': p.accentHi,
    '--kit-line': p.line,
    '--kit-line-soft': p.lineSoft,
    '--kit-btn-top': p.btnTop,
    '--kit-btn-bot': p.btnBot,
    '--kit-btn-hi': p.btnHi,
    '--kit-btn-edge': p.btnEdge,
    '--kit-btn-text': p.btnText,
    '--kit-texture': tex && t.bakedLayers.includes(tex) ? `var(${tex})` : 'linear-gradient(transparent, transparent)',
    // A light kit's own page is cream; under the app's light text the backdrop stays dark.
    '--kit-backdrop':
      t.colorScheme === 'light'
        ? `radial-gradient(ellipse 900px 600px at 80% -10%, ${rgbA(p.accent, 0.45)} 0%, transparent 60%), ${p.deep}`
        : `var(--page-bg, ${p.deep})`,
    '--kit-frame-slice': t.nineSlice?.slice ?? '24',
    // The frame's own width, so it is drawn at the size it was made for (corners and ornaments read).
    '--kit-frame-width': /^\d+(\.\d+)?px$/.test(t.nineSlice?.width ?? '') ? (t.nineSlice as { width: string }).width : '12px',
    '--kit-frame-repeat': t.nineSlice?.repeat ?? 'round',
    '--kit-frame-color': t.nineSlice?.color ?? p.btnEdge,
  };
};
export const KIT_VAR_KEYS = Object.keys(
  kitVars({ key: 'survival', name: '', cls: '', frame: '', colorScheme: 'dark', accent: '--a', accentValue: null, recolour: null, nineSlice: null, frameBorder: null, bakedLayers: [], icons: [], states: [], files: {}, roles: [], backdrop: null, backdropLite: null, font: null, sounds: {}, devices: {} }, null),
).concat(['--kit-frame']);

/**
 * Can this webview draw the kits? They need OKLCH with relative colours (every shade is derived
 * from a token), @property and container queries. WebKitGTK on older Linux lacks some of them:
 * there the kit looks are hidden rather than drawn wrong.
 */
export const kitsSupported = (css: { supports?: (p: string, v?: string) => boolean; registerProperty?: unknown } | undefined = typeof CSS === 'undefined' ? undefined : CSS): boolean => {
  if (!css || typeof css.supports !== 'function') return false;
  try {
    return (
      css.supports('color', 'oklch(0.5 0.1 40)') &&
      css.supports('color', 'oklch(from red calc(l + 0.1) c h)') &&
      css.supports('container-type', 'size') &&
      typeof css.registerProperty === 'function'
    );
  } catch {
    return false;
  }
};

/** Studio screen -> Forge icon name (the sprite's `<kit>-icon-<name>`). */
export const TAB_KIT_ICON: Record<string, string> = {
  HOME: 'hub',
  MOD_LIST: 'modlist',
  HEALTH: 'diagnosis',
  BROWSE: 'explore',
  DOWNLOADS: 'downloads',
  SERVERS: 'servers',
  PROFILES: 'profiles',
  SAVES: 'saves',
  WHATS_NEW: 'news',
  MAPS: 'maps',
  MERGER: 'merger',
  MONITOR: 'monitor',
  DEVELOPER: 'developer',
  SETTINGS: 'settings',
};

/** The sprite id of a kit's icon, or null when the kit does not draw it. */
export const kitIconId = (t: Pick<KitTheme, 'key' | 'icons'> | null, name: string | undefined): string | null =>
  t && name && t.icons.includes(name) ? `${t.key}-icon-${name}` : null;
