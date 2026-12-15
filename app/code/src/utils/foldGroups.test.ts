import { describe, expect, it } from 'vitest';
import { isFolded, parseFolds, runsBy, toggleFold } from './foldGroups';

describe('foldGroups', () => {
  const rows = [
    { code: 'a', n: 1 },
    { code: 'b', n: 2 },
    { code: 'a', n: 3 },
    { code: 'a', n: 4 },
    { code: 'c', n: 5 },
    { code: 'b', n: 6 },
  ];

  it('gathers a kind seen often enough where it first appears, the rest stay rows', () => {
    const runs = runsBy(rows, (r) => r.code, 3);
    expect(runs.map((r) => (r.kind === 'run' ? `${r.key}:${r.items.map((i) => i.n).join('')}` : r.item.n))).toEqual(['a:134', 2, 5, 6]);
  });

  it('keeps rows without a key as rows', () => {
    const runs = runsBy(rows, (r) => (r.code === 'a' ? null : r.code), 2);
    expect(runs.map((r) => (r.kind === 'run' ? r.key : r.item.n))).toEqual([1, 'b', 3, 4, 5]);
  });

  it('remembers open and closed, with a default for the unseen', () => {
    let folds = parseFolds(null);
    expect(isFolded(folds, 'x', true)).toBe(true);
    folds = toggleFold(folds, 'x', true);
    expect(isFolded(folds, 'x', true)).toBe(false);
    expect(isFolded(parseFolds(JSON.stringify(folds)), 'x', true)).toBe(false);
    expect(parseFolds('[1]')).toEqual({});
    expect(parseFolds('{"a":true,"b":3}')).toEqual({ a: true });
    expect(parseFolds('nope')).toEqual({});
  });
});
