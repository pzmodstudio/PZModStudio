import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUTS, addableCards, placedCards, showCard } from './hubLayout';
import { hubAddMenu } from './hubAddMenu';

describe('hubAddMenu', () => {
  const board = DEFAULT_LAYOUTS().full;

  it('offers every card not on the board, by its name, in the add row order', () => {
    const off = addableCards(board, 'full');
    const items = hubAddMenu(board, 'full', (id) => `name:${id}`, () => undefined);
    expect(items.map((i) => i.label)).toEqual(off.map((id) => `name:${id}`));
  });

  it('picking one puts that card on the board', () => {
    const taken = placedCards(board, 'full')[0].id;
    const without = showCard(board, 'full', taken, false);
    expect(placedCards(without, 'full').map((c) => c.id)).not.toContain(taken);
    let next = without;
    const item = hubAddMenu(without, 'full', (id) => id, (b) => (next = b)).find((i) => i.label === taken)!;
    item.onSelect();
    expect(placedCards(next, 'full').map((c) => c.id)).toContain(taken);
  });

  it('is empty when every card is on: no menu opens', () => {
    let all = board;
    for (const id of addableCards(board, 'full')) all = showCard(all, 'full', id, true);
    expect(hubAddMenu(all, 'full', (id) => id, () => undefined)).toEqual([]);
  });
});
