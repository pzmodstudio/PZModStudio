import { describe, expect, it } from 'vitest';
import { organicShape, parseClickRipple, rippleAllowed } from './clickRipple';

const root = (attrs: Record<string, string>) => ({ getAttribute: (n: string) => attrs[n] ?? null });

describe('click ripple', () => {
  it('is on unless switched off', () => {
    expect(parseClickRipple(null)).toBe(true);
    expect(parseClickRipple('true')).toBe(true);
    expect(parseClickRipple('false')).toBe(false);
  });

  it('shows only when on and motion and effects are not reduced', () => {
    expect(rippleAllowed(true, root({}))).toBe(true);
    expect(rippleAllowed(false, root({}))).toBe(false);
    expect(rippleAllowed(true, root({ 'data-motion': 'reduced' }))).toBe(false);
    expect(rippleAllowed(true, root({ 'data-effects': 'reduced' }))).toBe(false);
    expect(rippleAllowed(true, root({ 'data-motion': 'full' }))).toBe(true);
  });
});

describe('ripple shape', () => {
  it('is a slightly uneven circle', () => {
    expect(organicShape(() => 0)).toBe('44% 44% 44% 44% / 44% 44% 44% 44%');
    expect(organicShape(() => 1)).toBe('56% 56% 56% 56% / 56% 56% 56% 56%');
  });
});
