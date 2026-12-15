/**
 * The radial right-click menu's rules, apart from drawing: eight fixed directions with the same
 * meaning on every screen, picking by angle, keeping the ring inside the window, the keys.
 */

export type Slot = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
/** Clockwise from the top; keys 1-8 follow this order. */
export const SLOTS: Slot[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** SW holds "More…" on the first ring (and "All…" on the second) when anything is left over. */
export const MORE_SLOT: Slot = 'SW';
export const DEAD_ZONE = 24;

/** Degrees clockwise from the top. */
export const slotAngle = (s: Slot) => SLOTS.indexOf(s) * 45;

/** The direction of a point from the centre (screen y grows downward); null inside the dead zone. */
export const angleToSlot = (dx: number, dy: number, dead = DEAD_ZONE): Slot | null => {
  if (Math.hypot(dx, dy) < dead) return null;
  const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  return SLOTS[Math.round(deg / 45) % 8];
};

export interface RadialLayout<T> {
  slots: Partial<Record<Slot, T>>;
  /** What did not fit: behind "More…" on the first ring, behind "All…" (the list) on the second. */
  more: T[];
}

/** One ring holds eight. */
export const RING_SIZE = 8;

/**
 * Where an item without a slot of its own goes, first free one first: the four straight
 * directions (the easiest to hit), then the diagonals, the remove corner (SE) last. Stable: the
 * same menu always lands the same way, so a direction can still be learnt.
 */
export const FILL_ORDER: Slot[] = ['N', 'E', 'S', 'W', 'NE', 'NW', 'SW', 'SE'];
/** Something that removes, without a slot: the remove corner first; never N, the default flick. */
export const DANGER_FILL: Slot[] = ['SE', 'SW', 'NW', 'NE', 'E', 'W', 'S'];

/** `pinned`: its slot before every other item's (Help, always NW on the first ring). */
type Placeable = { slot?: Slot; danger?: boolean; pinned?: boolean };

/** Fills the free slots of `order` with `items` in list order, dangerous ones first (they have fewer places). */
const fill = <T extends Placeable>(slots: Partial<Record<Slot, T>>, items: T[], order: Slot[]): T[] => {
  const left: T[] = [];
  const ranked = [...items.filter((i) => i.danger), ...items.filter((i) => !i.danger)];
  const placed = new Set<T>();
  for (const it of ranked) {
    const s = (it.danger ? DANGER_FILL : order).find((x) => order.includes(x) && !slots[x]);
    if (s) {
      slots[s] = it;
      placed.add(it);
    }
  }
  for (const it of items) if (!placed.has(it)) left.push(it);
  return left;
};

/** The slots asked for, pinned ones first, then first come first served: a taken slot, SW (More's, when kept) or danger at N go to `more`. */
const fixed = <T extends Placeable>(items: T[], keepMore: boolean): RadialLayout<T> => {
  const slots: Partial<Record<Slot, T>> = {};
  const more: T[] = [];
  for (const it of items) if (it.pinned && it.slot && !slots[it.slot]) slots[it.slot] = it;
  for (const it of items) {
    if (it.pinned && it.slot && slots[it.slot] === it) continue;
    const s = it.slot;
    if (!s || (keepMore && s === MORE_SLOT) || slots[s] || (it.danger && s === 'N')) more.push(it);
    else slots[s] = it;
  }
  return { slots, more };
};

/**
 * The first ring.
 * - Eight actions or fewer: all on the ring, no "More…". Each item keeps the slot it asks for;
 *   the others fill the free slots in FILL_ORDER (danger in DANGER_FILL).
 * - More than eight: the fixed slots as designed, then every free slot is filled from what is
 *   left, in list order (a menu lists its most used first), so no slot stays empty while "More…"
 *   holds something. Danger first (it has fewer places), never on N. The remove corner (SE) takes
 *   something harmless only in a menu with nothing that removes.
 * Stable: the same menu always lands the same way, so a direction can be learnt.
 */
export const layoutRadial = <T extends Placeable>(items: T[]): RadialLayout<T> => {
  if (items.length <= RING_SIZE) {
    const r = fixed(items, false);
    const left = fill(r.slots, r.more, FILL_ORDER);
    if (left.length === 0) return { slots: r.slots, more: [] };
  }
  const r = fixed(items, true);
  const removes = items.some((i) => i.danger);
  const ring = FILL_ORDER.filter((s) => s !== MORE_SLOT && !(removes && s === 'SE'));
  return { slots: r.slots, more: fillRing(r.slots, r.more, ring) };
};

/** Like `fill`, but a dangerous item may also take SE when `order` leaves it out (kept for it). */
const fillRing = <T extends Placeable>(slots: Partial<Record<Slot, T>>, items: T[], order: Slot[]): T[] => {
  const placed = new Set<T>();
  for (const it of items.filter((i) => i.danger)) {
    const s = DANGER_FILL.find((x) => x !== MORE_SLOT && (order.includes(x) || x === 'SE') && !slots[x]);
    if (s) {
      slots[s] = it;
      placed.add(it);
    }
  }
  for (const it of items) {
    if (it.danger || placed.has(it)) continue;
    const s = order.find((x) => !slots[x]);
    if (!s) break;
    slots[s] = it;
    placed.add(it);
  }
  return items.filter((i) => !placed.has(i));
};

/**
 * A ring past the first, what "More…" held: eight or fewer fill it in FILL_ORDER; more than eight
 * put seven on it and SW is "More…" again, a further ring (never a plain list).
 */
export const layoutSecondRing = <T extends Placeable>(items: T[]): RadialLayout<T> => {
  const plain = items.map((i) => ({ ...i, slot: undefined }) as T);
  const back = new Map(plain.map((p, n) => [p, items[n]]));
  const slots: Partial<Record<Slot, T>> = {};
  const fits = items.length <= RING_SIZE;
  const ring = fits ? FILL_ORDER : FILL_ORDER.filter((s) => s !== MORE_SLOT);
  const take = fits ? plain : plain.slice(0, ring.length);
  const left = fill(slots, take, ring);
  const out: Partial<Record<Slot, T>> = {};
  for (const [s, v] of Object.entries(slots) as [Slot, T][]) out[s] = back.get(v)!;
  return { slots: out, more: [...left, ...plain.slice(take.length)].map((p) => back.get(p)!) };
};

/** Which ring is showing: 1 the first, 2 what its "More…" opened, 3 what the second's opened, and so on. */
export type RingLevel = number;

/** The items and their places on that ring; `more` is what its "More…" (SW) opens, the next ring. */
export const ringAt = <T extends Placeable>(items: T[], level: RingLevel): RadialLayout<T> => {
  let r = layoutRadial(items);
  for (let n = 1; n < level; n++) r = layoutSecondRing(r.more);
  return r;
};

/** How many rings a menu takes (groups open rings of their own, not counted here). */
export const ringCount = <T extends Placeable>(items: T[]): number => {
  let n = 1;
  while (ringAt(items, n).more.length > 0) n++;
  return n;
};

/** Escape, Backspace or the centre: a further ring goes back one, the first closes (null). */
export const ringBack = (level: RingLevel): RingLevel | null => (level > 1 ? level - 1 : null);

type Grouped<T> = { children?: T[]; separatorBefore?: boolean };

/**
 * The list menu (keyboard, or List chosen) has no rings: a group's items stand in its place, the
 * first after a line.
 */
export const flattenGroups = <T extends Grouped<T>>(items: T[]): T[] =>
  items.flatMap((i, n) =>
    i.children && i.children.length > 0 ? flattenGroups(i.children).map((c, k) => (k === 0 ? { ...c, separatorBefore: n > 0 } : c)) : [i]
  );

/**
 * Where the ring's centre goes: the click, moved inside the window when the ring would cross an
 * edge (the module column, the taskbar, the last rows), however far that is. Null only in a
 * window too small for the ring (the list menu opens there instead).
 */
export const placeCenter = (x: number, y: number, reach: number, width: number, height: number, margin = 8, maxShift = Infinity): { cx: number; cy: number } | null => {
  const need = reach + margin;
  if (width < need * 2 || height < need * 2) return null;
  const cx = Math.min(width - need, Math.max(need, x));
  const cy = Math.min(height - need, Math.max(need, y));
  return Math.hypot(cx - x, cy - y) > maxShift ? null : { cx, cy };
};

/**
 * Held and moved: the direction is the drag's, from where the button went down, not from the
 * ring's centre (moved in from an edge, the centre can be far from the pointer). Null until the
 * drag leaves the dead zone.
 */
export const dragSlot = (from: { x: number; y: number }, to: { x: number; y: number }, dead = DEAD_ZONE): Slot | null => angleToSlot(to.x - from.x, to.y - from.y, dead);

const ARROWS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** The slot the arrows held down point at (Up+Right = NE); null when they cancel out. */
export const arrowsToSlot = (held: Iterable<string>): Slot | null => {
  let dx = 0;
  let dy = 0;
  for (const k of new Set(held)) {
    const a = ARROWS[k];
    if (a) {
      dx += a[0];
      dy += a[1];
    }
  }
  return dx === 0 && dy === 0 ? null : angleToSlot(dx, dy, 0.5);
};

export const isArrow = (key: string) => key in ARROWS;

/** "1".."8" → the slot in clockwise order from N. */
export const digitToSlot = (key: string): Slot | null => (/^[1-8]$/.test(key) ? SLOTS[Number(key) - 1] : null);

export type MenuStyle = 'list' | 'radial';

/**
 * How a menu opens. The ring when Radial is chosen and the mouse opened it: a right press (held:
 * move and let go picks) or a click on a menu button (`click` with `detail` > 0: it stays open).
 * The keyboard (Shift+F10, the Menu key, Enter on a menu button: no press, `detail` 0) and the
 * List setting get the list.
 */
export const opensAsRing = (style: MenuStyle, o: { pressed: boolean; type?: string; detail?: number }): boolean =>
  style === 'radial' && (o.pressed || (o.type === 'click' && (o.detail ?? 0) > 0));
export const MENU_STYLE_KEY = 'pz_context_menu';
export const MENU_STYLE_EVENT = 'pzms-menu-style';
export const parseMenuStyle = (raw: unknown): MenuStyle => (raw === 'radial' ? 'radial' : 'list');

export const readMenuStyle = (): MenuStyle => {
  try {
    return parseMenuStyle(localStorage.getItem(MENU_STYLE_KEY));
  } catch {
    return 'list';
  }
};

export const saveMenuStyle = (style: MenuStyle) => {
  try {
    localStorage.setItem(MENU_STYLE_KEY, style);
  } catch {
    // the session keeps it
  }
  window.dispatchEvent(new CustomEvent<MenuStyle>(MENU_STYLE_EVENT, { detail: style }));
};

/**
 * The ring's centre names what was clicked in a few words: tags in brackets or parentheses go
 * ("Hot Brass [B42.15]" -> "Hot Brass"), unless nothing would be left, then it is cut with an ellipsis.
 */
export const shortSubject = (name: string, max = 26): string => {
  const plain = name.replace(/\s*[[(][^\])]*[\])]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const s = plain || name.trim();
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
};

