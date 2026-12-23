import { TauriService } from './tauri';

type Listener = (pid: number | null) => void;
type Every = (pid: number | null) => number;

interface Watcher {
  listener: Listener;
  every: Every;
}

const FRESH_MS = 1000;

const watchers = new Set<Watcher>();
let timer: number | undefined;
let asking = false;
let last: number | null = null;
let lastAt = 0;
let started = false;

const nextIn = () => Math.min(...[...watchers].map((w) => w.every(last)));

const schedule = () => {
  window.clearTimeout(timer);
  if (watchers.size === 0 || document.hidden) return;
  timer = window.setTimeout(() => void ask(), nextIn());
};

const ask = async () => {
  if (asking) return;
  asking = true;
  window.clearTimeout(timer);
  try {
    last = await TauriService.gameStatus();
    lastAt = Date.now();
    for (const w of [...watchers]) w.listener(last);
  } finally {
    asking = false;
    schedule();
  }
};

const onVisibility = () => {
  if (document.hidden) window.clearTimeout(timer);
  else if (watchers.size > 0) void ask();
};

export const watchGameOpen = (listener: Listener, every: Every | number): (() => void) => {
  if (!started) {
    started = true;
    document.addEventListener('visibilitychange', onVisibility);
  }
  const watcher = { listener, every: typeof every === 'number' ? () => every : every };
  watchers.add(watcher);
  if (lastAt > 0 && Date.now() - lastAt < FRESH_MS) {
    queueMicrotask(() => watchers.has(watcher) && listener(last));
    schedule();
  } else if (!document.hidden) {
    void ask();
  }
  return () => {
    watchers.delete(watcher);
    if (watchers.size === 0) window.clearTimeout(timer);
  };
};
