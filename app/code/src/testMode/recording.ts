export interface RecordedCall {
  args: unknown;
  result?: unknown;
  error?: string;
}

export interface Recording {
  version: 1;
  name: string;
  createdAt: string;
  calls: Record<string, RecordedCall[]>;
  events: Record<string, unknown[]>;
  defaults?: Record<string, unknown>;
  language?: string | null;
}

export const SECRET_FIELD = /^pass$|passw(or)?d|passphrase|secret|token|api_?key|apikey|^auth$|auth_?(token|key|header)|authorization|cookie|credential|webhook|private_?key|session_?id|bearer/i;
export const SECRET_COMMAND = /secret|token|passw(or)?d|credential|webhook|api_?key|rcon/i;
export const REDACTED = '[redacted]';
export const MAX_CALLS_PER_COMMAND = 50;
export const MAX_EVENTS_PER_NAME = 30;
export const MAX_ENTRY_CHARS = 2_000_000;

export const emptyRecording = (name: string): Recording => ({
  version: 1,
  name,
  createdAt: new Date().toISOString(),
  calls: {},
  events: {},
});

const isBytes = (v: unknown) => v instanceof ArrayBuffer || ArrayBuffer.isView(v);

export const redact = (value: unknown): unknown => {
  if (value === undefined) return null;
  let text: string;
  try {
    text = JSON.stringify(value, (key, v) => {
      if (key && SECRET_FIELD.test(key) && v !== null && v !== undefined && v !== '') return REDACTED;
      if (isBytes(v)) return null;
      if (typeof v === 'function') return undefined;
      return v;
    });
  } catch {
    return null;
  }
  if (text === undefined) return null;
  return JSON.parse(text);
};

export const stableKey = (value: unknown): string => {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map(stableKey).join(',')}]`;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableKey(obj[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
};

const sizeOk = (entry: RecordedCall) => {
  try {
    return JSON.stringify(entry).length <= MAX_ENTRY_CHARS;
  } catch {
    return false;
  }
};

export const addCall = (rec: Recording, cmd: string, args: unknown, outcome: { result?: unknown; error?: unknown }): boolean => {
  const entry: RecordedCall = { args: redact(args) };
  if ('error' in outcome && outcome.error !== undefined) entry.error = String(redact(outcome.error) ?? '');
  else entry.result = SECRET_COMMAND.test(cmd) && typeof outcome.result === 'string' && outcome.result ? REDACTED : redact(outcome.result);
  if (!sizeOk(entry)) return false;
  const list = rec.calls[cmd] ?? (rec.calls[cmd] = []);
  const key = stableKey(entry.args);
  const at = list.findIndex((c) => stableKey(c.args) === key);
  if (at >= 0) list.splice(at, 1);
  list.push(entry);
  if (list.length > MAX_CALLS_PER_COMMAND) list.splice(0, list.length - MAX_CALLS_PER_COMMAND);
  return true;
};

export const addEvent = (rec: Recording, event: string, payload: unknown) => {
  const list = rec.events[event] ?? (rec.events[event] = []);
  list.push(redact(payload));
  if (list.length > MAX_EVENTS_PER_NAME) list.splice(0, list.length - MAX_EVENTS_PER_NAME);
};

export type Answer = { found: true; call: RecordedCall } | { found: false };

export const findCall = (rec: Recording, cmd: string, args: unknown): Answer => {
  const list = rec.calls[cmd];
  if (!list || list.length === 0) return { found: false };
  const key = stableKey(redact(args));
  const exact = list.find((c) => stableKey(c.args) === key);
  return { found: true, call: exact ?? list[list.length - 1] };
};

export const safeEmpty = (cmd: string, defaults: Record<string, unknown> | undefined): unknown =>
  defaults && cmd in defaults ? structuredClone(defaults[cmd]) : null;

export const parseRecording = (raw: unknown, name: string): Recording => {
  const base = emptyRecording(name);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Recording>;
  return {
    ...base,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : base.createdAt,
    calls: r.calls && typeof r.calls === 'object' ? r.calls : {},
    events: r.events && typeof r.events === 'object' ? r.events : {},
    defaults: r.defaults && typeof r.defaults === 'object' ? r.defaults : undefined,
  };
};

export const validName = (name: string) => /^(?!\.)(?!(con|prn|aux|nul|com\d|lpt\d)(\.|$))[A-Za-z0-9._-]{0,79}[A-Za-z0-9_-]$/i.test(name);
