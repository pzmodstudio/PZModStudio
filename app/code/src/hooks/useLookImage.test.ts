import { describe, expect, it, vi } from 'vitest';

vi.mock('../services/tauri', () => ({ TauriService: {} }));
import { keepLookImage, lookImageCached } from './useLookImage';

describe('look pictures in memory', () => {
  it('keeps one picture per window or screen: a new stamp drops the older ones', () => {
    keepLookImage('windows|kind-mod|kind-mod.png|1', 'data:a');
    keepLookImage('windows|kind-mod2|kind-mod2.png|1', 'data:other');
    keepLookImage('windows|kind-mod|kind-mod.jpg|2', 'data:b');
    expect(lookImageCached('windows|kind-mod|kind-mod.png|1')).toBeUndefined();
    expect(lookImageCached('windows|kind-mod|kind-mod.jpg|2')).toBe('data:b');
    expect(lookImageCached('windows|kind-mod2|kind-mod2.png|1')).toBe('data:other');
  });
});
