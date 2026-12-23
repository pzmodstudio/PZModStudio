import type { Canvas } from './hubDrag';
import { CARD_SIZES, CardSize, FRAMES, FrameId, HubLevel, WIDGETS, WidgetDef, widgetDef } from './hubWidgets';
import { TextLook, hasTextLook, parseTextLook, withoutText } from './cardLook';

/** How the Hub is laid out on this PC, per level (Developer shares Complete's board). */
export const HUB_LAYOUT_KEY = 'pz_hub_layout';

export interface CardLook extends TextLook {
  /** Picked by the player; missing = as the theme. */
  frame?: FrameId;
  /** 0.15-1; missing = as the theme. */
  alpha?: number;
}

export interface BoardLayout {
  frozen?: boolean;
  canvas?: Canvas;
  narrow?: Canvas;
  order: string[];
  /** Cards on by default that the player took away. */
  hidden: string[];
  /** Cards off by default that the player added. */
  shown: string[];
  sizes: Record<string, CardSize>;
  looks: Record<string, CardLook>;
}

export type BoardKey = 'simple' | 'full';
export type HubLayouts = Record<BoardKey, BoardLayout>;

export const boardOf = (level: HubLevel): BoardKey => (level === 'simple' ? 'simple' : 'full');

const emptyBoard = (): BoardLayout => ({ order: [], hidden: [], shown: [], sizes: {}, looks: {} });
export const DEFAULT_LAYOUTS = (): HubLayouts => ({ simple: emptyBoard(), full: emptyBoard() });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const known = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && !!widgetDef(x)))] : []);

const parseLook = (v: unknown): CardLook | null => {
  if (!isObj(v)) return null;
  const look: CardLook = {};
  if (typeof v.frame === 'string' && (FRAMES as string[]).includes(v.frame)) look.frame = v.frame as FrameId;
  if (typeof v.alpha === 'number' && Number.isFinite(v.alpha)) look.alpha = Math.min(1, Math.max(0.15, v.alpha));
  Object.assign(look, parseTextLook(v));
  return look.frame !== undefined || look.alpha !== undefined || hasTextLook(look) ? look : null;
};

const readCanvas = (v: unknown): Canvas | undefined => {
  if (!isObj(v) || typeof v.width !== 'number' || !(v.width > 0 && v.width <= 10000) || !isObj(v.boxes)) return;
  const boxes: Canvas['boxes'] = {};
  for (const [id, r] of Object.entries(v.boxes)) {
    if (!widgetDef(id) || !isObj(r)) continue;
    const { left, top, width, height } = r;
    if (typeof left === 'number' && left >= 0 && typeof top === 'number' && top >= 0 && top <= 100000 &&
      typeof width === 'number' && width > 0 && left + width <= v.width + 1 &&
      typeof height === 'number' && height >= 120 && height <= 10000) boxes[id] = { left, top, width, height };
  }
  return { width: v.width, boxes };
};

const parseBoard = (v: unknown): BoardLayout => {
  if (!isObj(v)) return emptyBoard();
  const sizes: Record<string, CardSize> = {};
  if (isObj(v.sizes)) for (const [id, s] of Object.entries(v.sizes)) if (widgetDef(id) && CARD_SIZES.includes(s as CardSize)) sizes[id] = s as CardSize;
  const looks: Record<string, CardLook> = {};
  if (isObj(v.looks)) for (const [id, l] of Object.entries(v.looks)) {
    const look = widgetDef(id) ? parseLook(l) : null;
    if (look) looks[id] = look;
  }
  return { ...(v.frozen === true ? { frozen: true } : {}), canvas: readCanvas(v.canvas), narrow: readCanvas(v.narrow), order: known(v.order), hidden: known(v.hidden), shown: known(v.shown), sizes, looks };
};

/** A kept value, whatever it holds: unknown cards and broken fields are dropped. */
export const parseHubLayouts = (raw: string | null | undefined): HubLayouts => {
  let data: unknown = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  if (!isObj(data)) return DEFAULT_LAYOUTS();
  return { simple: parseBoard(data.simple), full: parseBoard(data.full) };
};

