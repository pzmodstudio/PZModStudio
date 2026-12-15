import { describe, expect, it } from 'vitest';
import { meetingKey, meetingSizes } from './meetingGrip';

const room = { totalW: 1000, minLog: 280, minCards: 300, minLive: 110, maxLive: 500 };

describe('meetingGrip', () => {
  it('moves both dividers at once', () => {
    expect(meetingSizes({ logPx: 500, livePx: 200 }, 100, 50, room)).toEqual({ logPercent: 60, livePx: 250 });
  });

  it('clamps each side to its room', () => {
    expect(meetingSizes({ logPx: 500, livePx: 200 }, -900, -900, room)).toEqual({ logPercent: 28, livePx: 110 });
    expect(meetingSizes({ logPx: 500, livePx: 200 }, 900, 900, room)).toEqual({ logPercent: 70, livePx: 500 });
  });

  it('leaves the live panel alone when it is closed', () => {
    expect(meetingSizes({ logPx: 500, livePx: null }, 0, 80, room).livePx).toBeNull();
  });

  it('arrow keys step one axis each', () => {
    expect(meetingKey('ArrowLeft', 24)).toEqual([-24, 0]);
    expect(meetingKey('ArrowDown', 24)).toEqual([0, 24]);
    expect(meetingKey('a', 24)).toBeNull();
  });
});
