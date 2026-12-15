import { describe, expect, it } from 'vitest';
import { motionReduced } from './motion';

describe('one switch for less movement', () => {
  it('"Fewer effects" or Windows\' reduce-motion, either one', () => {
    expect(motionReduced('reduced', false)).toBe(true);
    expect(motionReduced('full', true)).toBe(true);
    expect(motionReduced('full', false)).toBe(false);
    expect(motionReduced(null, false)).toBe(false);
  });
});
