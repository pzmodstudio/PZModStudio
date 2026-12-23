import { describe, expect, it } from 'vitest';
import { CARD_GAP, CARD_MARGIN, cardAnchor, cardText, pageBlocks, placeCard, shorten, usableArea } from './cardPlace';

const area = { x: 0, y: 0, w: 1600, h: 900 };
const size = { w: 320, h: 150 };

describe('placeCard', () => {
  it('goes to the right of a target with room there', () => {
    const p = placeCard({ x: 200, y: 300, w: 100, h: 40 }, size, area);
    expect(p.side).toBe('right');
    expect(p.x).toBe(200 + 100 + CARD_GAP);
    expect(p.y).toBe(Math.round(320 - size.h / 2));
  });
  it('goes to the left when the right is full', () => {
    const p = placeCard({ x: 1400, y: 300, w: 100, h: 40 }, size, area);
    expect(p.side).toBe('left');
    expect(p.x).toBe(1400 - CARD_GAP - size.w);
  });
  it('goes below when neither side has room', () => {
    const p = placeCard({ x: 100, y: 100, w: 1400, h: 40 }, size, area);
    expect(p.side).toBe('below');
    expect(p.y).toBe(100 + 40 + CARD_GAP);
  });
  it('goes above when only above has room', () => {
    const p = placeCard({ x: 100, y: 700, w: 1400, h: 40 }, size, area);
    expect(p.side).toBe('above');
    expect(p.y).toBe(700 - CARD_GAP - size.h);
  });
  it('falls back to the right edge when the target fills the screen', () => {
    const p = placeCard({ x: 0, y: 0, w: 1600, h: 900 }, size, area);
    expect(p.side).toBe('edge');
    expect(p.x).toBe(1600 - CARD_MARGIN - size.w);
  });
  it('is clamped inside the area, vertically', () => {
    const top = placeCard({ x: 200, y: 0, w: 100, h: 20 }, size, area);
    expect(top.y).toBe(CARD_MARGIN);
    const bottom = placeCard({ x: 200, y: 880, w: 100, h: 20 }, size, area);
    expect(bottom.y).toBe(900 - CARD_MARGIN - size.h);
  });
  it('is clamped inside the area, horizontally, when below or above', () => {
    const p = placeCard({ x: 600, y: 100, w: 190, h: 40 }, { w: 700, h: 150 }, { x: 0, y: 0, w: 800, h: 900 });
    expect(p.side).toBe('below');
    expect(p.x + 700).toBeLessThanOrEqual(800 - CARD_MARGIN);
    expect(p.x).toBeGreaterThanOrEqual(CARD_MARGIN);
  });
  it('keeps clear of the taskbar at the bottom and at the top', () => {
    const a = usableArea({ w: 1600, h: 900 }, 40, 48);
    expect(a).toEqual({ x: 0, y: 40, w: 1600, h: 812 });
    const low = placeCard({ x: 200, y: 840, w: 100, h: 20 }, size, a);
    expect(low.y + size.h).toBeLessThanOrEqual(900 - 48 - CARD_MARGIN);
    const high = placeCard({ x: 200, y: 42, w: 100, h: 20 }, size, a);
    expect(high.y).toBeGreaterThanOrEqual(40 + CARD_MARGIN);
  });
  it('sits at the right edge when there is no target', () => {
    const p = placeCard(null, size, area);
    expect(p.side).toBe('edge');
    expect(p.x).toBe(1600 - CARD_MARGIN - size.w);
    expect(p.y).toBeGreaterThanOrEqual(CARD_MARGIN);
    expect(p.y + size.h).toBeLessThanOrEqual(900 - CARD_MARGIN);
  });
});

const PAGE = [
  '# Settings',
  '',
  'App Settings is where you choose how the Studio behaves.',
  '',
  '## Paths',
  '',
  'Tell the Studio where things live.',
  '',
  '- The [Game folder](ui:settings.paths.game) is where Project Zomboid is installed. **Pick** it once.',
  '- The [Workshop folder](ui:settings.paths.workshop) holds your downloaded mods.',
  '  It is found by itself.',
  '',
  '## Alerts',
  '',
  'Alerts say when something needs you.',
].join('\n');

describe('cardText', () => {
  it('picks the paragraph that links the ui id, without the markup', () => {
    const c = cardText(PAGE, 'settings.paths.game');
    expect(c.by).toBe('link');
    expect(c.name).toBe('Game folder');
    expect(c.text).toBe('The Game folder is where Project Zomboid is installed. Pick it once.');
  });
  it('joins a continued list item', () => {
    expect(cardText(PAGE, 'settings.paths.workshop').text).toBe('The Workshop folder holds your downloaded mods. It is found by itself.');
  });
  it('falls back to the first paragraph', () => {
    const c = cardText(PAGE, 'settings.nothing');
    expect(c.by).toBe('first');
    expect(c.name).toBeNull();
    expect(c.text).toBe('App Settings is where you choose how the Studio behaves.');
  });
  it('takes the first paragraph of a section for a section answer', () => {
    const c = cardText(PAGE, 'settings.alerts', 1);
    expect(c.by).toBe('section');
    expect(c.text).toBe('Alerts say when something needs you.');
  });
  it('has nothing for a missing or empty page', () => {
    expect(cardText(null, 'x')).toEqual({ name: null, text: null, by: 'none' });
    expect(cardText('# Only a title', 'x').by).toBe('none');
  });
  it('splits a page into blocks with their section', () => {
    const blocks = pageBlocks(PAGE);
    expect(blocks[0]).toEqual({ text: 'App Settings is where you choose how the Studio behaves.', section: -1 });
    expect(blocks.filter((b) => b.section === 0)).toHaveLength(3);
  });
  it('shortens long text at a sentence or a word', () => {
    const long = `${'One short sentence. '.repeat(30)}`.trim();
    expect(shorten(long).endsWith('.')).toBe(true);
    expect(shorten(long).length).toBeLessThanOrEqual(300);
    expect(shorten('word '.repeat(100).trim(), 50).endsWith('…')).toBe(true);
    expect(shorten('short')).toBe('short');
  });
});

describe('cardAnchor', () => {
  it('uses the key the answer found, else the nearest marker', () => {
    expect(cardAnchor({ keys: ['a', 'b'] }, { key: 'b' })).toBe('b');
    expect(cardAnchor({ keys: ['a', 'b'] }, {})).toBe('a');
  });
  it('has none inside the help or with no marker', () => {
    expect(cardAnchor({ keys: ['a'], inHelp: true }, { key: 'a' })).toBeNull();
    expect(cardAnchor({ keys: [] }, {})).toBeNull();
  });
});
