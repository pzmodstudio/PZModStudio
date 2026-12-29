import { describe, it, expect } from 'vitest';
import { followErrorCards } from './errorCards';
import { TranslatedErrorCard } from '../types';

const card = (id: string): TranslatedErrorCard =>
  ({ id, raw_error: `ERROR : General f:0> problem ${id}`, title: `t${id}`, mod_name: id }) as unknown as TranslatedErrorCard;

function window() {
  let shown: TranslatedErrorCard[] = [];
  let onCard: (c: TranslatedErrorCard) => void = () => {};
  return {
    shown: () => shown,
    emit: (c: TranslatedErrorCard) => onCard(c),
    show: (change: (prev: TranslatedErrorCard[]) => TranslatedErrorCard[]) => {
      shown = change(shown);
    },
    listen: async (cb: (c: TranslatedErrorCard) => void) => {
      onCard = cb;
      return () => {};
    },
  };
}

describe('followErrorCards', () => {
  it('keeps the live update when a snapshot with the same id arrives late', async () => {
    const w = window();
    await followErrorCards(w.listen, async () => {
      w.emit({ ...card('a'), title: 'latest' });
      return [card('a'), card('b')];
    }, w.show);
    expect(w.shown().find(c => c.id === 'a')?.title).toBe('latest');
    expect(w.shown()).toHaveLength(2);
  });

  it('shows the cards sent before the window listened', async () => {
    const w = window();
    await followErrorCards(w.listen, async () => [card('a'), card('b')], w.show);
    expect(w.shown().map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('shows a card that arrives after the pull', async () => {
    const w = window();
    await followErrorCards(w.listen, async () => [card('a')], w.show);
    w.emit(card('b'));
    expect(w.shown().map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('shows a card once when the event arrives before the pull answers', async () => {
    const w = window();
    await followErrorCards(
      w.listen,
      async () => {
        w.emit(card('a'));
        return [card('a'), card('b')];
      },
      w.show
    );
    expect(w.shown().map((c) => c.id).sort()).toEqual(['a', 'b']);
  });

  it('drops a pull that answers after a later session started, and keeps what arrives after', async () => {
    const w = window();
    let starts = 0;
    await followErrorCards(
      w.listen,
      async () => {
        starts += 1;
        return [card('old')];
      },
      w.show,
      () => starts
    );
    expect(w.shown()).toEqual([]);
    w.emit(card('new'));
    expect(w.shown().map((c) => c.id)).toEqual(['new']);
  });

  it('pulls once more when a session started while the first pull was out', async () => {
    const w = window();
    let starts = 0;
    const pulls: string[][] = [['old'], ['fresh']];
    await followErrorCards(
      w.listen,
      async () => {
        const ids = pulls.shift() ?? [];
        if (ids[0] === 'old') starts += 1;
        return ids.map(card);
      },
      w.show,
      () => starts
    );
    expect(w.shown().map((c) => c.id)).toEqual(['fresh']);
    expect(pulls).toEqual([]);
  });

  it('keeps a pull when no session started while it was out', async () => {
    const w = window();
    await followErrorCards(w.listen, async () => [card('a')], w.show, () => 3);
    expect(w.shown().map((c) => c.id)).toEqual(['a']);
  });

  it('still listens when the pull fails', async () => {
    const w = window();
    await followErrorCards(w.listen, async () => Promise.reject(new Error('no')), w.show);
    w.emit(card('a'));
    expect(w.shown().map((c) => c.id)).toEqual(['a']);
  });
});