/** A label's box on screen: top-left corner and size. */
export interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const overlap = (a: LabelBox, b: LabelBox, gap: number) =>
  Math.max(0, Math.min(a.x + a.w + gap, b.x + b.w) - Math.max(a.x, b.x - gap)) * Math.max(0, Math.min(a.y + a.h + gap, b.y + b.h) - Math.max(a.y, b.y - gap));

/** How far the box's nearest point is from (cx, cy). */
const distToBox = (cx: number, cy: number, b: LabelBox) => {
  const dx = Math.max(b.x - cx, 0, cx - (b.x + b.w));
  const dy = Math.max(b.y - cy, 0, cy - (b.y + b.h));
  return Math.hypot(dx, dy);
};

/** Turns away from the wedge's own direction (degrees) a label may take, nearest first. */
const TURNS: number[] = [0, ...Array.from({ length: 30 }, (_, i) => (i + 1) * 5).flatMap((d) => [d, -d])];
/** Steps further out from the ring (px). */
const PUSHES = [0, 8, 16, 26, 38, 52];

interface Candidate {
  box: LabelBox;
  cost: number;
}

/**
 * The places a label of this size could take around a ring of radius `clear` (the ring plus its
 * gap): along its wedge's direction first, then turned a little either way (along the ring) and
 * pushed a little further out; each box just clears the ring. Nearest to its own direction first.
 */
