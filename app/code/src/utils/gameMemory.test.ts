import { describe, expect, it } from 'vitest';
import { memoryAdvice } from './gameMemory';

const low = { at: 1, game_gb: 5, commit_charge_gb: 30, commit_limit_gb: 32 };

describe('what the memory panel advises', () => {
  it('after Windows ran out, never to give the game more, even when the game ran out too', () => {
    expect(memoryAdvice({ out_of_memory: ['console.txt'], windows_low_memory: [low] as never })).toBe('windows');
    expect(memoryAdvice({ out_of_memory: [], windows_low_memory: [low] as never })).toBe('windows');
  });
  it('when only the game ran out, to give it more; with neither, nothing', () => {
    expect(memoryAdvice({ out_of_memory: ['console.txt'], windows_low_memory: [] })).toBe('ranOut');
    expect(memoryAdvice({ out_of_memory: [], windows_low_memory: [] })).toBeNull();
  });
});
