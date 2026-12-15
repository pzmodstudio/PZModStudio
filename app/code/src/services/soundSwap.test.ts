import { describe, expect, it } from 'vitest';
import { SWAP_DEFAULT, parseSwaps, pickOf, swapKind } from './soundSwap';

describe('sound swaps', () => {
  it('gives the scanner keys a softer default', () => {
    expect(swapKind('key-press', SWAP_DEFAULT)).toBe('click');
    expect(swapKind('key-select', SWAP_DEFAULT)).toBe('menu-pick');
  });
  it('keeps kinds that are not swappable', () => {
    expect(swapKind('error', { error: 'none' })).toBe('error');
  });
  it('plays its own sound, another or none', () => {
    expect(swapKind('key-press', { 'key-press': 'own' })).toBe('key-press');
    expect(swapKind('tape', { tape: 'none' })).toBeNull();
    expect(swapKind('tab', { tab: 'drop' })).toBe('drop');
  });
  it('reads stored picks and drops bad ones', () => {
    const s = parseSwaps(JSON.stringify({ 'key-press': 'own', tape: 'bogus', error: 'none' }));
    expect(pickOf('key-press', s)).toBe('own');
    expect(pickOf('tape', s)).toBe('own');
    expect(s.error).toBeUndefined();
    expect(pickOf('key-select', s)).toBe('menu-pick');
    expect(parseSwaps('{oops')).toEqual(SWAP_DEFAULT);
  });
});