const candidates = (cx: number, cy: number, angle: number, size: { w: number; h: number }, clear: number): Candidate[] => {
  const out: Candidate[] = [];
  for (const turn of TURNS) {
    const a = ((angle + turn) * Math.PI) / 180;
    const ux = Math.sin(a);
    const uy = -Math.cos(a);
    const at = (d: number): LabelBox => ({ x: cx + ux * d - size.w / 2, y: cy + uy * d - size.h / 2, w: size.w, h: size.h });
    // The nearest distance along this direction where the box no longer touches the ring.
    let lo = 0;
    let hi = clear + Math.hypot(size.w, size.h);
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      if (distToBox(cx, cy, at(mid)) >= clear) hi = mid;
      else lo = mid;
    }
    for (const push of PUSHES) out.push({ box: at(hi + push), cost: Math.abs(turn) + push * 0.8 });
  }
  return out.sort((a, b) => a.cost - b.cost);
};

/**
 * Where each label of the ring goes, so that none overlaps another or the ring and none leaves the
 * window: outward from its own wedge; when that place is taken or off the window, turned along the
 * ring (to the other side of an edge, if need be) and pushed a little further out, the smallest
 * change first. The labels with the least room choose first. Only when nothing fits anywhere is a
 * label kept inside the window over the least overlap. Pure: sizes in, boxes out.
 */
