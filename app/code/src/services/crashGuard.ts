export const CRASH_ACTION = 'A background task';

const NOISE = /ResizeObserver loop/i;
const REPEAT_MS = 5000;

type Report = (action: string, err: unknown) => void;

interface CrashEvent extends Event {
  reason?: unknown;
  error?: unknown;
  message?: string;
}

export const crashCause = (event: CrashEvent): unknown => {
  const cause = event.type === 'unhandledrejection' ? event.reason : (event.error ?? event.message);
  const text = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : '';
  if (NOISE.test(text)) return null;
  return cause ?? 'Unknown error';
};

export const installCrashGuard = (target: EventTarget, report: Report, now: () => number = Date.now): (() => void) => {
  const seen = new Map<string, number>();
  const handle = (event: Event) => {
    const cause = crashCause(event as CrashEvent);
    if (cause === null) return;
    const key = cause instanceof Error ? cause.message : String(cause);
    const at = now();
    const last = seen.get(key);
    if (last !== undefined && at - last < REPEAT_MS) return;
    seen.set(key, at);
    if (seen.size > 50) seen.clear();
    report(CRASH_ACTION, cause);
  };
  target.addEventListener('unhandledrejection', handle);
  target.addEventListener('error', handle);
  return () => {
    target.removeEventListener('unhandledrejection', handle);
    target.removeEventListener('error', handle);
  };
};
