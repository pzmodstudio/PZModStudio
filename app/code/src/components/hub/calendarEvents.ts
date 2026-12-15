export const EVENTS_KEY = 'pz_hub_events';

export type EventKind = 'modding' | 'server' | 'play' | 'other';
export const EVENT_KINDS: EventKind[] = ['modding', 'server', 'play', 'other'];

export interface HubEvent {
  id: string;
  date: string;
  title: string;
  time?: string;
  kind: EventKind;
  note?: string;
}

export type EventDraft = Omit<HubEvent, 'id'>;

const pad = (n: number) => String(n).padStart(2, '0');

export const dayKey = (y: number, m: number, d: number): string => `${y}-${pad(m + 1)}-${pad(d)}`;

export const dayKeyOf = (date: Date): string => dayKey(date.getFullYear(), date.getMonth(), date.getDate());

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const clean = (v: unknown): HubEvent | null => {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id || typeof o.date !== 'string' || !DATE.test(o.date)) return null;
  const title = typeof o.title === 'string' ? o.title.trim().slice(0, 120) : '';
  if (!title) return null;
  const kind = EVENT_KINDS.includes(o.kind as EventKind) ? (o.kind as EventKind) : 'other';
  const ev: HubEvent = { id: o.id, date: o.date, title, kind };
  if (typeof o.time === 'string' && TIME.test(o.time)) ev.time = o.time;
  if (typeof o.note === 'string' && o.note.trim()) ev.note = o.note.trim().slice(0, 600);
  return ev;
};

const order = (a: HubEvent, b: HubEvent) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title);

export const parseEvents = (raw: string | null | undefined): HubEvent[] => {
  try {
    const data: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data.map(clean).filter((e): e is HubEvent => !!e).sort(order) : [];
  } catch {
    return [];
  }
};

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const addEvent = (list: HubEvent[], draft: EventDraft, id: string = newId()): HubEvent[] => {
  const ev = clean({ ...draft, id });
  return ev ? [...list, ev].sort(order) : list;
};

export const updateEvent = (list: HubEvent[], id: string, draft: EventDraft): HubEvent[] => {
  const ev = clean({ ...draft, id });
  return ev ? list.map((e) => (e.id === id ? ev : e)).sort(order) : list;
};

export const removeEvent = (list: HubEvent[], id: string): HubEvent[] => list.filter((e) => e.id !== id);

export const eventsOn = (list: HubEvent[], date: string): HubEvent[] => list.filter((e) => e.date === date);

export const upcoming = (list: HubEvent[], today: string, max: number): HubEvent[] => list.filter((e) => e.date >= today).slice(0, max);

export const playedDays = (starts: number[]): Set<string> => new Set(starts.map((s) => dayKeyOf(new Date(s * 1000))));

export const readEvents = (storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage): HubEvent[] => {
  try {
    return parseEvents(storage?.getItem(EVENTS_KEY));
  } catch {
    return [];
  }
};

export const saveEvents = (list: HubEvent[], storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage) => {
  try {
    storage?.setItem(EVENTS_KEY, JSON.stringify(list));
  } catch {
    return;
  }
};
