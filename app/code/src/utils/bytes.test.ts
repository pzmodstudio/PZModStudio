import { describe, expect, it } from 'vitest';
import { formatBytes } from './bytes';

const KB = 1024;
const MB = KB ** 2;
const GB = KB ** 3;
const TB = KB ** 4;

describe('formatBytes', () => {
  const table: [number | null | undefined, string][] = [
    [0, '0 B'],
    [1, '1 B'],
    [1023, '1023 B'],
    [KB, '1.0 KB'],
    [1536, '1.5 KB'],
    [850 * KB, '850.0 KB'],
    [MB, '1.0 MB'],
    [1.5 * MB, '1.5 MB'],
    [10 * MB, '10.0 MB'],
    [120 * MB, '120.0 MB'],
    [GB, '1.0 GB'],
    [9.6 * GB, '9.6 GB'],
    [TB, '1.0 TB'],
    [2.5 * TB, '2.5 TB'],
    [2048 * TB, '2048.0 TB'],
    [-5, '0 B'],
    [-GB, '0 B'],
    [Number.NaN, '0 B'],
    [Number.POSITIVE_INFINITY, '0 B'],
    [null, '0 B'],
    [undefined, '0 B'],
  ];

  it.each(table)('says %s as %s', (input, expected) => {
    expect(formatBytes(input)).toBe(expected);
  });
});
