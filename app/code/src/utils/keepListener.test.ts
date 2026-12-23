import { describe, expect, it, vi } from 'vitest';
import { keepListener } from './keepListener';

const deferred = () => {
  let resolve!: (unlisten: () => void) => void;
  const promise = new Promise<() => void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

describe('keeping a listener until its owner leaves', () => {
  it('stops the listener when the owner leaves after it was registered', async () => {
    const unlisten = vi.fn();
    const stop = keepListener(Promise.resolve(unlisten));
    await Promise.resolve();
    stop();
    expect(unlisten).toHaveBeenCalledTimes(1);
  });

  it('stops the listener the moment it registers when the owner left first', async () => {
    const unlisten = vi.fn();
    const later = deferred();
    const stop = keepListener(later.promise);
    stop();
    expect(unlisten).not.toHaveBeenCalled();
    later.resolve(unlisten);
    await later.promise;
    await Promise.resolve();
    expect(unlisten).toHaveBeenCalledTimes(1);
  });

  it('stops it once however often the owner leaves', async () => {
    const unlisten = vi.fn();
    const stop = keepListener(Promise.resolve(unlisten));
    await Promise.resolve();
    stop();
    stop();
    expect(unlisten).toHaveBeenCalledTimes(1);
  });
});
