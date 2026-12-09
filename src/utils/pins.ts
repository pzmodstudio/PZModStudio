/** Shortcuts the player pins under the modules column, kept per player on this PC. */
export const SIDEBAR_PINS_KEY = 'pz_sidebar_pins';

export const PIN_KINDS = ['mod', 'profile', 'save', 'server', 'join', 'collection', 'workshop', 'module'] as const;
export type PinKind = (typeof PIN_KINDS)[number];

export interface Pin {
  kind: PinKind;
  /** mod id, profile id, save id (<mode>/<world>), server name, address, Workshop id or screen. */
  id: string;
  /** The name it had when pinned: shown when it is no longer here. */
  name: string;
  /** A picture to show (Workshop preview), when known at pin time. */
  img?: string;
}

export interface PinsState {
  pins: Pin[];
  /** The active profile's favourites shown as a group under the pins. */
  favorites: boolean;
}

export const DEFAULT_PINS: PinsState = { pins: [], favorites: true };

export const pinKey = (p: { kind: PinKind; id: string }): string => `${p.kind}:${p.id}`;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const parsePins = (raw: string | null | undefined): PinsState => {
  let data: unknown;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  if (!isObj(data)) return DEFAULT_PINS;
  const seen = new Set<string>();
  const pins: Pin[] = [];
  for (const p of Array.isArray(data.pins) ? data.pins : []) {
    if (!isObj(p) || !(PIN_KINDS as readonly unknown[]).includes(p.kind) || typeof p.id !== 'string' || !p.id) continue;
    const pin: Pin = { kind: p.kind as PinKind, id: p.id, name: typeof p.name === 'string' && p.name ? p.name : p.id };
    if (typeof p.img === 'string' && /^https:\/\//.test(p.img)) pin.img = p.img;
    if (seen.has(pinKey(pin))) continue;
    seen.add(pinKey(pin));
    pins.push(pin);
  }
  return { pins, favorites: data.favorites !== false };
};

export const isPinned = (s: PinsState, kind: PinKind, id: string): boolean => s.pins.some((p) => p.kind === kind && p.id === id);

/** Added at the end; pinned again, it keeps its place and takes the newer name and picture. */
export const addPin = (s: PinsState, pin: Pin): PinsState => {
  const at = s.pins.findIndex((p) => pinKey(p) === pinKey(pin));
  if (at < 0) return { ...s, pins: [...s.pins, pin] };
  const pins = [...s.pins];
  pins[at] = { ...pins[at], ...pin };
  return { ...s, pins };
};

export const removePin = (s: PinsState, key: string): PinsState => ({ ...s, pins: s.pins.filter((p) => pinKey(p) !== key) });

/** `key` dropped before or after `target`. */
export const movePin = (s: PinsState, key: string, target: string, after: boolean): PinsState => {
  const from = s.pins.find((p) => pinKey(p) === key);
  if (!from || key === target || !s.pins.some((p) => pinKey(p) === target)) return s;
  const rest = s.pins.filter((p) => pinKey(p) !== key);
  rest.splice(rest.findIndex((p) => pinKey(p) === target) + (after ? 1 : 0), 0, from);
  return { ...s, pins: rest };
};

export const stepPin = (s: PinsState, key: string, dir: -1 | 1): PinsState => {
  const at = s.pins.findIndex((p) => pinKey(p) === key);
  const next = s.pins[at + dir];
  return at < 0 || !next ? s : movePin(s, key, pinKey(next), dir > 0);
};

/** What is on this PC now, per kind; null while not read yet. Kinds left out are never gone. */
export type PinKnown = Partial<Record<PinKind, Set<string> | null>>;

/** Gone only when the list it belongs to was read and does not have it. */
export const pinGone = (pin: Pin, known: PinKnown): boolean => {
  const have = known[pin.kind];
  return !!have && !have.has(pin.id);
};
