import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUTS, addableCards, showCard } from './hubLayout';
import { hubAddMenu } from './hubAddMenu';

describe('hubAddMenu', () => {
  const board = DEFAULT_LAYOUTS().full;

  it('offers one entry that opens the card picker', () => {
    let opened = 0;
    const items = hubAddMenu(board, 'full', 'Add a card…', () => opened++);
    expect(items.map((i) => i.label)).toEqual(['Add a card…']);
    items[0].onSelect();
    expect(opened).toBe(1);
  });

  it('is empty when every card is on: no menu opens', () => {
    let all = board;
    for (const id of addableCards(board, 'full')) all = showCard(all, 'full', id, true);
    expect(hubAddMenu(all, 'full', 'x', () => undefined)).toEqual([]);
  });
});
