import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkWithin, runOnce } from './playMemory';

describe('playMemory', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses the check with the peak when it answers in time', async () => {
    const without = vi.fn(async () => 'without');
    const out = await checkWithin(async () => 'with', without, 1000);
    expect(out).toEqual({ result: 'with', timedOut: false });
    expect(without).not.toHaveBeenCalled();
  });

  it('goes on without the peak, and says so, when the check outlasts the limit', async () => {
    const slow = new Promise<string>(() => undefined);
    const pending = checkWithin(() => slow, async () => 'without', 1000);
    await vi.advanceTimersByTimeAsync(999);
    let done = false;
    void pending.then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ result: 'without', timedOut: true });
  });

  it('leaves no timer running once the check answers', async () => {
    await checkWithin(async () => 1, async () => 2, 1000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives up with no answer when the check without the peak outlasts the limit too', async () => {
    const never = () => new Promise<string>(() => undefined);
    const pending = checkWithin(never, never, 1000);
    let out: unknown = 'waiting';
    void pending.then((o) => {
      out = o;
    });
    await vi.advanceTimersByTimeAsync(1999);
    expect(out).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(out).toEqual({ result: null, timedOut: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('runs one Play at a time and frees the next once it ends', async () => {
    const flag = { current: false };
    let finish: () => void = () => undefined;
    const work = vi.fn(() => new Promise<void>((resolve) => {
      finish = resolve;
    }));
    const first = runOnce(flag, work);
    expect(await runOnce(flag, work)).toBe(false);
    expect(work).toHaveBeenCalledTimes(1);
    finish();
    expect(await first).toBe(true);
    expect(flag.current).toBe(false);
    await expect(runOnce(flag, async () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(flag.current).toBe(false);
  });

  it('a failing check is the caller\'s to handle, not a timeout', async () => {
    await expect(checkWithin(async () => Promise.reject(new Error('x')), async () => 'without', 1000)).rejects.toThrow('x');
  });
});
