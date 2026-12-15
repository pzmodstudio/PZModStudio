import { describe, expect, it } from 'vitest';
import { GameSeen, MENU_MARK, gameRunOf, serverRunOf } from './runState';

const seen = (o: Partial<GameSeen>): GameSeen => ({ running: true, startedAt: 1000, uptime: 60, logState: 'menu', menuMark: false, link: null, ...o });

describe('data-game', () => {
  it('closed without the process', () => expect(gameRunOf(seen({ running: false }))).toBe('closed'));
  it('starting until the log shows the menu', () => {
    expect(gameRunOf(seen({}))).toBe('starting');
    expect(gameRunOf(seen({ menuMark: true }))).toBe('menu');
    expect(gameRunOf(seen({ logState: 'connecting' }))).toBe('menu');
    expect(gameRunOf(seen({ logState: 'in_game' }))).toBe('ingame');
  });
  it('a log read in the first seconds is not trusted (it may be the last session)', () => {
    expect(gameRunOf(seen({ uptime: 3, logState: 'in_game' }))).toBe('starting');
    expect(gameRunOf(seen({ uptime: null, menuMark: true }))).toBe('starting');
  });
  it("the Link's word wins when it is about this process, also back on the menu", () => {
    expect(gameRunOf(seen({ logState: 'in_game', link: { state: 'menu', at: 1500 } }))).toBe('menu');
    expect(gameRunOf(seen({ link: { state: 'ingame', at: 1500 } }))).toBe('ingame');
    // An old file from the session before says nothing.
    expect(gameRunOf(seen({ link: { state: 'ingame', at: 900 } }))).toBe('starting');
  });
  it('knows the menu mark', () => {
    expect(MENU_MARK.test('LOG  : General      f:0, t:1> STATE: exit zombie.gameStates.TermsOfServiceState')).toBe(true);
    expect(MENU_MARK.test('LOG  : General      f:0, t:1> STATE: enter zombie.gameStates.MainScreenState')).toBe(false);
  });
});

describe('data-server', () => {
  it('off, starting, on', () => {
    expect(serverRunOf(false, null)).toBe('off');
    expect(serverRunOf(true, 'starting')).toBe('starting');
    expect(serverRunOf(true, 'started')).toBe('on');
  });
});
