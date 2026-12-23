import { describe, expect, it } from 'vitest';
import { fitSize, fittedSpan, widthsFor, widthLabel } from './hubReflow';

describe('dashboard widths', () => {
  it('offers only distinct grid widths at the container breakpoints', () => {
    expect(widthsFor(false, 901).map(widthLabel)).toEqual(['⅓', '½', '⅔', '100%']);
    expect(widthsFor(false, 900)).toEqual(['m', 'xl']);
    expect(widthsFor(true, 1280)).toEqual(['m', 'xl']);
    expect(widthsFor(true, 621)).toEqual(['m', 'xl']);
    expect(widthsFor(false, 620)).toEqual(['xl']);
  });

  it('fits stored sizes without losing their original widths', () => {
    const saved = widthsFor(false, 1200);
    const two = widthsFor(false, 850);
    expect(saved.map(size => fitSize(size, two))).toEqual(['m', 'm', 'xl', 'xl']);
    expect(saved.map(size => fittedSpan(size, two))).toEqual(['narrow', 'narrow', 'wide', 'wide']);
    expect(fittedSpan('xl', widthsFor(true, 500))).toBe('narrow');
    expect(saved.map(size => fitSize(size, saved))).toEqual(['s', 'm', 'l', 'xl']);
  });
});
