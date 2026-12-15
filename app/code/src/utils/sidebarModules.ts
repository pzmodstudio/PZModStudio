import type { ActiveTab } from '../types';
import type { UiMode } from './uiMode';
import type { ColumnView } from './workLayouts';
import { SIMPLE_TABS } from './uiMode';
import { ScreenLook, parseScreenLook } from './screenLook';

/** The player's own modules column: order and hidden per mode, icon and colour per module. */
export const SIDEBAR_MODULES_KEY = 'pz_sidebar_modules';

/** Every screen of the column, in the order Complete shows them (Home is the Hub). */
export const ALL_MODULES: ActiveTab[] = ['HOME', 'PROFILES', 'SAVES', 'MONITOR', 'MOD_LIST', 'WHATS_NEW', 'HEALTH', 'BROWSE', 'DOWNLOADS', 'MAPS', 'MERGER', 'DEVELOPER', 'SERVERS'];

export const defaultModules = (mode: UiMode): string[] =>
  mode === 'simple' ? SIMPLE_TABS.filter((id) => id !== 'SETTINGS') : [...ALL_MODULES];

export const MODULE_ICONS = ['House', 'Layers', 'Archive', 'Activity', 'ListOrdered', 'Newspaper', 'HeartPulse', 'Globe', 'Download', 'Map', 'GitCompare', 'Code2', 'Server', 'Gamepad2', 'Wrench', 'Package', 'Folder', 'Zap', 'Shield', 'Bookmark', 'Compass', 'Flame', 'Puzzle', 'Hammer', 'Bell', 'Skull', 'Tent', 'Crosshair', 'Car', 'Backpack'] as const;
export type ModuleIcon = (typeof MODULE_ICONS)[number];

/** Tints that keep the icon readable on the dark column; the screen in front keeps its green box. */
export const MODULE_COLORS = {
  red: { tile: 'bg-red-500/25', icon: 'text-red-300', swatch: 'bg-red-400' },
  amber: { tile: 'bg-amber-500/25', icon: 'text-amber-300', swatch: 'bg-amber-400' },
  lime: { tile: 'bg-lime-500/20', icon: 'text-lime-300', swatch: 'bg-lime-400' },
  teal: { tile: 'bg-teal-500/25', icon: 'text-teal-300', swatch: 'bg-teal-400' },
  sky: { tile: 'bg-sky-500/25', icon: 'text-sky-300', swatch: 'bg-sky-400' },
  violet: { tile: 'bg-violet-500/30', icon: 'text-violet-300', swatch: 'bg-violet-400' },
  pink: { tile: 'bg-pink-500/25', icon: 'text-pink-300', swatch: 'bg-pink-400' },
} as const;
export type ModuleColor = keyof typeof MODULE_COLORS;

export const TILE_SIZES = ['s', 'm', 'l'] as const;
export type TileSize = (typeof TILE_SIZES)[number];

export interface ModuleLook {
  icon?: ModuleIcon;
  color?: ModuleColor;
  /** Its own picture, a file in the app's tiles folder named after the module (`MOD_LIST.png`). */
  image?: string;
  /** When the picture was last replaced: the same name then shows the new one. */
  imageAt?: number;
  /** Grid: s 1x1, m 2x1, l 2x2. Banner: s low, m normal, l tall. Unset: the view's usual. */
  size?: TileSize;
  /** false: its count stays out of sight (a dot still says something is there). */
  badge?: false;
  /** The module's screen: its own background and panels. */
  screen?: ScreenLook;
}

export interface SidebarModules {
  order: Record<UiMode, string[]>;
  hidden: Record<UiMode, string[]>;
  looks: Record<string, ModuleLook>;
  /** How the open column draws its modules; folded it is always icons. */
  view: ColumnView;
  /** Squares per row in the grid. */
  cols: 2 | 3;
  /** Per work layout: the modules moved to the bar, in the bar's order (they leave the column). */
  bar: Record<string, string[]>;
}

export const DEFAULT_SIDEBAR_MODULES: SidebarModules = { order: { simple: [], advanced: [] }, hidden: { simple: [], advanced: [] }, looks: {}, view: 'list', cols: 2, bar: {} };

const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;
/** The picture's file name is the module's id and a picture extension; nothing else is read. */
export const isTileImage = (id: string, file: unknown): file is string =>
  typeof file === 'string' && /^[A-Z_]{1,32}$/.test(id) && file.startsWith(`${id}.`) && IMAGE_EXT.test(file) && file.length - id.length <= 5;

/** Where the picture lives, as shown to the player before and after a pick. */
export const tileImagePath = (folder: string, file: string): string => {
  const sep = folder.includes('\\') ? '\\' : '/';
  return `${folder.replace(/[\\/]+$/, '')}${sep}${file}`;
};

const hasLook = (l: ModuleLook): boolean => Boolean(l.icon || l.color || l.image || l.size || l.badge === false || l.screen);

const ids = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const LAYOUT_ID = /^(column|compact|own:d{1,4})$/;
const parseBar = (v: unknown): Record<string, string[]> => {
  const out: Record<string, string[]> = {};
  if (isObj(v)) for (const [k, list] of Object.entries(v)) if (LAYOUT_ID.test(k) && ids(list).length) out[k] = ids(list).filter((id) => ALL_MODULES.includes(id as ActiveTab));
  return Object.fromEntries(Object.entries(out).filter(([, l]) => l.length));
};

