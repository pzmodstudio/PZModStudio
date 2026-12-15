import { describe, expect, it, vi } from 'vitest';
import { createRecorder, SAVE_COMMAND } from './recorder';
import { emptyRecording, Recording } from './recording';
import { loadRecording, makeAnswerer, recordingName, ReplayState, withEventReplay } from './replay';

const rec = (over: Partial<Recording> = {}): Recording => ({ ...emptyRecording('t'), ...over });
const stateOf = (ready: Promise<Recording>): ReplayState => ({ name: 't', ready, missing: [], answered: 0 });

describe('makeAnswerer', () => {
  it('answers recorded calls with copies and rejects recorded errors', async () => {
    const ready = Promise.resolve(rec({ calls: { a: [{ args: {}, result: { n: 1 } }], b: [{ args: {}, error: 'boom' }] } }));
    const state = stateOf(ready);
    const answer = makeAnswerer(ready, state);
    const first = (await answer('a')) as { n: number };
    first.n = 2;
    expect(await answer('a')).toEqual({ n: 1 });
    await expect(answer('b')).rejects.toBe('boom');
    expect(state.answered).toBe(3);
  });

  it('gives a safe empty value and logs a missing command once', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const ready = Promise.resolve(rec({ defaults: { list_cmd: [] } }));
    const state = stateOf(ready);
    const answer = makeAnswerer(ready, state);
    expect(await answer('list_cmd')).toEqual([]);
    expect(await answer('list_cmd')).toEqual([]);
    expect(await answer('other_cmd')).toBeNull();
    expect(state.missing).toEqual(['list_cmd', 'other_cmd']);
    expect(info).toHaveBeenCalledTimes(2);
    info.mockRestore();
  });
});

describe('withEventReplay', () => {
  it('emits the recorded payloads once per event after a listen', async () => {
    vi.useFakeTimers();
    const calls: [string, unknown][] = [];
    const inner = async (cmd: string, args?: unknown) => {
      calls.push([cmd, args]);
      return 7;
    };
    const invoke = withEventReplay(inner, Promise.resolve(rec({ events: { log: ['x', 'y'] } })), 10);
    expect(await invoke('plugin:event|listen', { event: 'log' })).toBe(7);
    await invoke('plugin:event|listen', { event: 'log' });
    await invoke('plugin:event|listen', { event: 'quiet' });
    await vi.advanceTimersByTimeAsync(20);
    const emits = calls.filter(([c]) => c === 'plugin:event|emit').map(([, a]) => a);
    expect(emits).toEqual([{ event: 'log', payload: 'x' }, { event: 'log', payload: 'y' }]);
    vi.useRealTimers();
  });
});

describe('loadRecording', () => {
  it('merges scanned defaults under the recording own defaults', async () => {
    const fetcher = async (url: string) => (url.includes('/rec/') ? { calls: {}, events: {}, defaults: { a: 1 } } : { a: 0, b: [] });
    const r = await loadRecording('demo', fetcher);
    expect(r.defaults).toEqual({ a: 1, b: [] });
  });

  it('still answers when the recording is missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = await loadRecording('none', async (url) => (url.includes('/rec/') ? null : {}));
    expect(r.calls).toEqual({});
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('reads the name from the query', () => {
    expect(recordingName('?rec=browse-1')).toBe('browse-1');
    expect(recordingName('')).toBe('demo');
  });
});

describe('createRecorder', () => {
  it('records results, errors and events, and saves without recording the save', async () => {
    const saved: [string, string][] = [];
    const { recorder, wrapInvoke, wrapListen } = createRecorder('run', async (n, j) => {
      saved.push([n, j]);
      return n;
    });
    const real = async (cmd: string, args?: never) => {
      if (cmd === 'bad') throw 'nope';
      return { cmd, args };
    };
    const invoke = wrapInvoke(real);
    await invoke('good', { token: 's', n: 1 } as never);
    await expect(invoke('bad')).rejects.toBe('nope');
    await invoke(SAVE_COMMAND);
    let handler: ((e: { payload?: unknown }) => void) | null = null;
    const listen = wrapListen((async (_e: never, h: never) => {
      handler = h;
      return () => undefined;
    }) as never) as unknown as (e: string, h: (e: { payload?: unknown }) => void) => Promise<() => void>;
    const got: unknown[] = [];
    await listen('tick', (e) => got.push(e.payload));
    handler!({ payload: { n: 1 } });
    expect(got).toEqual([{ n: 1 }]);
    expect(recorder.count()).toBe(2);
    expect(recorder.recording.calls.good[0].args).toEqual({ token: '[redacted]', n: 1 });
    expect(recorder.recording.calls.bad[0].error).toBe('nope');
    expect(recorder.recording.events.tick).toEqual([{ n: 1 }]);
    await recorder.save('other');
    expect(saved[0][0]).toBe('other');
    expect(JSON.parse(saved[0][1]).name).toBe('other');
    await expect(recorder.save('../x')).rejects.toThrow();
    recorder.clear();
    expect(recorder.count()).toBe(0);
  });
});
