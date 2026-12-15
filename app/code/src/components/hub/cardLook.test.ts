import { describe, expect, it } from 'vitest';
import { familyOf, hasTextLook, parseTextLook, zoomOf } from './cardLook';
import { DEFAULT_LAYOUTS, parseHubLayouts, resetCardLook, resetCardText, setCardLook } from './hubLayout';
import { itemsFor, spanOf } from './hubReflow';

describe('card text look', () => {
  it('scales grow with the pick and default to 1', () => {
    expect(zoomOf(undefined)).toBe(1);
    expect(zoomOf('m')).toBe(1);
    expect(zoomOf('s')).toBeLessThan(1);
    expect(zoomOf('l')).toBeGreaterThan(1);
    expect(zoomOf('xl')).toBeGreaterThan(zoomOf('l'));
  });

  it('keeps only known values and drops the defaults', () => {
    expect(parseTextLook({ scale: 'xl', font: 'hand', density: 'compact' })).toEqual({ scale: 'xl', font: 'hand', density: 'compact' });
    expect(parseTextLook({ scale: 'm', density: 'comfortable' })).toEqual({});
    expect(parseTextLook({ scale: 'huge', font: 3 })).toEqual({});
    expect(hasTextLook({})).toBe(false);
    expect(familyOf(undefined)).toBeUndefined();
    expect(familyOf('title')).toContain('--pz-font-display');
  });

  it('is saved with the board and survives a reload', () => {
    const b = setCardLook(DEFAULT_LAYOUTS().full, 'news', { frame: 'paper', scale: 'l', font: 'type' });
    const again = parseHubLayouts(JSON.stringify({ full: b, simple: DEFAULT_LAYOUTS().simple })).full;
    expect(again.looks.news).toEqual({ frame: 'paper', scale: 'l', font: 'type' });
  });

  it('resets text and frame apart', () => {
    const b = setCardLook(DEFAULT_LAYOUTS().full, 'news', { frame: 'paper', alpha: 0.5, scale: 'xl', density: 'compact' });
    expect(resetCardText(b, 'news').looks.news).toEqual({ frame: 'paper', alpha: 0.5 });
    expect(resetCardLook(b, 'news').looks.news).toEqual({ scale: 'xl', density: 'compact' });
    expect(resetCardText(resetCardLook(b, 'news'), 'news').looks.news).toBeUndefined();
  });
});

describe('wide cards use the room', () => {
  it('picks a span from the size and the board', () => {
    expect(spanOf('s', false)).toBe('narrow');
    expect(spanOf('m', false)).toBe('wide');
    expect(spanOf('l', false)).toBe('wide');
    expect(spanOf('xl', false)).toBe('full');
    expect(spanOf('m', true)).toBe('narrow');
    expect(spanOf('xl', true)).toBe('wide');
  });

  it('shows more items the wider the card', () => {
    expect(itemsFor(4, 'narrow')).toBe(4);
    expect(itemsFor(4, 'wide')).toBe(8);
    expect(itemsFor(4, 'full')).toBe(12);
    expect(itemsFor(0, 'narrow')).toBe(1);
  });
});
