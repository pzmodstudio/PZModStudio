import { describe, expect, it } from 'vitest';
import { DODGE_GAP, dodgeHelpRect, roomAround } from './helpDodge';
import { HELP_MIN } from './helpWindowState';

const vp = { w: 1600, h: 900 };
const home = { x: 1100, y: 80, w: 440, h: 640 };
const overlaps = (a: typeof home, b: typeof home) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('dodgeHelpRect', () => {
  it('stays home when nothing is lit or the target is clear of it', () => {
    expect(dodgeHelpRect(home, null, vp)).toEqual({ rect: home, how: 'home' });
    expect(dodgeHelpRect(home, { x: 100, y: 100, w: 200, h: 40 }, vp)).toEqual({ rect: home, how: 'home' });
  });
  it('moves, same size, to the side with the most room', () => {
    const target = { x: 1200, y: 300, w: 120, h: 32 };
    const d = dodgeHelpRect(home, target, vp);
    expect(d.how).toBe('move');
    expect(d.rect.w).toBe(home.w);
    expect(d.rect.h).toBe(home.h);
    // the left has the most room: it goes there, ending a gap before the target, at its own height
    expect(d.rect.x + d.rect.w).toBe(target.x - DODGE_GAP);
    expect(d.rect.y).toBe(home.y);
    expect(overlaps(d.rect, target)).toBe(false);
  });
  it('picks the side with most room even when another side also fits', () => {
    const target = { x: 1150, y: 100, w: 100, h: 30 };
    const room = roomAround(target, vp);
    expect(room.left).toBeGreaterThan(room.bottom);
    expect(dodgeHelpRect(home, target, vp).rect.x).toBeLessThan(target.x);
  });
  it('shrinks to the room there is when it fits nowhere at full size, never under the minimum', () => {
    const wide = { x: 60, y: 120, w: 1480, h: 380 };
    const d = dodgeHelpRect({ x: 600, y: 100, w: 440, h: 640 }, wide, vp);
    expect(d.how).toBe('shrink');
    expect(d.rect.y).toBe(wide.y + wide.h + DODGE_GAP);
    expect(d.rect.h).toBeGreaterThanOrEqual(HELP_MIN.h);
    expect(d.rect.w).toBe(440);
    expect(overlaps(d.rect, wide)).toBe(false);
  });
  it('stays in place and opaque when no side has readable room', () => {
    const screen = { x: 20, y: 20, w: 1560, h: 860 };
    expect(dodgeHelpRect(home, screen, vp)).toEqual({ rect: home, how: 'cover' });
  });
  it('goes back to its own place once the target is gone', () => {
    const target = { x: 1200, y: 300, w: 120, h: 32 };
    expect(dodgeHelpRect(home, target, vp).how).toBe('move');
    expect(dodgeHelpRect(home, null, vp).rect).toBe(home);
  });
  it('treats the docked column the same: moves it left of a target under it', () => {
    const docked = { x: 1080, y: 56, w: 520, h: 844 };
    const d = dodgeHelpRect(docked, { x: 1300, y: 400, w: 160, h: 30 }, vp);
    expect(d.how).toBe('move');
    expect(d.rect.x + d.rect.w).toBeLessThanOrEqual(1300 - DODGE_GAP);
  });
});