export const placeLabels = (
  cx: number,
  cy: number,
  ringRadius: number,
  sizes: Partial<Record<Slot, { w: number; h: number }>>,
  view: { width: number; height: number },
  opts: { gap?: number; margin?: number } = {}
): Partial<Record<Slot, LabelBox>> => {
  const gap = opts.gap ?? 4;
  const margin = opts.margin ?? 4;
  const clear = ringRadius + gap;
  const inside = (b: LabelBox) => b.x >= margin && b.y >= margin && b.x + b.w <= view.width - margin && b.y + b.h <= view.height - margin;
  const slots = SLOTS.filter((s) => sizes[s]);
  const options = new Map(slots.map((s) => [s, candidates(cx, cy, slotAngle(s), sizes[s]!, clear)]));
  // The least room first: the label whose first place in the window is furthest from its wedge.
  const room = (s: Slot) => options.get(s)!.find((c) => inside(c.box))?.cost ?? Infinity;
  const order = [...slots].sort((a, b) => room(b) - room(a) || SLOTS.indexOf(a) - SLOTS.indexOf(b));
  const placed: Partial<Record<Slot, LabelBox>> = {};
  const taken: LabelBox[] = [];
  for (const s of order) {
    const list = options.get(s)!;
    const free = list.find((c) => inside(c.box) && taken.every((t) => overlap(c.box, t, gap) === 0));
    let box: LabelBox;
    if (free) box = free.box;
    else {
      // Nowhere free: inside the window, over the least of the others (and never on the ring's middle).
      const clamp = (b: LabelBox): LabelBox => ({
        ...b,
        x: Math.min(view.width - margin - b.w, Math.max(margin, b.x)),
        y: Math.min(view.height - margin - b.h, Math.max(margin, b.y)),
      });
      const score = (b: LabelBox) => taken.reduce((n, t) => n + overlap(b, t, gap), 0) + (distToBox(cx, cy, b) < clear ? 1e6 : 0);
      box = list.map((c) => clamp(c.box)).reduce((best, b) => (score(b) < score(best) ? b : best));
    }
    placed[s] = box;
    taken.push(box);
  }
  return placed;
};

/** True when two boxes overlap (with `gap` between them counted as overlap). */
export const boxesOverlap = (a: LabelBox, b: LabelBox, gap = 0) => overlap(a, b, gap) > 0;

/**
 * The ring's centre text, fitted: the largest size at which it wraps (between words) into
 * `maxLines` lines of `width` px; a word too long for a line is broken; only at the smallest size
 * and still too long is the last line cut with an ellipsis. Widths are estimated per character
 * (bold, generous), the CSS clips what an unusual font still overflows.
 */
