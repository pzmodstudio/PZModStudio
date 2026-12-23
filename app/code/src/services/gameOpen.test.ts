import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let pid: number | null = null;
const asked = vi.fn(async () => pid);
let onVisibility: () => void = () => undefined;
const page = { hidden: false, addEventListener: (_: string, handler: () => void) => (onVisibility = handler) };

vi.mock('./tauri', () => ({ TauriService: { gameStatus: () => asked() } }));

const load = async () => {
  vi.resetModules();
  return import('./gameOpen');
};

describe('gameOpen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', page);
    page.hidden = false;
    pid = null;
    asked.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('asks once for everyone who is watching and tells each of them', async () => {
    const store = await load();
    const a = vi.fn();
    const b = vi.fn();
    pid = 4242;
    store.watchGameOpen(a, 3000);
    store.watchGameOpen(b, 5000);
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(a).toHaveBeenCalledWith(4242);
    expect(b).toHaveBeenCalledWith(4242);
  });

  it('asks as often as the most impatient watcher wants', async () => {
    const store = await load();
    store.watchGameOpen(() => undefined, 5000);
    store.watchGameOpen(() => undefined, 3000);
    await vi.advanceTimersByTimeAsync(0);
    asked.mockClear();
    await vi.advanceTimersByTimeAsync(9000);
    expect(asked).toHaveBeenCalledTimes(3);
  });

  it('lets a watcher choose its pace by whether the game is open', async () => {
    const store = await load();
    store.watchGameOpen(() => undefined, (now) => (now === null ? 10000 : 5000));
    await vi.advanceTimersByTimeAsync(0);
    asked.mockClear();
    await vi.advanceTimersByTimeAsync(30000);
    expect(asked).toHaveBeenCalledTimes(3);
    pid = 7;
    await vi.advanceTimersByTimeAsync(10000);
    asked.mockClear();
    await vi.advanceTimersByTimeAsync(30000);
    expect(asked).toHaveBeenCalledTimes(6);
  });

  it('stops while the window is hidden and asks again the moment it shows', async () => {
    const store = await load();
    store.watchGameOpen(() => undefined, 3000);
    await vi.advanceTimersByTimeAsync(0);
    page.hidden = true;
    onVisibility();
    asked.mockClear();
    await vi.advanceTimersByTimeAsync(60000);
    expect(asked).not.toHaveBeenCalled();
    page.hidden = false;
    onVisibility();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('does not start a new round when the window was hidden while one was out', async () => {
    const store = await load();
    store.watchGameOpen(() => undefined, 3000);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(3000);
    asked.mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve(null), 100)));
    await vi.advanceTimersByTimeAsync(3000);
    page.hidden = true;
    onVisibility();
    asked.mockClear();
    await vi.advanceTimersByTimeAsync(60000);
    expect(asked).not.toHaveBeenCalled();
  });

  it('hands a late watcher the answer it just got, without asking again', async () => {
    const store = await load();
    pid = 9;
    store.watchGameOpen(() => undefined, 3000);
    await vi.advanceTimersByTimeAsync(0);
    asked.mockClear();
    const late = vi.fn();
    store.watchGameOpen(late, 3000);
    await vi.advanceTimersByTimeAsync(0);
    expect(late).toHaveBeenCalledWith(9);
    expect(asked).not.toHaveBeenCalled();
  });

  it('stops asking when the last watcher leaves', async () => {
    const store = await load();
    const stop = store.watchGameOpen(() => undefined, 3000);
    await vi.advanceTimersByTimeAsync(0);
    stop();
    asked.mockClear();
    await vi.advanceTimersByTimeAsync(60000);
    expect(asked).not.toHaveBeenCalled();
  });
});
