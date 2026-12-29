import { useCallback, useEffect, useRef, useState } from 'react';

export function steamDelay(error: unknown) {
  const message = String(error);
  const kind = message.includes('(503)') ? 'offline' : message.includes('(403)') ? 'blocked'
    : message.includes('pacing its Steam') ? 'paced' : message.includes('(429)') ? 'limited'
    : message.includes('Steam Workshop busy') ? 'offline' : null;
  if (!kind) return null;
  const match = message.match(/(\d+) (seconds|minutes)/);
  const seconds = match ? Number(match[1]) * (match[2] === 'minutes' ? 60 : 1) : 60;
  return { kind, seconds };
}

type Pause = { kind: string; until: number; auto: boolean };

export function steamCooldown() {
  let stored: Pause | null = null;
  return {
    resume(time: number) {
      return stored && stored.until > time ? { ...stored, auto: false } : null;
    },
    record(error: unknown, auto: boolean, time: number) {
      const delay = steamDelay(error);
      if (!delay) return null;
      stored = {
        kind: delay.kind,
        auto: auto && delay.kind !== 'blocked',
        until: Math.max(stored?.until ?? 0, time + delay.seconds * 1000),
      };
      return stored;
    },
  };
}

const cooldown = steamCooldown();

export function useSteamWait(retry: () => void, enabled = true) {
  const [pause, setPause] = useState(() => cooldown.resume(Date.now()));
  const [now, setNow] = useState(Date.now);
  const callback = useRef(retry);
  useEffect(() => { callback.current = retry; }, [retry]);
  useEffect(() => {
    if (!pause || !enabled) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const time = Date.now();
      setNow(time);
      if (time < pause.until) return;
      window.clearInterval(timer);
      setPause(null);
      if (pause.auto) callback.current();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pause, enabled]);
  return {
    wait: pause && { ...pause, seconds: Math.max(0, Math.ceil((pause.until - now) / 1000)) },
    schedule: useCallback((error: unknown, auto: boolean) => {
      const time = Date.now();
      setNow(time);
      setPause(cooldown.record(error, auto, time));
    }, []),
  };
}
