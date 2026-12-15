import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../services/tauri', () => ({ reportNotice: () => {} }));
vi.mock('./cycleApi', () => ({ CycleApi: {} }));
import { told } from './useCycleNotice';

const stored = (value: string | null) => vi.stubGlobal('localStorage', { getItem: () => value });

describe('cycles already told', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('reads the list, and anything else as nothing told', () => {
    stored('["42.24:pre"]');
    expect(told()).toEqual(['42.24:pre']);
    for (const odd of ['{"a":1}', '"x"', '3', 'null', '[1,"k"]']) {
      stored(odd);
      expect(Array.isArray(told())).toBe(true);
    }
    stored('[1,"k"]');
    expect(told()).toEqual(['k']);
  });
});
