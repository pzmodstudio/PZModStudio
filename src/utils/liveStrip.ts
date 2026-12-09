import { LivePoint, LiveSnapshot } from '../types';

export type Tone = 'ok' | 'warn' | 'bad';

export const TONE_TEXT: Record<Tone, string> = { ok: 'text-emerald-300', warn: 'text-amber-300', bad: 'text-red-300' };
export const TONE_BAR: Record<Tone, string> = { ok: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-red-500' };

/** GB with one decimal. */
export const gb = (mb: number) => (mb / 1024).toFixed(1);

/** 30 FPS or more feels smooth; under 20 it stutters. */
export const fpsTone = (fps: number): Tone => (fps >= 30 ? 'ok' : fps >= 20 ? 'warn' : 'bad');

/** The longest frame of the last 10 s: a quarter of a second is a freeze anyone notices. */
export const worstTone = (ms: number): Tone => (ms < 100 ? 'ok' : ms < 250 ? 'warn' : 'bad');

/** Java's heap against its limit: near it the game stops to clean up, at it it runs out. */
export const heapTone = (used: number, max: number): Tone => {
  if (max <= 0) return 'ok';
  const share = used / max;
  return share >= 0.9 ? 'bad' : share >= 0.75 ? 'warn' : 'ok';
};

export interface LiveSummary {
  /** In a save: the Link or the profiler speaks only there. */
  inGame: boolean;
  fps: number | null;
  frameMs: number | null;
  worstMs: number | null;
  heap: { used: number; max: number | null } | null;
  ramMb: number | null;
  cpu: number | null;
  errors: number | null;
  /** The mod whose Lua took the most time in the last 10 s (the game's own code left out). */
  top: { modId: string; name: string; msPerS: number } | null;
}

/** The numbers both the strip and the Live panel say; null while the game is closed. */
export const summarizeLive = (snap: LiveSnapshot | null): LiveSummary | null => {
  if (!snap?.running) return null;
  const link = snap.link;
  const prof = snap.profiler && snap.profiler.in_game ? snap.profiler : null;
  const linkFps = link && link.fps > 0;
  const top = prof?.mods.find((m) => m.mod_id && m.ms_per_s >= 0.1) ?? null;
  return {
    inGame: !!link || !!prof,
    fps: linkFps ? link.fps : prof && prof.fps > 0 ? prof.fps : null,
    frameMs: linkFps ? link.frame_ms : prof && prof.fps > 0 ? prof.frame_ms : null,
    worstMs: link ? link.worst_ms : prof?.worst_ms ?? null,
    heap: link?.heap_mb != null ? { used: link.heap_mb, max: snap.ram_max_mb } : null,
    ramMb: snap.ram_mb,
    cpu: snap.cpu_percent,
    errors: link ? link.errors : null,
    top: top ? { modId: top.mod_id as string, name: top.name || (top.mod_id as string), msPerS: top.ms_per_s } : null,
  };
};

/** The last FPS readings, for the strip's little line. */
export const fpsSeries = (history: LivePoint[], count = 30): number[] =>
  history
    .map((p) => p.fps)
    .filter((v): v is number => v != null)
    .slice(-count);

/** Points of a sparkline in a w x h box; null under two values. */
export const sparkPoints = (values: number[], w: number, h: number): string | null => {
  if (values.length < 2) return null;
  const max = Math.max(...values) || 1;
  const step = w / (values.length - 1);
  return values.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * (h - 1) - 0.5).toFixed(1)}`).join(' ');
};
