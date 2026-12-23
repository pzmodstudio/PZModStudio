import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chainedPoll } from './pollChain';

let onVisibility: () => void = () => undefined;
const removed = vi.fn();
const page = {
  hidden: false,
  addEventListener: (_: string, handler: () => void) => (onVisibility = handler),
  removeEventListener: (...args: unknown[]) => removed(...args),
};

describe('chainedPoll', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', page);
    page.hidden = false;
    removed.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('starts the next look only after the last one ended', async () => {
    let inFlight = 0;
    let most = 0;
    let looks = 0;
    const look = () => {
      looks += 1;
      inFlight += 1;
      most = Math.max(most, inFlight);
      return new Promise<void>((resolve) =>
        setTimeout(() => {
          inFlight -= 1;
          resolve();
        }, 8000),
      );
    };
    const stop = chainedPoll(look, 6000);
    await vi.advanceTimersByTimeAsync(40000);
    stop();
    expect(most).toBe(1);
    expect(looks).toBe(3);
  });

  it('looks at the pace asked when the looks are quick', async () => {
    const look = vi.fn(async () => undefined);
    const stop = chainedPoll(look, 6000);
    await vi.advanceTimersByTimeAsync(30000);
    stop();
    expect(look).toHaveBeenCalledTimes(5);
  });

  it('keeps going after a look fails', async () => {
    const look = vi.fn(async () => {
      throw new Error('disk');
    });
    const stop = chainedPoll(look, 1000);
    await vi.advanceTimersByTimeAsync(3500);
    stop();
    expect(look).toHaveBeenCalledTimes(3);
  });

  it('does not look while the window is hidden, and looks the moment it shows', async () => {
    const look = vi.fn(async () => undefined);
    const stop = chainedPoll(look, 6000);
    page.hidden = true;
    onVisibility();
    await vi.advanceTimersByTimeAsync(60000);
    expect(look).not.toHaveBeenCalled();
    page.hidden = false;
    onVisibility();
    await vi.advanceTimersByTimeAsync(0);
    expect(look).toHaveBeenCalledTimes(1);
    stop();
  });

  it('does not schedule another when hidden while a look was out', async () => {
    const look = vi.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));
    const stop = chainedPoll(look, 1000);
    await vi.advanceTimersByTimeAsync(1000);
    page.hidden = true;
    onVisibility();
    await vi.advanceTimersByTimeAsync(60000);
    expect(look).toHaveBeenCalledTimes(1);
    stop();
  });

  it('stops for good and lets go of the window event', async () => {
    const look = vi.fn(async () => undefined);
    const stop = chainedPoll(look, 1000);
    stop();
    await vi.advanceTimersByTimeAsync(10000);
    expect(look).not.toHaveBeenCalled();
    expect(removed).toHaveBeenCalledWith('visibilitychange', onVisibility);
  });
});
