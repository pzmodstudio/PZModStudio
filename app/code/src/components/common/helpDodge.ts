/**
 * The help never covers what it talks about. When the lit target lies under the help, the help
 * moves beside it (to the side with the most room), else gets narrower or shorter (never under the
 * readable minimum), else stays in place over it, still opaque and above the spotlight. Once the target goes it sits in its own place again:
 * the player's place is never changed by this.
 */
import type { HelpRect, Viewport } from './helpWindowState';
import { HELP_MARGIN, HELP_MIN } from './helpWindowState';

export type DodgeHow = 'home' | 'move' | 'shrink' | 'cover';
export interface Dodge {
  rect: HelpRect;
  how: DodgeHow;
}
type Side = 'left' | 'right' | 'top' | 'bottom';

/** Room kept between the help and the target. */
export const DODGE_GAP = 12;

const overlaps = (a: HelpRect, b: HelpRect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The room on each side of the target, inside the viewport's margins. */
export const roomAround = (target: HelpRect, vp: Viewport, gap = DODGE_GAP): Record<Side, number> => ({
  left: target.x - gap - HELP_MARGIN,
  right: vp.w - HELP_MARGIN - (target.x + target.w + gap),
  top: target.y - gap - HELP_MARGIN,
  bottom: vp.h - HELP_MARGIN - (target.y + target.h + gap),
});

/** The help on one side of the target, `size` wide (left/right) or tall (top/bottom), as near its home as it can. */
const placeOn = (side: Side, home: HelpRect, target: HelpRect, vp: Viewport, size: number, gap: number): HelpRect => {
  const w = side === 'left' || side === 'right' ? size : Math.min(home.w, vp.w - HELP_MARGIN * 2);
  const h = side === 'top' || side === 'bottom' ? size : Math.min(home.h, vp.h - HELP_MARGIN * 2);
  const x =
    side === 'left' ? target.x - gap - w : side === 'right' ? target.x + target.w + gap : clamp(home.x, HELP_MARGIN, vp.w - HELP_MARGIN - w);
  const y =
    side === 'top' ? target.y - gap - h : side === 'bottom' ? target.y + target.h + gap : clamp(home.y, HELP_MARGIN, vp.h - HELP_MARGIN - h);
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
};

/**
 * Where the help goes while `target` is lit. `home` is where the player put it. In order, the least
 * in the way first: home (not covering), move (same size, the side with most room), shrink (the side
 * with most room, down to the readable minimum), cover (stays, opaque).
 */
export const dodgeHelpRect = (home: HelpRect, target: HelpRect | null, vp: Viewport, gap = DODGE_GAP): Dodge => {
  if (!target) return { rect: home, how: 'home' };
  const near = { x: target.x - gap, y: target.y - gap, w: target.w + gap * 2, h: target.h + gap * 2 };
  if (!overlaps(home, near)) return { rect: home, how: 'home' };
  const room = roomAround(target, vp, gap);
  const sides = (Object.keys(room) as Side[]).sort((a, b) => room[b] - room[a]);
  const need = (s: Side) => (s === 'left' || s === 'right' ? home.w : home.h);
  const fitsAcross = (s: Side) => (s === 'left' || s === 'right' ? home.h : home.w) <= (s === 'left' || s === 'right' ? vp.h : vp.w) - HELP_MARGIN * 2;
  const move = sides.find((s) => room[s] >= need(s) && fitsAcross(s));
  if (move) return { rect: placeOn(move, home, target, vp, need(move), gap), how: 'move' };
  const min = (s: Side) => (s === 'left' || s === 'right' ? HELP_MIN.w : HELP_MIN.h);
  const shrink = sides.find((s) => room[s] >= min(s));
  if (shrink) return { rect: placeOn(shrink, home, target, vp, Math.floor(room[shrink]), gap), how: 'shrink' };
  return { rect: home, how: 'cover' };
};
