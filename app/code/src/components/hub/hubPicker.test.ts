import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUTS, addableCards, placedCards, showCard } from './hubLayout';
import { ghostOf, landingIndex, pickerCards, placeCard } from './hubPicker';
import { widgetDef } from './hubWidgets';

describe('hubPicker', () => {
  const board = DEFAULT_LAYOUTS().full;

  it('lists every card not on the board, with its default size', () => {
    const list = pickerCards(board, 'full', true);
    expect(list.map((c) => c.id)).toEqual(addableCards(board, 'full'));
    for (const c of list) expect(c.size).toBe(widgetDef(c.id)!.size.full);
  });

  it('marks cards that need a profile as locked without one', () => {
    const off = showCard(board, 'full', 'week', false);
    expect(pickerCards(off, 'full', false).find((c) => c.id === 'week')?.locked).toBe(true);
    expect(pickerCards(off, 'full', true).find((c) => c.id === 'week')?.locked).toBe(false);
  });

  it('has no ghost for a card already on the board', () => {
    const on = placedCards(board, 'full')[0].id;
    expect(ghostOf(board, 'full', on, true)).toBeNull();
    expect(ghostOf(board, 'full', 'calculator', true)).toEqual({ id: 'calculator', size: 's' });
  });

  it('places the ghost last, with the size picked', () => {
    const ghost = { id: 'calculator', size: 'l' as const };
    const next = placeCard(board, 'full', ghost);
    const placed = placedCards(next, 'full');
    expect(placed[placed.length - 1]).toMatchObject({ id: 'calculator', size: 'l' });
    expect(landingIndex(board, 'full', ghost)).toBe(placed.length - 1);
  });

  it('is empty when every card is on', () => {
    let all = board;
    for (const id of addableCards(board, 'full')) all = showCard(all, 'full', id, true);
    expect(pickerCards(all, 'full', true)).toEqual([]);
  });
});