export const parseSidebarModules = (raw: string | null | undefined): SidebarModules => {
  let data: unknown;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  if (!isObj(data)) return DEFAULT_SIDEBAR_MODULES;
  const order = isObj(data.order) ? data.order : {};
  const hidden = isObj(data.hidden) ? data.hidden : {};
  const looks: Record<string, ModuleLook> = {};
  if (isObj(data.looks)) {
    for (const [id, l] of Object.entries(data.looks)) {
      if (!isObj(l)) continue;
      const look: ModuleLook = {};
      if ((MODULE_ICONS as readonly unknown[]).includes(l.icon)) look.icon = l.icon as ModuleIcon;
      if (typeof l.color === 'string' && l.color in MODULE_COLORS) look.color = l.color as ModuleColor;
      if (isTileImage(id, l.image)) {
        look.image = l.image;
        if (typeof l.imageAt === 'number' && Number.isFinite(l.imageAt)) look.imageAt = l.imageAt;
      }
      if ((TILE_SIZES as readonly unknown[]).includes(l.size)) look.size = l.size as TileSize;
      if (l.badge === false) look.badge = false;
      const screen = parseScreenLook(l.screen, id);
      if (screen) look.screen = screen;
      if (hasLook(look)) looks[id] = look;
    }
  }
  return {
    order: { simple: ids(order.simple), advanced: ids(order.advanced) },
    hidden: { simple: ids(hidden.simple), advanced: ids(hidden.advanced) },
    looks,
    view: data.view === 'grid' || data.view === 'banner' ? data.view : 'list',
    cols: data.cols === 3 ? 3 : 2,
    bar: parseBar(data.bar),
  };
};

/** The kept order with screens a newer app no longer has dropped and new ones where the default puts them. */
export const mergeOrder = (stored: string[], defaults: string[]): string[] => {
  const out = stored.filter((id) => defaults.includes(id));
  defaults.forEach((id, n) => {
    if (out.includes(id)) return;
    const before = defaults.slice(0, n).reverse().find((d) => out.includes(d));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, id);
  });
  return out;
};

export const modeOrder = (s: SidebarModules, mode: UiMode): string[] => mergeOrder(s.order[mode], defaultModules(mode));
export const isHidden = (s: SidebarModules, mode: UiMode, id: string): boolean => s.hidden[mode].includes(id);

const withHidden = (s: SidebarModules, mode: UiMode, id: string, hide: boolean): string[] => {
  const rest = s.hidden[mode].filter((h) => h !== id);
  return hide ? [...rest, id] : rest;
};

export const setHidden = (s: SidebarModules, mode: UiMode, id: string, hide: boolean): SidebarModules => ({
  ...s,
  hidden: { ...s.hidden, [mode]: withHidden(s, mode, id, hide) },
});

/** `id` dropped before or after `target`; it joins the target's part of the column (shown or More). */
export const moveModule = (s: SidebarModules, mode: UiMode, id: string, target: string, after: boolean): SidebarModules => {
  const full = modeOrder(s, mode);
  if (id === target || !full.includes(id) || !full.includes(target)) return s;
  const rest = full.filter((x) => x !== id);
  rest.splice(rest.indexOf(target) + (after ? 1 : 0), 0, id);
  return {
    ...s,
    order: { ...s.order, [mode]: rest },
    hidden: { ...s.hidden, [mode]: withHidden(s, mode, id, isHidden(s, mode, target)) },
  };
};

/** One step up (-1) or down (+1) among `section`, the modules shown beside it. */
export const stepModule = (s: SidebarModules, mode: UiMode, id: string, dir: -1 | 1, section: string[]): SidebarModules => {
  const at = section.indexOf(id);
  const next = section[at + dir];
  return at < 0 || !next ? s : moveModule(s, mode, id, next, dir > 0);
};

export const setLook = (s: SidebarModules, id: string, look: ModuleLook): SidebarModules => {
  const looks = { ...s.looks };
  const clean = Object.fromEntries(Object.entries(look).filter(([, v]) => v !== undefined)) as ModuleLook;
  if (hasLook(clean)) looks[id] = clean;
  else delete looks[id];
  return { ...s, looks };
};

export const isDefaultModules = (s: SidebarModules): boolean =>
  (['simple', 'advanced'] as const).every((m) => s.hidden[m].length === 0 && mergeOrder(s.order[m], defaultModules(m)).join() === defaultModules(m).join()) &&
  Object.keys(s.looks).length === 0 &&
  s.view === 'list' &&
  s.cols === 2 &&
  Object.keys(s.bar).length === 0;

export const setView = (s: SidebarModules, view: ColumnView, cols?: 2 | 3): SidebarModules => ({ ...s, view, cols: cols ?? s.cols });

/** The modules whose picture a reset leaves behind on disk. */
export const lookImages = (s: SidebarModules): string[] => Object.keys(s.looks).filter((id) => s.looks[id].image);
/** The modules whose screen picture a reset leaves behind on disk. */
export const screenImages = (s: SidebarModules): string[] => Object.keys(s.looks).filter((id) => s.looks[id].screen?.image);

/** The size a tile takes in a view; the grid starts small, the banner normal. */
export const tileSize = (look: ModuleLook, view: ColumnView): TileSize => look.size ?? (view === 'banner' ? 'm' : 's');

/**
 * Whether a module's tile size shows where it is: only the column's Grid and Banner views draw
 * tiles; in List, Icons only and the bar every module takes the same space, so the look panel
 * offers no size there (it says where the size shows instead).
 */
export const tileSizeShows = (view: ColumnView | 'icons', inBar = false): boolean => (view === 'grid' || view === 'banner') && !inBar;
