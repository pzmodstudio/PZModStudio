import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (payload: { line: string; is_error: boolean }) => void;
let listener: Listener | null = null;
let readLine: () => Promise<string | null> = async () => null;

vi.mock('./tauri', () => ({
  TauriService: {
    listenSandboxLogs: async (cb: Listener) => {
      listener = cb;
      return () => undefined;
    },
    sandboxReadLineSoFar: () => readLine(),
  },
}));

const settle = () => vi.advanceTimersByTimeAsync(0);

describe('liveConsole', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    listener = null;
    readLine = async () => null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('brings back the read-this-session line the window missed, once and first', async () => {
    readLine = async () => 'Read this session: 2 cards';
    const store = await import('./liveConsole');
    store.startLiveConsole();
    listener!({ line: 'one', is_error: false });
    await settle();
    expect(store.liveConsoleLines()).toEqual(['Read this session: 2 cards', 'one']);
  });

  it('does not repeat the line when the event reached the window first', async () => {
    readLine = async () => 'Read this session: 2 cards';
    const store = await import('./liveConsole');
    store.startLiveConsole();
    listener!({ line: 'Read this session: 2 cards', is_error: false });
    await settle();
    expect(store.liveConsoleLines()).toEqual(['Read this session: 2 cards']);
  });

  it('adds nothing when there is no line or the pull fails', async () => {
    const store = await import('./liveConsole');
    store.startLiveConsole();
    await settle();
    expect(store.liveConsoleLines()).toEqual([]);
    vi.resetModules();
    readLine = async () => Promise.reject(new Error('no'));
    const again = await import('./liveConsole');
    again.startLiveConsole();
    await settle();
    expect(again.liveConsoleLines()).toEqual([]);
  });

  it('keeps what the watcher streamed, tells subscribers, and starts only once', async () => {
    const store = await import('./liveConsole');
    const seen: number[] = [];
    store.subscribeLiveConsole(() => seen.push(store.liveConsoleLines().length));
    store.startLiveConsole();
    store.startLiveConsole();
    expect(listener).not.toBeNull();
    listener!({ line: 'one', is_error: false });
    listener!({ line: 'two', is_error: true });
    expect(store.liveConsoleLines()).toEqual(['one', 'two']);
    expect(seen).toEqual([]);
    await vi.advanceTimersByTimeAsync(store.FLUSH_MS);
    expect(seen).toEqual([2]);
  });

  it('tells subscribers once per flush however many lines came, and again for the next burst', async () => {
    const store = await import('./liveConsole');
    let told = 0;
    store.subscribeLiveConsole(() => (told += 1));
    store.startLiveConsole();
    for (let i = 0; i < 3000; i += 1) listener!({ line: `l${i}`, is_error: false });
    await vi.advanceTimersByTimeAsync(store.FLUSH_MS - 1);
    expect(told).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(told).toBe(1);
    listener!({ line: 'next', is_error: false });
    await vi.advanceTimersByTimeAsync(store.FLUSH_MS);
    expect(told).toBe(2);
  });

  it('clears at once', async () => {
    const store = await import('./liveConsole');
    let told = 0;
    store.subscribeLiveConsole(() => (told += 1));
    store.startLiveConsole();
    listener!({ line: 'one', is_error: false });
    store.clearLiveConsole();
    expect(told).toBe(1);
    expect(store.liveConsoleLines()).toEqual([]);
  });

  it('hands out a copy, so a reader cannot change the store', async () => {
    const store = await import('./liveConsole');
    store.startLiveConsole();
    listener!({ line: 'kept', is_error: false });
    store.liveConsoleLines().push('stray');
    expect(store.liveConsoleLines()).toEqual(['kept']);
  });

  it('forgets the oldest lines past its limit', async () => {
    const store = await import('./liveConsole');
    store.startLiveConsole();
    for (let i = 0; i < 1600; i += 1) listener!({ line: `l${i}`, is_error: false });
    const lines = store.liveConsoleLines();
    expect(lines).toHaveLength(1500);
    expect(lines[0]).toBe('l100');
  });
});
