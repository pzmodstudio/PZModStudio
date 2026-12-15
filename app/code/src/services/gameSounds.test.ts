import { describe, expect, it } from 'vitest';
import type { BrainSessionBrief } from '../types';
import { closedBadly, runSound } from './gameSounds';

const session = (o: Partial<BrainSessionBrief>): BrainSessionBrief => ({
  started: 1000, ended: 2000, kind: 'client', build: '42', reached: 'game', clean_exit: true, oom: false, mods: 1, errors: 0, live: false, ...o,
});

describe('game sounds', () => {
  it('a game found already running at the start makes no sound', () => {
    expect(runSound(null, 'menu')).toBeNull();
    expect(runSound(null, 'closed')).toBeNull();
  });
  it('starting and closing sound once each', () => {
    expect(runSound('closed', 'starting')).toBe('game-start');
    expect(runSound('starting', 'menu')).toBeNull();
    expect(runSound('ingame', 'closed')).toBe('game-closed');
    expect(runSound('closed', 'closed')).toBeNull();
  });
  it('a crash is a recent session that went badly', () => {
    expect(closedBadly(session({ crash: 'fatal' }), 2010)).toBe(true);
    expect(closedBadly(session({ oom: true }), 2010)).toBe(true);
    expect(closedBadly(session({ reached: '' }), 2010)).toBe(true);
    expect(closedBadly(session({}), 2010)).toBe(false);
    expect(closedBadly(session({ crash: 'fatal' }), 9000)).toBe(false);
    expect(closedBadly(null, 2010)).toBe(false);
  });
});
