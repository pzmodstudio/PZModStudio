/**
 * Hover and focus on a help term light its target; leaving puts it out. The help may move out of
 * the target's way, which takes the term from under a pointer that did not move: that is no
 * leaving, so the light stays until the pointer really moves off the term.
 */

export interface HoverActions {
  show: () => void;
  hide: () => void;
}
type Point = { clientX: number; clientY: number };

/** Pointer moved by less than this (px) counts as still. */
const STILL = 2;

export interface HoverController {
  enter: (p: Point) => void;
  /** `inside`: the pointer is still over the term (where the term is now). */
  leave: (p: Point) => void;
  /** Any pointer move in the window while a term is lit. */
  move: (p: Point, inside: boolean) => void;
  focus: () => void;
  blur: () => void;
  /** Lit by hover or focus now. */
  readonly on: boolean;
}

export const hoverController = (actions: HoverActions): HoverController => {
  let hovered = false;
  let focused = false;
  /** Left while the pointer stood still (the help moved): waiting for a real move. */
  let pendingAt: Point | null = null;
  let last: Point | null = null;
  const update = (was: boolean) => {
    const now = hovered || focused || pendingAt !== null;
    if (now && !was) actions.show();
    if (!now && was) actions.hide();
  };
  const isOn = () => hovered || focused || pendingAt !== null;
  return {
    enter(p) {
      const was = isOn();
      hovered = true;
      pendingAt = null;
      last = { clientX: p.clientX, clientY: p.clientY };
      update(was);
    },
    leave(p) {
      const was = isOn();
      hovered = false;
      const still = last && Math.abs(p.clientX - last.clientX) <= STILL && Math.abs(p.clientY - last.clientY) <= STILL;
      pendingAt = still ? { clientX: p.clientX, clientY: p.clientY } : null;
      update(was);
    },
    move(p, inside) {
      last = { clientX: p.clientX, clientY: p.clientY };
      if (!pendingAt) return;
      if (inside) return;
      if (Math.abs(p.clientX - pendingAt.clientX) <= STILL && Math.abs(p.clientY - pendingAt.clientY) <= STILL) return;
      const was = isOn();
      pendingAt = null;
      update(was);
    },
    focus() {
      const was = isOn();
      focused = true;
      update(was);
    },
    blur() {
      const was = isOn();
      focused = false;
      update(was);
    },
    get on() {
      return isOn();
    },
  };
};

/** Something events attach to: an element, or a plain EventTarget in the tests. */
type Target = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

/**
 * Binds a term's hover and focus to `actions`: pointer enter/leave and focus/blur on the term, and
 * pointer moves on `win` (while a leave waits for a real move). Returns what undoes it all.
 */
export const bindHelpHover = (term: Target, win: Target, actions: HoverActions, inside: (p: Point) => boolean): (() => void) => {
  const c = hoverController(actions);
  const pt = (e: Event) => e as unknown as Point;
  const onEnter = (e: Event) => c.enter(pt(e));
  const onLeave = (e: Event) => c.leave(pt(e));
  const onFocus = () => c.focus();
  const onBlur = () => c.blur();
  const onMove = (e: Event) => c.move(pt(e), inside(pt(e)));
  term.addEventListener('pointerenter', onEnter);
  term.addEventListener('pointerleave', onLeave);
  term.addEventListener('focus', onFocus);
  term.addEventListener('blur', onBlur);
  win.addEventListener('pointermove', onMove);
  return () => {
    term.removeEventListener('pointerenter', onEnter);
    term.removeEventListener('pointerleave', onLeave);
    term.removeEventListener('focus', onFocus);
    term.removeEventListener('blur', onBlur);
    win.removeEventListener('pointermove', onMove);
    if (c.on) actions.hide();
  };
};
