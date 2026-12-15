import { findCall, parseRecording, Recording, safeEmpty } from './recording';

export interface ReplayState {
  name: string;
  ready: Promise<Recording>;
  missing: string[];
  answered: number;
}

type Invoke = (cmd: string, args?: unknown, options?: unknown) => Promise<unknown>;
type Fetcher = (url: string) => Promise<unknown>;

const getJson: Fetcher = async (url) => {
  const r = await fetch(url);
  return r.ok ? r.json() : null;
};

export const loadRecording = async (name: string, fetcher: Fetcher = getJson): Promise<Recording> => {
  const [raw, defaults] = await Promise.all([
    fetcher(`/__ui-test/rec/${encodeURIComponent(name)}`).catch(() => null),
    fetcher('/__ui-test/defaults').catch(() => null),
  ]);
  const rec = parseRecording(raw, name);
  if (raw === null) console.warn(`[test-mode] recording "${name}" not found; every call gets an empty value`);
  rec.defaults = { ...((defaults as Record<string, unknown>) ?? {}), ...(rec.defaults ?? {}) };
  return rec;
};

export const makeAnswerer = (ready: Promise<Recording>, state: ReplayState) => {
  const logged = new Set<string>();
  return async (cmd: string, args?: unknown): Promise<unknown> => {
    const rec = await ready;
    const hit = findCall(rec, cmd, args ?? {});
    if (hit.found) {
      state.answered += 1;
      if (hit.call.error !== undefined) throw hit.call.error;
      return structuredClone(hit.call.result ?? null);
    }
    if (!logged.has(cmd)) {
      logged.add(cmd);
      state.missing.push(cmd);
      console.info(`[test-mode] no recording for ${cmd}; answered with an empty value`);
    }
    return safeEmpty(cmd, rec.defaults);
  };
};

export const withEventReplay = (inner: Invoke, ready: Promise<Recording>, delayMs = 60): Invoke => {
  const started = new Set<string>();
  return async (cmd, args, options) => {
    const out = await inner(cmd, args, options);
    if (cmd !== 'plugin:event|listen') return out;
    const event = (args as { event?: string } | undefined)?.event;
    if (!event || started.has(event)) return out;
    started.add(event);
    const rec = await ready;
    const payloads = rec.events[event] ?? [];
    if (payloads.length === 0) return out;
    setTimeout(() => {
      for (const payload of payloads) void inner('plugin:event|emit', { event, payload: structuredClone(payload) });
    }, delayMs);
    return out;
  };
};

export const recordingName = (search: string): string => new URLSearchParams(search).get('rec') || 'demo';
