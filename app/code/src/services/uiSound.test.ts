import { afterEach, describe, expect, it, vi } from 'vitest';
import { UI_SOUND_DEFAULT, mayPlay, parseUiSound } from './uiSound';

describe('interface sounds never machine-gun', () => {
  it('a hover tick waits its gap', () => {
    const last = { hover: 1000, any: 1000 };
    expect(mayPlay('hover', 1030, last)).toBe(false);
    expect(mayPlay('hover', 1085, last)).toBe(true);
  });
  it('a tick right after any other sound is dropped; a choice is never held back by a tick', () => {
    expect(mayPlay('hover', 1010, { click: 1000, any: 1000 })).toBe(false);
    expect(mayPlay('click', 1005, { hover: 1000, any: 1000 })).toBe(true);
    expect(mayPlay('danger', 1005, { hover: 1000, any: 1000 })).toBe(true);
  });
  it('the same choice twice in a blink sounds once', () => {
    expect(mayPlay('click', 1020, { click: 1000, any: 1000 })).toBe(false);
    expect(mayPlay('open', 1200, { open: 1000, any: 1000 })).toBe(true);
  });
});

describe('interface sound settings', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  it('off by default, volume kept within 0-100', () => {
    expect(UI_SOUND_DEFAULT.on).toBe(false);
    expect(parseUiSound(null)).toEqual(UI_SOUND_DEFAULT);
    expect(parseUiSound('not json')).toEqual(UI_SOUND_DEFAULT);
    expect(parseUiSound('{"on":true,"volume":250,"crash":true}')).toEqual({ on: true, volume: 100, hover: false, crash: true });
    expect(parseUiSound('{"on":"yes","volume":-3,"hover":1}')).toEqual({ on: false, volume: 0, hover: false, crash: false });
  });
  it('kept across starts, and the default leaves nothing behind', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    });
    const first = await import('./uiSound');
    first.uiSoundStore.set({ ...UI_SOUND_DEFAULT, on: true, volume: 25 });
    expect(JSON.parse(data.get('pz.uiSound')!)).toEqual({ on: true, volume: 25, hover: false, crash: false });
    vi.resetModules();
    const again = await import('./uiSound');
    expect(again.uiSoundStore.get()).toEqual({ on: true, volume: 25, hover: false, crash: false });
    again.uiSoundStore.set({ ...UI_SOUND_DEFAULT });
    expect(data.has('pz.uiSound')).toBe(false);
  });
  it('silent while off', async () => {
    const play = vi.fn();
    vi.stubGlobal('document', { hidden: false, hasFocus: () => true });
    vi.stubGlobal('window', { AudioContext: vi.fn(() => (play(), {})) });
    const m = await import('./uiSound');
    m.playUi('click');
    expect(play).not.toHaveBeenCalled();
  });
  it('silent while the window is not in front', async () => {
    const made = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => '{"on":true,"volume":50}', setItem: () => undefined, removeItem: () => undefined });
    vi.stubGlobal('document', { hidden: false, hasFocus: () => false });
    vi.stubGlobal('window', { AudioContext: vi.fn(() => (made(), {})) });
    const m = await import('./uiSound');
    m.playUi('click');
    expect(made).not.toHaveBeenCalled();
  });
});