export const fitCentre = (text: string, width = 84, maxLines = 2, sizes = [11, 10, 9, 8], charWidth = 0.55): { size: number; lines: string[] } => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wrap = (cap: number): string[] => {
    const lines: string[] = [];
    let line = '';
    for (let w of words) {
      while (w.length > cap) {
        if (line) {
          lines.push(line);
          line = '';
        }
        lines.push(w.slice(0, cap));
        w = w.slice(cap);
      }
      if (!line) line = w;
      else if (line.length + 1 + w.length <= cap) line += ` ${w}`;
      else {
        lines.push(line);
        line = w;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  for (const size of sizes) {
    const lines = wrap(Math.max(1, Math.floor(width / (size * charWidth))));
    if (lines.length <= maxLines) return { size, lines };
  }
  const size = sizes[sizes.length - 1];
  const cap = Math.max(2, Math.floor(width / (size * charWidth)));
  const lines = wrap(cap).slice(0, maxLines);
  const last = lines[maxLines - 1];
  lines[maxLines - 1] = `${last.slice(0, cap - 1).trimEnd()}…`;
  return { size, lines };
};

/** One row of the ring's centre: its picture or icon, a line of its name, or its note. */
export interface CentreRow {
  kind: 'icon' | 'line' | 'note';
  /** Top, from the circle's centre (negative is up), and size in px. */
  y: number;
  w: number;
  h: number;
  text?: string;
}

export interface CentreLayout {
  /** The icon's (or picture's) size; 0 without one. */
  icon: number;
  /** The name's font size and its lines. */
  size: number;
  lines: string[];
  /** Each row's place, top to bottom, centred on the circle. */
  rows: CentreRow[];
  /** The note's font size (unavailable…), when there is one. */
  noteSize: number;
}

/** Space between the centre's rows (px), and the line height per font size. */
export const CENTRE_GAP = 2;
export const lineHeight = (size: number) => Math.ceil(size * 1.2);
const CHAR = 0.55;
const textWidth = (s: string, size: number) => s.length * size * CHAR;

/** The circle's width at height `y` from its centre. */
const chord = (r: number, y: number) => (Math.abs(y) >= r ? 0 : 2 * Math.sqrt(r * r - y * y));
/** The narrowest width of the circle across a row from `top` to `top + h`. */
const rowWidth = (r: number, top: number, h: number) => Math.min(chord(r, top), chord(r, top + h));

/**
 * The ring's centre laid out inside its circle of radius `radius`: the icon (or picture) on top,
 * the name under it in as few lines as fit, a note last; every row, at its height, no wider than
 * the circle there, so nothing reaches the wedges. The icon shrinks before the name does; the name
 * goes smaller and onto more lines before any ellipsis. Pure, estimated per character like `fitCentre`.
 */
export const centreLayout = (
  text: string,
  o: { radius: number; icon?: number; note?: string; maxLines?: number; sizes?: number[] },
): CentreLayout => {
  const r = o.radius;
  const sizes = o.sizes ?? [11, 10, 9, 8];
  const maxLines = o.maxLines ?? (o.icon ? 2 : 3);
  const icons = o.icon ? [o.icon, Math.round(o.icon * 0.85), Math.round(o.icon * 0.7)] : [0];
  const words = text.trim();
  const build = (icon: number, size: number, n: number, cut: boolean): CentreLayout | null => {
    const noteSize = Math.min(size, 9);
    const heights = [...(icon ? [icon] : []), ...Array(n).fill(lineHeight(size)), ...(o.note ? [lineHeight(noteSize)] : [])];
    const total = heights.reduce((a, b) => a + b, 0) + CENTRE_GAP * (heights.length - 1);
    if (total > 2 * r) return null;
    let y = -total / 2;
    const tops = heights.map((h) => {
      const top = y;
      y += h + CENTRE_GAP;
      return top;
    });
    let k = 0;
    const rows: CentreRow[] = [];
    if (icon) {
      if (rowWidth(r, tops[0], icon) < icon) return null;
      rows.push({ kind: 'icon', y: tops[0], w: icon, h: icon });
      k = 1;
    }
    const lineTops = tops.slice(k, k + n);
    const width = Math.min(...lineTops.map((t) => rowWidth(r, t, lineHeight(size))));
    if (width <= size) return null;
    const fit = fitCentre(words, width, n, [size], CHAR);
    const whole = fit.lines.join(' ').replace(/\s+/g, ' ') === words.replace(/\s+/g, ' ') && fit.lines.length <= n;
    if (!whole && !cut) return null;
    if (fit.lines.length < n && !cut) return null;
    fit.lines.forEach((line, i) => rows.push({ kind: 'line', y: lineTops[i], w: Math.min(width, textWidth(line, size)), h: lineHeight(size), text: line }));
    if (o.note) {
      const top = tops[tops.length - 1];
      const nw = rowWidth(r, top, lineHeight(noteSize));
      const note = fitCentre(o.note, nw, 1, [noteSize], CHAR).lines[0];
      rows.push({ kind: 'note', y: top, w: Math.min(nw, textWidth(note, noteSize)), h: lineHeight(noteSize), text: note });
    }
    return { icon, size, lines: fit.lines, rows, noteSize };
  };
  if (!words) {
    const icon = icons[0];
    return { icon, size: sizes[0], lines: [], rows: icon ? [{ kind: 'icon', y: -icon / 2, w: icon, h: icon }] : [], noteSize: 9 };
  }
  for (const icon of icons)
    for (const size of sizes)
      for (let n = 1; n <= maxLines; n++) {
        const l = build(icon, size, n, false);
        if (l) return l;
      }
  // Too long for any size: the smallest, its last line cut.
  const small = sizes[sizes.length - 1];
  for (let n = maxLines; n >= 1; n--) {
    const l = build(icons[icons.length - 1], small, n, true);
    if (l) return l;
  }
  return { icon: 0, size: small, lines: [shortSubject(words, 8)], rows: [], noteSize: 9 };
};
