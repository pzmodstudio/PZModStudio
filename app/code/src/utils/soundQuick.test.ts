import { describe, expect, it } from 'vitest';
import { SOUND_ON_VOLUME, masterOf, setMaster, soundIsOn, turnUiOn } from './soundQuick';

describe('soundQuick', () => {
  it('master is the louder of the two', () => {
    expect(masterOf({ ui: 40, music: 30 })).toBe(40);
    expect(masterOf({ ui: 10, music: 70 })).toBe(70);
    expect(masterOf({ ui: 0, music: 0 })).toBe(0);
  });

  it('moving the master keeps the balance', () => {
    expect(setMaster({ ui: 40, music: 20 }, 80)).toEqual({ ui: 80, music: 40 });
    expect(setMaster({ ui: 40, music: 20 }, 0)).toEqual({ ui: 0, music: 0 });
    expect(setMaster({ ui: 50, music: 100 }, 50)).toEqual({
      ui: 25,
      music: 50,
    });
  });

  it('from silence both follow the master', () => {
    expect(setMaster({ ui: 0, music: 0 }, 30)).toEqual({ ui: 30, music: 30 });
  });

  it('clamps out of range values', () => {
    expect(setMaster({ ui: 40, music: 20 }, 300)).toEqual({
      ui: 100,
      music: 50,
    });
    expect(setMaster({ ui: 40, music: 20 }, Number.NaN)).toEqual({
      ui: 0,
      music: 0,
    });
    expect(masterOf({ ui: -5, music: 120 })).toBe(100);
  });

  it('says on when something can be heard', () => {
    expect(soundIsOn({ on: false, volume: 40 }, { on: false, volume: 30 })).toBe(false);
    expect(soundIsOn({ on: true, volume: 0 }, { on: false, volume: 30 })).toBe(false);
    expect(soundIsOn({ on: true, volume: 10 }, { on: false, volume: 30 })).toBe(true);
    expect(soundIsOn({ on: false, volume: 0 }, { on: true, volume: 5 })).toBe(true);
  });

  it('turning sounds on gives them a volume', () => {
    expect(turnUiOn({ on: false, volume: 0, hover: true })).toEqual({
      on: true,
      volume: SOUND_ON_VOLUME,
      hover: true,
    });
    expect(turnUiOn({ on: false, volume: 70 })).toEqual({
      on: true,
      volume: 70,
    });
  });
});
