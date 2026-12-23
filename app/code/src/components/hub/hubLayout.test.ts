import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUTS,
  HUB_LAYOUT_KEY,
  addableCards,
  moveCard,
  parseHubLayouts,
  placedCards,
  readHubLayouts,
  resetCardLook,
  saveHubLayouts,
  setCardLook,
  setCardSize,
  showCard,
  stepCard,
} from './hubLayout';

const memory = (init: Record<string, string> = {}): Storage => {
  const data = new Map(Object.entries(init));
  return {
    get length() {
      return data.size;
    },
    key: (n: number) => [...data.keys()][n] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
};

const ids = (b = DEFAULT_LAYOUTS().full, level: 'simple' | 'full' | 'dev' = 'full') => placedCards(b, level).map((c) => c.id);

describe('hub layout', () => {
  it("starts with each level's default cards", () => {
    expect(ids()).toEqual(['collection', 'accounts', 'live', 'week', 'profiles', 'favorites', 'folders', 'servers', 'doctor', 'notes', 'calendar', 'news', 'builds']);
    expect(ids(DEFAULT_LAYOUTS().simple, 'simple')).toEqual(['collection', 'accounts', 'week', 'profiles', 'favorites']);
    // Developer: Complete plus the MCP server and the console's last lines.
    expect(ids(DEFAULT_LAYOUTS().full, 'dev')).toContain('mcp');
    expect(ids(DEFAULT_LAYOUTS().full, 'dev')).toContain('console');
    expect(ids()).not.toContain('mcp');
  });

  it('hides a card and offers it back', () => {
    const b = showCard(DEFAULT_LAYOUTS().full, 'full', 'week', false);
    expect(ids(b)).not.toContain('week');
    expect(addableCards(b, 'full')).toContain('week');
    const back = showCard(b, 'full', 'week', true);
    expect(ids(back)[ids(back).length - 1]).toBe('week');
    expect(back.hidden).toEqual([]);
  });

  it('drops the retired calculator from saved boards without resetting other cards', () => {
    const order = ['notes', 'calculator', 'calendar'];
    const board = { order, shown: ['calculator'], sizes: { calculator: 's', notes: 'l' }, looks: { calculator: { alpha: 0.7 } } };
    const saved = parseHubLayouts(JSON.stringify({ full: board, simple: board }));
    for (const layout of [saved.full, saved.simple]) {
      expect(layout).toMatchObject({ order: ['notes', 'calendar'], shown: [], sizes: { notes: 'l' } });
      expect(layout.looks).toEqual({});
    }
    expect(addableCards(saved.full, 'full')).not.toContain('calculator');
  });

  it('adds an optional card, never one of another level', () => {
    const b = showCard(DEFAULT_LAYOUTS().full, 'full', 'mcp', true);
    expect(ids(b)).toContain('mcp');
    expect(addableCards(DEFAULT_LAYOUTS().simple, 'simple')).not.toContain('mcp');
  });

  it('moves cards and steps them', () => {
    const b = moveCard(DEFAULT_LAYOUTS().full, 'full', 'doctor', 'collection', false);
    expect(ids(b)[0]).toBe('doctor');
    const s = stepCard(b, 'full', 'doctor', 1);
    expect(ids(s).slice(0, 2)).toEqual(['collection', 'doctor']);
    expect(stepCard(s, 'full', 'collection', -1)).toBe(s);
  });

  it('keeps size and look, and "as the theme" clears the look', () => {
    let b = setCardSize(DEFAULT_LAYOUTS().full, 'notes', 'xl');
    b = setCardLook(b, 'notes', { frame: 'crt', alpha: 0.05 });
    const notes = placedCards(b, 'full').find((c) => c.id === 'notes')!;
    expect(notes.size).toBe('xl');
    expect(notes.look).toEqual({ frame: 'crt', alpha: 0.15 });
    expect(resetCardLook(b, 'notes').looks.notes).toBeUndefined();
  });

  it('is remembered, and a broken or old value falls back safely', () => {
    const storage = memory();
    const layouts = DEFAULT_LAYOUTS();
    layouts.full = showCard(setCardLook(layouts.full, 'doctor', { frame: 'paper' }), 'full', 'servers', false);
    saveHubLayouts(layouts, storage);
    const back = readHubLayouts(storage);
    expect(back.full.looks.doctor).toEqual({ frame: 'paper' });
    expect(ids(back.full)).not.toContain('servers');
    expect(readHubLayouts(memory({ [HUB_LAYOUT_KEY]: '{not json' }))).toEqual(DEFAULT_LAYOUTS());
    const odd = parseHubLayouts(JSON.stringify({ full: { order: ['gone', 'doctor'], hidden: [3], sizes: { doctor: 'huge' }, looks: { doctor: { frame: 'neon' } } } }));
    expect(odd.full).toEqual({ order: ['doctor'], hidden: [], shown: [], sizes: {}, looks: {} });
  });
});
