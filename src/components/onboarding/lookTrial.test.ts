import { describe, expect, it } from 'vitest';
import { Appearance, defaultAppearance } from '../../theme/appearance';
import { keepSize, keepTheme, keepsChosenMark, pending, settle, startTrial, undoSize, undoTheme } from './lookTrial';

const classic = defaultAppearance('classic');
const withTheme = (a: Appearance, theme: Appearance['theme']): Appearance => ({ ...a, theme });
const withSize = (a: Appearance, size: number): Appearance => ({ ...a, text: { ...a.text, size } });

describe('trying the look in the tour', () => {
  it('leaving without keeping puts Classic and 100% back, and the "look chosen" mark too', () => {
    const t = startTrial(classic, false);
    const tried = withSize(withTheme(classic, 'survival'), 130);
    expect(pending(t, tried)).toEqual({ theme: true, size: true });
    expect(settle(t, tried)).toEqual(classic);
    expect(keepsChosenMark(t)).toBe(false);
  });

  it('what was kept stays; the rest goes back', () => {
    const tried = withSize(withTheme(classic, 'survival'), 130);
    const t = keepTheme(startTrial(classic, false), tried);
    expect(pending(t, tried)).toEqual({ theme: false, size: true });
    expect(settle(t, tried)).toEqual(withTheme(classic, 'survival'));
    expect(keepsChosenMark(t)).toBe(true);
    const both = keepSize(t, tried);
    expect(settle(both, tried)).toEqual(tried);
  });

  it('a new try after keeping goes back to the kept one, not the start', () => {
    const t = keepSize(startTrial(classic, false), withSize(classic, 115));
    const again = withSize(classic, 130);
    expect(pending(t, again).size).toBe(true);
    expect(undoSize(t, again).text.size).toBe(115);
    expect(settle(t, again).text.size).toBe(115);
  });

  it('"back" undoes only its own control', () => {
    const t = startTrial(classic, false);
    const tried = withSize(withTheme(classic, 'survival'), 115);
    expect(undoTheme(t, tried)).toEqual(withSize(classic, 115));
    expect(undoSize(t, tried)).toEqual(withTheme(classic, 'survival'));
  });

  it('a player who already chose a look keeps that mark, and their own look comes back', () => {
    const mine = withSize(withTheme(classic, 'survival'), 110);
    const t = startTrial(mine, true);
    expect(settle(t, withSize(withTheme(mine, 'classic'), 130))).toEqual(mine);
    expect(keepsChosenMark(t)).toBe(true);
  });

  it('nothing tried: nothing pending, nothing changes', () => {
    const t = startTrial(classic, false);
    expect(pending(t, classic)).toEqual({ theme: false, size: false });
    expect(settle(t, classic)).toEqual(classic);
  });
});
