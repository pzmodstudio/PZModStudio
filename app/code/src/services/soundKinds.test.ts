import { describe, expect, it } from 'vitest';
import { GAP, SOUND_KINDS, mayPlay, packFor, parsePack, pickTake, soundKindOf } from './soundKinds';

describe('sound kinds', () => {
  it('the 36 kinds Forge bakes, each with a gap', () => {
    expect(SOUND_KINDS).toHaveLength(36);
    for (const k of SOUND_KINDS) expect(GAP[k]).toBeGreaterThan(0);
  });
  it('old camelCase names still map', () => {
    expect(soundKindOf('subIn')).toBe('sub-in');
    expect(soundKindOf('subOut')).toBe('sub-out');
    expect(soundKindOf('scan-loop')).toBe('scan-loop');
    expect(soundKindOf('nope')).toBeNull();
  });
});

describe('takes', () => {
  it('one take is always the first', () => {
    expect(pickTake(1, 0, 0.9)).toBe(0);
    expect(pickTake(0, undefined, 0.5)).toBe(0);
  });
  it('never the same take twice in a row', () => {
    for (let prev = 0; prev < 3; prev++) {
      for (let r = 0; r < 1; r += 0.05) {
        const t = pickTake(3, prev, r);
        expect(t).not.toBe(prev);
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThan(3);
      }
    }
  });
  it('reaches every other take', () => {
    const seen = new Set([0.1, 0.9].map((r) => pickTake(3, 0, r)));
    expect([...seen].sort()).toEqual([1, 2]);
  });
  it('the first pick may be any take', () => {
    expect(pickTake(3, undefined, 0)).toBe(0);
    expect(pickTake(3, undefined, 0.99)).toBe(2);
  });
});

describe('gaps', () => {
  it('hover at most once per 80 ms', () => {
    expect(mayPlay('hover', 1079, { hover: 1000 })).toBe(false);
    expect(mayPlay('hover', 1080, { hover: 1000 })).toBe(true);
  });
  it('fast keys and LCD ticks wait their own gap, not each other', () => {
    expect(mayPlay('key-press', 1030, { 'key-press': 1000, any: 1000 })).toBe(false);
    expect(mayPlay('lcd-tick', 1030, { 'key-press': 1000, any: 1000 })).toBe(true);
    expect(mayPlay('lcd-tick', 1030, { 'lcd-tick': 1000 })).toBe(false);
  });
  it('a crash alarm does not repeat', () => {
    expect(mayPlay('game-crashed', 3000, { 'game-crashed': 1000 })).toBe(false);
  });
});

describe('pack choice', () => {
  it('follows the look', () => {
    expect(packFor('classic', null)).toBe('classic');
    expect(packFor('survival', null)).toBe('glass');
    expect(packFor('survival', 'survival')).toBe('survival');
    expect(packFor('classic', 'survival')).toBe('survival');
  });
  it('a kit with no pack of its own keeps the theme underneath', () => {
    expect(packFor('survival', 'military')).toBe('glass');
    expect(packFor('classic', 'lab')).toBe('classic');
  });
});

describe('pack.json', () => {
  it('reads files and the loop flag, known kinds and safe names only', () => {
    const got = parsePack({
      kinds: {
        click: { files: ['click.wav', 'click-2.wav'] },
        'scan-loop': { files: ['scan-loop.wav'], loop: true },
        odd: { files: ['odd.wav'] },
        tape: { files: ['../x.wav', 7] },
      },
    });
    expect(got).toEqual({ click: { files: ['click.wav', 'click-2.wav'], loop: false }, 'scan-loop': { files: ['scan-loop.wav'], loop: true } });
    expect(parsePack(null)).toEqual({});
  });
  it('reads the four stereo stingers', () => {
    const kinds = Object.fromEntries(['stinger-win', 'stinger-lose', 'stinger-notify', 'stinger-level-up'].map((k) => [k, { files: [`${k}.wav`], channels: 2 }]));
    const got = parsePack({ kinds });
    expect(Object.keys(got).sort()).toEqual(['stinger-level-up', 'stinger-lose', 'stinger-notify', 'stinger-win']);
    expect(got['stinger-win']).toEqual({ files: ['stinger-win.wav'], loop: false });
  });
});

describe('stingers', () => {
  it('are known kinds that never repeat within their length', () => {
    for (const k of ['stinger-win', 'stinger-lose', 'stinger-notify', 'stinger-level-up'] as const) {
      expect(soundKindOf(k)).toBe(k);
      expect(mayPlay(k, 2000, { [k]: 1000 })).toBe(false);
      expect(mayPlay(k, 4000, { [k]: 1000 })).toBe(true);
    }
  });
});