export const readHubLayouts = (storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage): HubLayouts => {
  try {
    return parseHubLayouts(storage?.getItem(HUB_LAYOUT_KEY));
  } catch {
    return DEFAULT_LAYOUTS();
  }
};

export const saveHubLayouts = (layouts: HubLayouts, storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage) => {
  try {
    storage?.setItem(HUB_LAYOUT_KEY, JSON.stringify(layouts));
  } catch {
    // the session keeps it
  }
};

const defsFor = (level: HubLevel): WidgetDef[] => WIDGETS.filter((w) => w.levels.includes(level));

/** Every card this level can have, in the player's order (new ones where the default puts them). */
export const fullOrder = (b: BoardLayout, level: HubLevel): string[] => {
  const defaults = defsFor(level).map((w) => w.id as string);
  const out = b.order.filter((id) => defaults.includes(id));
  defaults.forEach((id, n) => {
    if (out.includes(id)) return;
    const before = defaults.slice(0, n).reverse().find((d) => out.includes(d));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, id);
  });
  return out;
};

export const isOn = (b: BoardLayout, level: HubLevel, id: string): boolean => {
  const def = widgetDef(id);
  if (!def || !def.levels.includes(level)) return false;
  if (b.hidden.includes(id)) return false;
  return def.on.includes(level) || b.shown.includes(id);
};

export interface PlacedCard {
  id: string;
  size: CardSize;
  look: CardLook;
}

/** The cards on the board now, in order, with their size and look. */
export const placedCards = (b: BoardLayout, level: HubLevel): PlacedCard[] =>
  fullOrder(b, level)
    .filter((id) => isOn(b, level, id))
    .map((id) => ({ id, size: b.sizes[id] ?? widgetDef(id)!.size[boardOf(level)], look: b.looks[id] ?? {} }));

/** Cards the player can add back (or add for the first time). */
export const addableCards = (b: BoardLayout, level: HubLevel): string[] => fullOrder(b, level).filter((id) => !isOn(b, level, id));

export const showCard = (b: BoardLayout, level: HubLevel, id: string, on: boolean): BoardLayout => {
  const def = widgetDef(id);
  if (!def) return b;
  const byDefault = def.on.includes(level);
  const hidden = b.hidden.filter((h) => h !== id);
  const shown = b.shown.filter((s) => s !== id);
  if (on && !byDefault) shown.push(id);
  if (!on && byDefault) hidden.push(id);
  // An added card goes last, where the player sees it appear.
  const order = on ? [...fullOrder(b, level).filter((x) => x !== id), id] : b.order;
  return { ...b, hidden, shown, order };
};

/** `id` put before or after `target`. */
export const moveCard = (b: BoardLayout, level: HubLevel, id: string, target: string, after: boolean): BoardLayout => {
  const full = fullOrder(b, level);
  if (id === target || !full.includes(id) || !full.includes(target)) return b;
  const rest = full.filter((x) => x !== id);
  rest.splice(rest.indexOf(target) + (after ? 1 : 0), 0, id);
  return { ...b, order: rest };
};

/** One step earlier (-1) or later (+1) among the cards on the board. */
export const stepCard = (b: BoardLayout, level: HubLevel, id: string, dir: -1 | 1): BoardLayout => {
  const on = placedCards(b, level).map((c) => c.id);
  const at = on.indexOf(id);
  const next = on[at + dir];
  return at < 0 || !next ? b : moveCard(b, level, id, next, dir > 0);
};

export const setCardSize = (b: BoardLayout, id: string, size: CardSize): BoardLayout => ({ ...b, sizes: { ...b.sizes, [id]: size } });

export const setCardLook = (b: BoardLayout, id: string, look: CardLook): BoardLayout => {
  const looks = { ...b.looks };
  const clean = parseLook(look);
  if (clean) looks[id] = clean;
  else delete looks[id];
  return { ...b, looks };
};

/** "As the theme": the card's frame and transparency go back to the theme's. */
export const resetCardLook = (b: BoardLayout, id: string): BoardLayout => {
  const { frame: _f, alpha: _a, ...text } = b.looks[id] ?? {};
  return setCardLook(b, id, text);
};

export const resetCardText = (b: BoardLayout, id: string): BoardLayout => setCardLook(b, id, withoutText(b.looks[id] ?? {}));
