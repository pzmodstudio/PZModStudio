export type CueAlign = 'left' | 'center' | 'right';

export interface SplashCue {
  line: number;
  in: number;
  fade: number;
  hold: number | null;
  out: number | null;
  x: number;
  y: number;
  align: CueAlign;
}

export interface SplashFilmInfo {
  duration: number;
  loop: string | null;
  phrases: SplashCue[];
}

export type SplashPhase = 'static' | 'film' | 'loop';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const parseCue = (raw: unknown): SplashCue | null => {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  const line = num(c.line);
  const start = num(c.in);
  const fade = num(c.fade);
  if (line === null || start === null || fade === null || line < 0 || line > 2) return null;
  const out = num(c.out);
  const align: CueAlign = c.align === 'left' || c.align === 'right' ? c.align : 'center';
  return { line, in: start, fade: Math.max(0, fade), hold: num(c.hold), out, x: clamp01(num(c.x) ?? 0.5), y: clamp01(num(c.y) ?? 0.5), align };
};

export const parseSplashInfo = (raw: unknown): SplashFilmInfo | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const duration = num(r.duration);
  if (duration === null || duration <= 0 || !Array.isArray(r.phrases)) return null;
  const phrases = r.phrases.map(parseCue).filter((c): c is SplashCue => c !== null);
  if (phrases.length === 0) return null;
  const loop = typeof r.loop === 'string' && /^[\w.-]+\.webm$/.test(r.loop) ? r.loop : null;
  return { duration, loop, phrases };
};

export const cueOpacity = (c: SplashCue, t: number): number => {
  if (t < c.in) return 0;
  if (c.fade > 0 && t < c.in + c.fade) return (t - c.in) / c.fade;
  if (c.out === null) return 1;
  if (t >= c.out) return 0;
  const fadeOutAt = c.out - c.fade;
  return t > fadeOutAt && c.fade > 0 ? (c.out - t) / c.fade : 1;
};

export const filmIntroDone = (info: SplashFilmInfo, t: number): boolean => {
  const held = info.phrases.filter((c) => c.out === null);
  const last = held.length > 0 ? held : info.phrases;
  return t >= Math.max(...last.map((c) => c.in + c.fade));
};

export const splashPhase = (s: { enabled: boolean; reduced: boolean; failed: boolean; ended: boolean }): SplashPhase =>
  !s.enabled || s.reduced || s.failed ? 'static' : s.ended ? 'loop' : 'film';

export const filmVolume = (s: { on: boolean; volume: number }): number => (s.on && s.volume > 0 ? Math.min(1, s.volume / 100) : 0);

export const cueShift = (align: CueAlign): string =>
  `translate(${align === 'left' ? '0' : align === 'right' ? '-100%' : '-50%'}, -50%)`;

export const cueTop = (y: number, viewH: number, floor: number, height: number): number =>
  Math.max(height / 2, Math.min(y * viewH, floor - height / 2));

export const motionIsReduced = (root: HTMLElement | null, osReduce: boolean): boolean =>
  osReduce || root?.getAttribute('data-motion') === 'reduced' || root?.getAttribute('data-effects') === 'reduced';
