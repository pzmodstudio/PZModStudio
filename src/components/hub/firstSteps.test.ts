import { describe, expect, it } from 'vitest';
import { defaultAppearance } from '../../theme/appearance';
import { FirstStepsState, firstSteps, firstStepsProgress, lookChosen, showFirstSteps } from './firstSteps';

const base: FirstStepsState = { gameDir: 'C:/PZ', zomboidDir: 'E:/Zomboid', pathsValid: true, steam: true, profileName: 'Run', profileCount: 1, lookChosen: true };
const doneOf = (s: FirstStepsState) => Object.fromEntries(firstSteps(s).map((i) => [i.id, i.done]));

describe('First steps', () => {
  it('ticks the folders the Studio found by itself', () => {
    expect(doneOf(base)).toMatchObject({ game: true, zomboid: true });
    expect(doneOf({ ...base, gameDir: '' })).toMatchObject({ game: false, zomboid: true });
    expect(doneOf({ ...base, pathsValid: false })).toMatchObject({ game: false, zomboid: false });
  });

  it('Steam being asked is neither done nor a to-do', () => {
    const steam = firstSteps({ ...base, steam: null }).find((i) => i.id === 'steam')!;
    expect(steam).toMatchObject({ done: false, pending: true });
    expect(doneOf({ ...base, steam: false }).steam).toBe(false);
  });

  it('counts the profile only when one is active, and the look is optional', () => {
    expect(doneOf({ ...base, profileName: null, profileCount: 3 }).profile).toBe(false);
    expect(firstSteps(base).find((i) => i.id === 'look')).toMatchObject({ optional: true });
  });

  it('shows progress, and goes away by itself once complete or hidden', () => {
    const half = firstSteps({ ...base, steam: false, profileName: null, lookChosen: false });
    expect(firstStepsProgress(half)).toEqual({ done: 2, total: 5 });
    expect(showFirstSteps(half, false)).toBe(true);
    expect(showFirstSteps(half, true)).toBe(false);
    expect(showFirstSteps(firstSteps(base), false)).toBe(false);
    expect(showFirstSteps(firstSteps({ ...base, steam: null }), false)).toBe(false);
  });

  it('a look counts as chosen once changed in Settings or when it is not the first one', () => {
    const fresh = defaultAppearance('survival');
    expect(lookChosen(fresh, null)).toBe(false);
    expect(lookChosen(fresh, '1')).toBe(true);
    expect(lookChosen({ ...fresh, bgImage: true }, null)).toBe(true);
    expect(lookChosen({ ...fresh, glassClear: 70 }, null)).toBe(true);
  });
});
