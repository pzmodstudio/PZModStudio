import { describe, expect, it } from 'vitest';
import { clampSize, parseStoredSize, splitPercent } from './panelSize';

describe('clampSize', () => {
  it('keeps a size inside its limits', () => {
    expect(clampSize(50, 20, 80)).toBe(50);
    expect(clampSize(5, 20, 80)).toBe(20);
    expect(clampSize(95, 20, 80)).toBe(80);
  });
  it('gives the minimum when the limits cross or the value is not a number', () => {
    expect(clampSize(50, 300, 200)).toBe(300);
    expect(clampSize(NaN, 20, 80)).toBe(20);
    expect(clampSize(Infinity, 20, 80)).toBe(20);
  });
});

describe('parseStoredSize', () => {
  it('reads a kept number and clamps it', () => {
    expect(parseStoredSize('42.5', 25, 75)).toBe(42.5);
    expect(parseStoredSize('10', 25, 75)).toBe(25);
    expect(parseStoredSize('900', 25, 75)).toBe(75);
  });
  it('returns null for nothing kept or junk', () => {
    expect(parseStoredSize(null, 0, 100)).toBeNull();
    expect(parseStoredSize(undefined, 0, 100)).toBeNull();
    expect(parseStoredSize('', 0, 100)).toBeNull();
    expect(parseStoredSize('  ', 0, 100)).toBeNull();
    expect(parseStoredSize('wide', 0, 100)).toBeNull();
    expect(parseStoredSize('NaN', 0, 100)).toBeNull();
  });
});

describe('splitPercent', () => {
  it('turns a width into a share of the split', () => {
    expect(splitPercent(600, 1000, 280, 280)).toBe(60);
  });
  it('keeps both panels at their minimum width', () => {
    expect(splitPercent(100, 1000, 280, 280)).toBe(28);
    expect(splitPercent(950, 1000, 280, 280)).toBe(72);
  });
  it('falls back to half for an unmeasured split', () => {
    expect(splitPercent(300, 0, 280, 280)).toBe(50);
  });
});
